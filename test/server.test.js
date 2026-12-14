import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { connect, clockQuality } from '../public/net.js';
import { CC } from './load.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
const open = n => new Promise(r => n.on('open', r));

// Start the real server on a free port, in a temp copy of the logs dir via cwd-independent env.
async function boot() {
  const proc = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT: '0', RESOLVE_MS: '120' }, stdio: ['ignore', 'pipe', 'inherit'] });
  const port = await new Promise((ok, bad) => { proc.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) ok(+m[1]); }); proc.on('exit', bad); setTimeout(() => bad(new Error('server did not start')), 8000); });
  return { proc, port, http: `http://127.0.0.1:${port}`, ws: `ws://127.0.0.1:${port}` };
}
const good = (team, floor = 1, score = 70) => ({ team, floor, tier: 'Novice', score, harmony: 50, grade: { A: null, B: null, C: 6, D: null }, attempts: 2, updated: '2026-12-14T10:00:00.000Z', cleared: true, gain: 12 });

test('server: health, a team result in, a clean leaderboard out, and everything else refused', async () => {
  const s = await boot();
  const saved = fs.existsSync('logs/leaderboard.json') ? fs.readFileSync('logs/leaderboard.json') : null;
  try {
    assert.deepEqual(await (await fetch(s.http + '/api/health')).json(), { chordcrew: true, clock: 'server' });
    const viewer = connect(s.ws, { viewer: true }); await open(viewer);
    const red = connect(s.ws, { party: 'Red', role: 'root' }), blue = connect(s.ws, { party: 'Blue', role: 'third' }); await open(red); await open(blue);
    await viewer.send({ t: 'clear' }); await wait(100);
    red.send({ t: 'result', row: good('Red', 1, 80) });
    red.send({ t: 'result', row: good('Red', 2, 60) });
    blue.send({ t: 'result', row: good('Blue', 1, 50) });
    const rejected = []; red.on('rejected', m => rejected.push(m));
    red.send({ t: 'result', row: { ...good('Red'), name: 'Maria' } });          // an extra field: refused
    red.send({ t: 'result', row: good('maria@school.edu') });                   // an email as a team: refused
    red.send({ t: 'result', row: good('Blue', 3, 99) });                        // posting for another team from Red's socket: refused
    await wait(300);
    assert.equal(rejected.length, 3);
    const d = await (await fetch(s.http + '/api/leaderboard')).json();
    assert.equal(d.kind, 'chord-crew-team-leaderboard'); assert.equal(d.rows.length, 3);
    assert.deepEqual(d.ranking.map(r => r.team), ['Red', 'Blue']);
    assert.ok(d.formula.includes('50% performance'));
    const blob = JSON.stringify(d); assert.ok(!/Maria|maria|@/.test(blob), 'no name or email reaches the board');
    for (const r of d.rows) assert.deepEqual(Object.keys(r).sort(), [...CC.teams.ROW_KEYS].sort());
    // a lobby shows team labels and parts, never names
    let lob; viewer.on('lobby', m => { lob = m; }); const late = connect(s.ws, { party: 'Gold', role: 'fifth', name: 'Maria Lopez' }); await open(late); await wait(200);
    assert.ok(!/Maria|Lopez/.test(JSON.stringify(lob)), JSON.stringify(lob));
    assert.deepEqual(lob.parties.find(p => p.party === 'Gold').members, [{ role: 'fifth' }]);
    // only a viewer may steer the class
    let started = false; red.on('start', () => { started = true; }); red.send({ t: 'start' }); await wait(150); assert.ok(!started, 'a student cannot start the class');
    viewer.send({ t: 'start', lead: 300 }); await wait(250); assert.ok(started, 'the teacher can');
    for (const n of [viewer, red, blue, late]) n.ws.close();
  } finally { s.proc.kill(); if (saved) fs.writeFileSync('logs/leaderboard.json', saved); else fs.rmSync('logs/leaderboard.json', { force: true }); }
});

test('server: Harmony is found from part timing, and no per-part timing comes back out', async () => {
  const s = await boot();
  try {
    const viewer = connect(s.ws, { viewer: true }); await open(viewer);
    const parts = ['root', 'third', 'fifth'].map(role => connect(s.ws, { party: 'Green', role })); for (const n of parts) await open(n);
    const chords = []; viewer.on('chord', m => chords.push(m));
    viewer.send({ t: 'load', floor: 0, tier: 0, judged: 8, winMs: 150 }); await wait(100);
    const errs = [[4, -6, 10], [5, 20, 55]];                                  // chord 0: spread 16 ms (Harmony); chord 1: spread 50 ms (not)
    errs.forEach((e, ev) => parts.forEach((n, i) => n.hit({ ev, part: ['root', 'third', 'fifth'][i], err: e[i], pc: 0 })));
    await wait(400);
    assert.equal(chords.length, 2); assert.equal(chords[0].harmony, true); assert.equal(chords[1].harmony, false); assert.ok(chords.every(c => c.made));
    for (const c of chords) { assert.deepEqual(c.parts, { root: true, third: true, fifth: true }); assert.ok(!JSON.stringify(c).match(/-6|55/), 'no per-part error is echoed'); }
    for (const n of [viewer, ...parts]) n.ws.close();
  } finally { s.proc.kill(); }
});

test('clock quality: a slow or jittery round trip warns, and the label says server clock', () => {
  assert.equal(clockQuality({ rtt: 8, offset: 3, jitter: 2 }).grade, 'good');
  const fair = clockQuality({ rtt: 35, offset: 3, jitter: 4 }); assert.equal(fair.grade, 'fair'); assert.match(fair.warn, /off by up to 18 ms/);
  const poor = clockQuality({ rtt: 120, offset: -40, jitter: 10 }); assert.equal(poor.grade, 'poor'); assert.match(poor.warn, /poor/); assert.match(poor.warn, /60 ms/);
  assert.equal(clockQuality({ rtt: 10, offset: 0, jitter: 40 }).grade, 'poor', 'a steady link matters as much as a fast one');
  assert.doesNotMatch(JSON.stringify(poor), /Link/);
});
