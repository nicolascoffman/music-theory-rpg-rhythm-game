// Server-side facts the class needs, each found by tools/class-sim.mjs (8 teams x 3 laptops) and pinned here:
// a run's roster is frozen at the start, the boss is 100 HP per team, a repeat start is a fresh fight, and the board keeps a team's best row.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { connect } from '../public/net.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
async function boot() {
  const logs = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-test-'));
  const proc = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT: '0', RESOLVE_MS: '120', LOGS_DIR: logs, PODIUM_URL: '' }, stdio: ['ignore', 'pipe', 'inherit'] });
  const port = await new Promise((ok, bad) => { proc.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) ok(+m[1]); }); proc.on('exit', bad); setTimeout(() => bad(new Error('server did not start')), 8000); });
  return { ws: `ws://127.0.0.1:${port}`, http: `http://127.0.0.1:${port}`, end() { proc.kill(); fs.rmSync(logs, { recursive: true, force: true }); } };
}
// a client that keeps everything it is sent
const join = (s, party, role, viewer = false) => new Promise(ok => { const n = connect(s.ws, { party, role, viewer }), got = []; n.on('*', m => got.push(m)); n.on('open', () => ok({ n, got })); });
const of = (c, t) => c.got.filter(m => m.t === t);
const row = (team, floor = 1, score = 70) => ({ team, floor, tier: 'Novice', score, harmony: 50, grade: { A: null, B: null, C: 6, D: null }, attempts: 2, updated: '2026-12-14T10:00:00.000Z', cleared: true, gain: 12 });

test('a run\'s roster is frozen at the start: a dropped part is a miss, a late laptop changes nothing, a late team is ignored', async () => {
  const s = await boot();
  try {
    const v = await join(s, null, null, true);
    const [r, t, f] = await Promise.all([join(s, 'Red', 'root'), join(s, 'Red', 'third'), join(s, 'Red', 'fifth')]);
    const [gr, gt, gf] = await Promise.all([join(s, 'Green', 'root'), join(s, 'Green', 'third'), join(s, 'Green', 'fifth')]);
    await wait(80);
    v.n.send({ t: 'load', floor: 0, tier: 0, judged: 8, winMs: 150 }); await wait(80);
    v.n.send({ t: 'start', lead: 200 }); await wait(80);
    t.n.ws.close(); gf.n.ws.close(); await wait(80);                             // Red's third and Green's fifth leave mid-run
    const lateThird = await join(s, 'Red', 'third'), lateBlue = await join(s, 'Blue', 'root'); await wait(80);
    r.n.hit({ ev: 0, part: 'root', err: 0, pc: 0 }); f.n.hit({ ev: 0, part: 'fifth', err: 3, pc: 0 });
    lateBlue.n.hit({ ev: 0, part: 'root', err: 0, pc: 0 });
    gr.n.hit({ ev: 0, part: 'root', err: 0, pc: 0 }); gt.n.hit({ ev: 0, part: 'third', err: 0, pc: 0 });   // Green's other two play on, nobody rejoins
    await wait(400);
    const green = of(v, 'chord').filter(m => m.party === 'Green');
    assert.equal(green.length, 1); assert.equal(green[0].made, false, 'two laptops left is a half chord, not a made one');
    assert.deepEqual(green[0].parts, { root: true, third: true, fifth: false }); assert.equal(green[0].harmony, false);
    const red = of(v, 'chord').filter(m => m.party === 'Red');
    assert.equal(red.length, 1);
    assert.equal(red[0].made, false, 'two of three parts is not a made chord, even though only two laptops were connected');
    assert.deepEqual(red[0].parts, { root: true, third: false, fifth: true });
    assert.equal(red[0].harmony, false, 'no Harmony from a short chord');
    assert.ok(red[0].dmg > 0 && red[0].dmg < 100 / (.65 * 8) * .5, `a half chord deals 0.4 x base, got ${red[0].dmg}`);
    assert.equal(of(v, 'chord').filter(m => m.party === 'Blue').length, 0, 'a team that joined after the start is not in this run');
    assert.equal(of(lateThird, 'start').length, 0, 'a late laptop gets no start for a run in progress');
    assert.equal(of(v, 'boss').at(-1).max, 200, 'the boss was sized for the two teams that started');
    // the next load sees everyone who is connected: Red, Green (with a gap) and Blue
    v.n.send({ t: 'load', floor: 0, tier: 0, judged: 8, winMs: 150 }); await wait(100);
    assert.deepEqual([of(v, 'boss').at(-1).hp, of(v, 'boss').at(-1).max], [300, 300]);
  } finally { s.end(); }
});

test('the boss is 100 HP per team, sized at load and again at the start, and a start with no new load is a fresh fight', async () => {
  const s = await boot();
  try {
    const v = await join(s, null, null, true);
    const a = await join(s, 'Team 1', 'root'), b = await join(s, 'Team 2', 'root'), c = await join(s, 'Team 3', 'root'); await wait(80);
    v.n.send({ t: 'load', floor: 0, tier: 0, judged: 4, winMs: 150 }); await wait(80);
    assert.deepEqual([of(v, 'boss').at(-1).hp, of(v, 'boss').at(-1).max], [300, 300], 'three teams at load');
    const d = await join(s, 'Team 4', 'root'); await wait(80);
    v.n.send({ t: 'start', lead: 200 }); await wait(80);
    assert.deepEqual([of(v, 'boss').at(-1).hp, of(v, 'boss').at(-1).max], [400, 400], 'a team that joined before the start counts');
    for (const n of [a, b, c, d]) n.n.hit({ ev: 0, part: 'root', err: 0, pc: 0 });
    await wait(300);
    const hp1 = of(v, 'boss').at(-1).hp;
    assert.ok(hp1 < 400 && of(v, 'chord').length === 4, `one chord from each team landed (hp ${hp1})`);
    v.n.send({ t: 'start', lead: 200 }); await wait(80);                          // the teacher presses Start again: no load in between
    assert.equal(of(v, 'boss').at(-1).hp, 400, 'the boss is full again');
    for (const n of [a, b, c, d]) n.n.hit({ ev: 0, part: 'root', err: 0, pc: 0 });
    await wait(300);
    assert.equal(of(v, 'chord').length, 8, 'chord 0 of the repeat is judged again, not dropped as already done');
    assert.ok(of(v, 'boss').at(-1).hp < 400);
  } finally { s.end(); }
});

test('a team with no part-playing laptop is not a team in the roster: no boss HP, no chord', async () => {
  const s = await boot();
  try {
    const v = await join(s, null, null, true);
    const red = await join(s, 'Red', 'root'), whole = await join(s, 'Gold', null); await wait(80);   // Gold plays the whole chord on one laptop and judges it locally
    v.n.send({ t: 'load', floor: 0, tier: 0, judged: 4, winMs: 150 }); v.n.send({ t: 'start', lead: 200 }); await wait(100);
    assert.equal(of(v, 'boss').at(-1).max, 100);
    whole.n.hit({ ev: 0, part: 'root', err: 0, pc: 0 }); red.n.hit({ ev: 0, part: 'root', err: 0, pc: 0 }); await wait(250);
    assert.deepEqual(of(v, 'chord').map(m => m.party), ['Red']);
  } finally { s.end(); }
});

test('the board keeps a team\'s best row when its three laptops each post their own', async () => {
  const s = await boot();
  try {
    const v = await join(s, null, null, true), r1 = await join(s, 'Red', 'root'), r2 = await join(s, 'Red', 'third'), r3 = await join(s, 'Red', 'fifth'); await wait(80);
    const score = async () => (await (await fetch(s.http + '/api/leaderboard')).json()).rows.filter(x => x.team === 'Red' && x.floor === 1).map(x => x.score);
    r1.n.send({ t: 'result', row: row('Red', 1, 90) }); await wait(80);
    r2.n.send({ t: 'result', row: row('Red', 1, 60) }); await wait(80);                 // a weaker laptop posts last
    assert.deepEqual(await score(), [90]);
    r3.n.send({ t: 'result', row: row('Red', 1, 95) }); await wait(80);
    assert.deepEqual(await score(), [95]);
    r3.n.send({ t: 'result', row: row('Red', 2, 40) }); await wait(80);                 // another floor is its own row
    assert.equal((await (await fetch(s.http + '/api/leaderboard')).json()).rows.length, 2);
    v.n.send({ t: 'clear' }); await wait(80);
    assert.equal((await (await fetch(s.http + '/api/leaderboard')).json()).rows.length, 0, 'the teacher\'s clear is the week-long reset');
  } finally { s.end(); }
});
