// Class simulator: the honest multi-group test. One projector (viewer) + 8 teams x 3 laptops = 25 WebSocket clients,
// all using the real public/net.js against a real server/server.js that this script starts itself (free port, throwaway
// LOGS_DIR, no podium), so a teacher's own board is never touched.
//
//   node tools/class-sim.mjs            SEED=2 node tools/class-sim.mjs      (exit 1 on any failed check)
//   PODIUM_URL=http://127.0.0.1:8793 node tools/class-sim.mjs      also checks that podium's own board got the same 8 teams (use a throwaway podium)
//
// Run 1 (Floor 1, Novice, 16 judged chords): every team plays the same chord list with its own known timing spread
// (Team 1 tight ... Team 8 loose), with wrong notes, a missed part and a chord nobody played. Mid-run Team 4's fifth drops,
// and two late laptops join. Each check compares what the server said with the sim's OWN expectation, computed from the
// exact errors it sent. Run 2 is the next run: the late laptops play and the boss is sized for nine teams.
// Localhost only: it proves the server logic and 25 sockets, not school Wi-Fi.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { connect } from '../public/net.js';
import { CC } from '../test/load.js';

const TM = CC.teams, { PRE, FLOORS, TIERS, WIN_MS } = CC.content;
const PODIUM = (process.env.PODIUM_URL || '').replace(/\/+$/, ''), SEED = +process.env.SEED || 1, STEP = 450, LEAD = 1500, DROP_EV = 3, LATE_EV = 5, HARMONY_MS = 30;
const ROLES = TM.PARTS, wait = ms => new Promise(r => setTimeout(r, ms));
const FLOOR = 0, TIER = 0;
const JUDGED = PRE[FLOORS[FLOOR].p].c.split(/\s+/).length * FLOORS[FLOOR].loops;      // C G Am F x 4 loops = 16
const WIN = WIN_MS[TIERS[TIER].win];                                                   // Novice: 150 ms
const BASE = 100 / (0.65 * JUDGED);
// Known spread per team: errors are uniform in +/-spread ms. Team 1 tight ... Team 8 loose (and sometimes off the half-window).
const SPREAD = [4, 8, 14, 20, 30, 45, 70, 120], MISS = [0, 0, 0, .02, .04, .06, .08, .12];
const TEAMS = SPREAD.map((_, i) => `Team ${i + 1}`);
function prng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

// ---------- output ----------
const lines = [], out = s => { lines.push(s); console.log(s); };
const results = []; const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); out(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

// ---------- the real server ----------
const logs = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-class-'));
const srv = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT: '0', LOGS_DIR: logs, PODIUM_URL: PODIUM }, stdio: ['ignore', 'pipe', 'inherit'] });
const port = await new Promise((ok, bad) => { srv.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) ok(+m[1]); }); setTimeout(() => bad(new Error('no server')), 8000); });
const HTTP = `http://127.0.0.1:${port}`, URL = `ws://127.0.0.1:${port}`;
const board = async () => (await fetch(`${HTTP}/api/leaderboard`)).json();

// ---------- clients (the real net.js; every message kept with its arrival time) ----------
function mk(party, role, viewer = false) {
  const n = connect(URL, { party, role, viewer }), c = { party, role, viewer, n, got: {}, open: new Promise(r => n.on('open', r)), closed: false };
  n.on('*', m => (c.got[m.t] ||= []).push({ ...m, _at: Date.now() })); n.on('close', () => { c.closed = true; });
  return c;
}
const last = (c, t) => (c.got[t] || []).at(-1);
let failed = false;
try {
  out(`class-sim  seed ${SEED}  server http://127.0.0.1:${port} (own process, own LOGS_DIR)  Floor ${FLOOR + 1} ${TIERS[TIER].n}, ${JUDGED} judged chords, window ${WIN} ms`);
  const viewer = mk(null, null, true);
  const laptops = TEAMS.flatMap(t => ROLES.map(r => mk(t, r)));
  const all = [viewer, ...laptops];
  await Promise.all(all.map(c => c.open));
  await Promise.all(all.map(c => c.n.syncClock(5)));
  await wait(250);
  check('25 WebSocket clients connected: 1 viewer + 8 teams x 3 laptops', all.length === 25 && all.every(c => c.n.ws.readyState === 1), `${all.filter(c => c.n.ws.readyState === 1).length} open`);
  const rtts = laptops.map(c => c.n.rtt), jit = laptops.map(c => c.n.jitter);
  out(`      clocks: best rtt ${Math.min(...rtts)}-${Math.max(...rtts)} ms, jitter up to ${Math.max(...jit).toFixed(1)} ms, offsets ${laptops.map(c => c.n.offset.toFixed(1)).join(' ')} (localhost: a server clock, not Wi-Fi)`);
  const lob = last(viewer, 'lobby');
  const labels = lob.parties.map(p => p.party).sort();
  check('lobby: 8 distinct party labels, Team 1 ... Team 8', labels.length === 8 && new Set(labels).size === 8 && TEAMS.every(t => labels.includes(t)), labels.join(', '));
  check('lobby: every team has exactly root, third and fifth', lob.parties.every(p => p.members.map(m => m.role).sort().join() === 'fifth,root,third'));
  await fetch(`${HTTP}/api/health`).then(r => r.json()).then(h => check('server health says server clock', h.clock === 'server'));
  viewer.n.send({ t: 'clear' }); await wait(150);

  // ---------- the teacher loads Floor 1, Novice ----------
  viewer.n.send({ t: 'load', floor: FLOOR, tier: TIER, judged: JUDGED, winMs: WIN }); await wait(400);
  check('load: all 25 clients receive one load for Floor 1 Novice with the same seed', all.every(c => (c.got.load || []).length === 1 && c.got.load[0].floor === FLOOR && c.got.load[0].tier === TIER) && new Set(all.map(c => c.got.load[0].seed)).size === 1);
  check('boss: one shared boss, 800 HP at load, announced to all 25 clients', all.every(c => (c.got.boss || []).length === 1 && c.got.boss[0].hp === 800 && c.got.boss[0].max === 800 && !c.got.boss[0].dead), `hp ${last(viewer, 'boss').hp} / ${last(viewer, 'boss').max}`);

  // ---------- the plan: what every laptop will send, known before anything is sent ----------
  // plan[team][ev][role] = {err} (a hit), {bad:true} (a wrong note, sent as ok:false) or null (nothing sent: missed, or dropped)
  const plan = {};
  TEAMS.forEach((t, ti) => {
    const r = prng(SEED * 1000 + ti); plan[t] = [];
    for (let ev = 0; ev < JUDGED; ev++) plan[t][ev] = Object.fromEntries(ROLES.map(role => [role, r() < MISS[ti] ? null : { err: Math.round(SPREAD[ti] * (2 * r() - 1)) }]));
  });
  plan['Team 8'][3].root = { bad: true };                                           // a wrong note, reported as ok:false
  plan['Team 7'][6].third = null;                                                   // a part that never plays this chord
  plan['Team 6'][9] = { root: null, third: null, fifth: null };                     // a chord nobody plays: the server never hears of it
  plan['Team 8'][12] = { root: { bad: true }, third: null, fifth: null };           // only a wrong note: the server sees a miss
  for (let ev = DROP_EV; ev < JUDGED; ev++) plan['Team 4'][ev].fifth = null;        // Team 4's fifth leaves before chord DROP_EV

  // what the server SHOULD say, from the plan alone (same rules as docs/development-spec.md; the server never sees this)
  const expect = {};
  for (const t of TEAMS) expect[t] = plan[t].map(p => {
    const hits = ROLES.filter(r => p[r] && !p[r].bad), opened = ROLES.some(r => p[r]);
    if (!opened) return { res: 'unreported' };
    const errs = hits.map(r => p[r].err), made = hits.length === 3;
    const crit = made && errs.every(e => Math.abs(e) <= WIN / 2), harmony = made && Math.max(...errs) - Math.min(...errs) <= HARMONY_MS;
    const dmg = made ? BASE * (crit ? 1.25 : 1) * (harmony ? 1.3 : 1) : hits.length ? BASE * .4 : 0;
    return { res: made ? 'made' : hits.length ? 'half' : 'miss', crit, harmony, dmg, landed: Object.fromEntries(ROLES.map(r => [r, !!(p[r] && !p[r].bad)])) };
  });

  // ---------- the teacher starts one chart for everyone ----------
  viewer.n.send({ t: 'start', lead: LEAD, bpm: 120, bpc: 1, label: 'class-sim' });
  const sAt = await new Promise(r => { const iv = setInterval(() => { if (all.every(c => (c.got.start || []).length)) { clearInterval(iv); r(viewer.got.start[0].at); } }, 10); });
  check('start: every one of the 25 clients gets exactly one start, with the same shared time', all.every(c => c.got.start.length === 1 && c.got.start[0].at === sAt));
  const tOf = ev => sAt + ev * STEP;
  const lateAt = tOf(LATE_EV), dropAt = tOf(DROP_EV) - STEP / 2;
  let dropped = null, boss0 = null;
  for (const c of laptops) for (let ev = 0; ev < JUDGED; ev++) {
    const p = plan[c.party][ev][c.role]; if (!p) continue;
    const due = tOf(ev) + (p.bad ? 40 : p.err) - c.n.serverNow();
    setTimeout(() => p.bad ? c.n.hit({ ev, part: c.role, err: 0, pc: 1, ok: false }) : c.n.hit({ ev, part: c.role, err: p.err, pc: 0 }), Math.max(0, due));
  }
  const team4fifth = laptops.find(c => c.party === 'Team 4' && c.role === 'fifth');
  setTimeout(() => { boss0 = last(viewer, 'boss'); dropped = Date.now(); team4fifth.n.ws.close(); }, Math.max(0, dropAt - viewer.n.serverNow()));

  // late laptops: Team 4's fifth comes back, and a ninth team's root joins, in the middle of the run
  const late = [];
  setTimeout(() => { late.push(mk('Team 4', 'fifth'), mk('Team 9', 'root')); late.forEach(c => c.open.then(() => c.n.syncClock(5))); }, Math.max(0, lateAt - viewer.n.serverNow()));
  await wait(tOf(JUDGED) - viewer.n.serverNow() + 900);                              // last chord + the server's 400 ms resolve window + slack
  check('drop: Team 4\'s fifth disconnected mid-run and the run kept going', team4fifth.closed && dropped != null);

  // ---------- numbers per team ----------
  const seen = t => viewer.got.chord.filter(m => m.party === t);
  const rowsOut = []; let allSame = true, mixed = 0;
  for (const t of TEAMS) {
    const obs = seen(t), byEv = new Map(obs.map(m => [m.ev, m])); let made = 0, half = 0, miss = 0, harm = 0, crit = 0, same = true;
    expect[t].forEach((e, ev) => {
      const m = byEv.get(ev);
      if (e.res === 'unreported') { if (m) same = false; return; }
      if (!m) { same = false; return; }
      const res = m.made ? 'made' : Object.values(m.parts).some(Boolean) ? 'half' : 'miss';
      if (res !== e.res || !!m.harmony !== !!e.harmony || !!m.crit !== !!e.crit || JSON.stringify(m.parts) !== JSON.stringify(e.landed) || Math.abs(m.dmg - e.dmg) > .011) same = false;
      if (res === 'made') made++; else if (res === 'half') half++; else miss++;
      if (m.harmony) harm++; if (m.crit) crit++;
    });
    allSame &&= same;
    rowsOut.push({ t, made, half, miss, unreported: JUDGED - obs.length, harm, crit, same, spread: SPREAD[TEAMS.indexOf(t)] });
  }
  for (const c of laptops) for (const m of c.got.chord || []) if (m.party !== c.party) mixed++;
  for (const m of viewer.got.chord) if (!TEAMS.includes(m.party)) mixed++;
  out('');
  out('      team    spread  made half miss unreported  Harmony  crit   matches the sim\'s own expectation');
  for (const r of rowsOut) out(`      ${r.t.padEnd(7)} ±${String(r.spread).padEnd(4)}   ${String(r.made).padStart(3)} ${String(r.half).padStart(4)} ${String(r.miss).padStart(4)} ${String(r.unreported).padStart(10)} ${String(r.harm).padStart(8)} ${String(r.crit).padStart(5)}   ${r.same ? 'yes' : 'NO'}`);
  out('      (miss = the server saw only a wrong note; unreported = nobody sent anything, so the server never heard of the chord; both are misses)');
  out('');
  check('chords resolve per party: no laptop ever receives another team\'s chord, and every chord names a real team', mixed === 0, `${laptops.reduce((s, c) => s + (c.got.chord || []).length, 0)} chord messages to laptops, ${viewer.got.chord.length} to the projector`);
  check('chords: every team\'s made / half / miss / Harmony / crit / damage, chord by chord, equals the sim\'s own expectation', allSame);
  check('chords: Team 1 (tight) all made with Harmony; Team 8 (loose) fewer Harmony, with a wrong note counted as a miss', rowsOut[0].made === JUDGED && rowsOut[0].harm === JUDGED && rowsOut[7].harm < rowsOut[0].harm && rowsOut[7].miss >= 1, `Team 1 ${rowsOut[0].harm}/${JUDGED} Harmony, Team 8 ${rowsOut[7].harm}/${JUDGED}`);
  const t4 = rowsOut[3], afterDrop = seen('Team 4').filter(m => m.ev >= DROP_EV);
  check('drop: after the fifth left, Team 4\'s chords are half (the missing part counts as a miss), never made, never Harmony', afterDrop.length > 0 && afterDrop.every(m => !m.made && !m.harmony && m.parts.fifth === false), `Team 4 from chord ${DROP_EV} on: ${afterDrop.length} chords, ${afterDrop.filter(m => m.made).length} made, ${afterDrop.filter(m => !m.made).length} half`);
  check('drop: the other seven teams lost nothing (each resolved every chord they played)', rowsOut.filter(r => r.t !== 'Team 4').every(r => r.same));

  // ---------- one boss ----------
  const bossViewer = viewer.got.boss, hps = bossViewer.map(m => m.hp);
  const expDmg = TEAMS.reduce((s, t) => s + expect[t].reduce((a, e) => a + (e.dmg || 0), 0), 0), expHp = Math.max(0, 800 - expDmg);
  const live = all.filter(c => !c.closed), finals = new Set(live.map(c => `${last(c, 'boss').hp}/${last(c, 'boss').max}/${last(c, 'boss').dead}`));
  check('boss: a single health bar, HP only goes down, and all 24 live clients end on the same HP and dead state', finals.size === 1 && hps.every((h, i) => i === 0 || h <= hps[i - 1]) && live.every(c => c.got.boss.every(m => m.max === 800)), `${hps.length} updates, final ${[...finals][0]}`);
  const fin = last(viewer, 'boss');
  check('boss: final HP equals 800 minus the damage the sim computed itself', Math.abs(fin.hp - expHp) < .1 && fin.dead === (expHp <= 0), `server ${fin.hp}, sim ${expHp.toFixed(2)} (total damage offered ${expDmg.toFixed(1)}), dead ${fin.dead}, last hit by ${fin.lastParty}`);
  const hpAtDrop = boss0 ? boss0.hp : null, afterBoss = bossViewer.filter(m => m._at > dropped), fell = afterBoss.filter(m => m.lastParty && m.lastParty !== 'Team 4').length;
  const deathAt = bossViewer.find(m => m.dead);
  check('boss: it did not freeze when Team 4\'s fifth dropped (still alive at the drop, and HP kept falling after it)', hpAtDrop > 0 && afterBoss.length > 0 && afterBoss.at(-1).hp < hpAtDrop, `HP at the drop ${hpAtDrop}, then ${afterBoss.length} more updates (${fell} from other teams) down to ${afterBoss.at(-1)?.hp}${deathAt ? `; defeated ${deathAt._at - dropped} ms after the drop` : ''}`);

  // ---------- late laptops, while run 1 is still the current run ----------
  const lob2 = last(viewer, 'lobby'), t4m = lob2.parties.find(p => p.party === 'Team 4').members.map(m => m.role).sort().join();
  check('late join: a returning fifth and a ninth team joined mid-run and appear in the lobby (3 members in Team 4, 9 teams)', lob2.parties.length === 9 && t4m === 'fifth,root,third', `${lob2.parties.length} teams`);
  check('late join: run 1\'s results were not disturbed (identical to the sim\'s expectation above) and the late laptops got no start for it', allSame && late.every(c => !(c.got.start || []).length));

  // ---------- results to the team-only board: every laptop posts the row its own game would ----------
  const posted = {};
  for (const c of laptops) {
    if (c.closed) continue;
    const me = plan[c.party].map((p, ev) => p[c.role] && !p[c.role].bad ? p[c.role].err : null), landed = me.filter(e => e != null);
    const harmChords = (c.got.chord || []).filter(m => m.harmony).length;
    let streak = 0, bestStreak = 0; me.forEach(e => { streak = e == null ? 0 : streak + 1; bestStreak = Math.max(bestStreak, streak); });
    const team = TM.newTeam(c.party);
    team.attempts.push({ id: 'a1', floor: FLOOR, tier: TIER, role: c.role, total: JUDGED, made: landed.length, tight: landed.filter(e => Math.abs(e) <= WIN / 2).length, errMs: Math.round(landed.reduce((s, e) => s + Math.abs(e), 0) / Math.max(1, landed.length)), harmony: Math.round(harmChords / JUDGED * 100) / 100, streak: bestStreak, completed: true, win: landed.length / JUDGED >= .65, t: Date.now() });
    if (team.attempts[0].win) team.state.prog[FLOOR] = 1 << TIER;
    const row = TM.rowsFor(team).find(r => r.floor === FLOOR + 1);
    (posted[c.party] ||= []).push(row.score);
    setTimeout(() => c.n.send({ t: 'result', row }), Math.random() * 300);
  }
  const rejected = []; viewer.n.on('rejected', m => rejected.push(m));
  const rogue = laptops[0];  // a laptop that tries to post a student-named row, and another team's row
  rogue.n.on('rejected', m => rejected.push(m));
  const goodRow = TM.rowsFor((() => { const t = TM.newTeam('Team 1'); t.attempts.push({ id: 'x', floor: 0, tier: 0, role: 'all', total: 16, made: 10, tight: 5, errMs: 30, harmony: .3, streak: 4, completed: true, win: false, t: Date.now() }); return t; })())[0];
  rogue.n.send({ t: 'result', row: { ...goodRow, name: 'A Student' } }); rogue.n.send({ t: 'result', row: { ...goodRow, team: 'a.student@school.example' } }); rogue.n.send({ t: 'result', row: { ...goodRow, team: 'Team 2' } });
  await wait(700);
  const doc = await board(), blob = JSON.stringify(doc);
  check('board: 8 team rows in /api/leaderboard, Team 1 ... Team 8, and never a Solo row', doc.rows.length === 8 && TEAMS.every(t => doc.rows.some(r => r.team === t)) && !/Solo/i.test(blob), doc.rows.map(r => `${r.team}:${r.score}`).join(' '));
  check('board: team-only: rows carry exactly the team-row fields, no name, email or student, and 3 bad posts were refused', doc.rows.every(r => Object.keys(r).sort().join() === [...TM.ROW_KEYS].sort().join()) && !/"(name|email|student|id|members)"|@|A Student/i.test(blob) && rejected.length >= 3, `${rejected.length} refused`);
  check('board: each team\'s row is the best of its laptops (three laptops post, last-writer-wins would lose it)', TEAMS.every(t => doc.rows.find(r => r.team === t).score === Math.max(...posted[t])), TEAMS.map(t => `${t.slice(5)}:${Math.max(...posted[t])}`).join(' '));
  check('board: ranked 8 teams, and every client was sent the same board', doc.ranking.length === 8 && laptops.filter(c => !c.closed).every(c => last(c, 'board').rows.length === 8));
  out(`      ranking: ${doc.ranking.map(r => `${r.rank}. ${r.team} ${r.points}`).join('   ')}`);

  if (PODIUM) {                                                                    // the game server forwards each team's best row to a podium board
    await wait(1500);
    const pd = await (await fetch(`${PODIUM}/api/leaderboard`)).json(), pb = JSON.stringify(pd);
    check('podium bridge: podium\'s own /api/leaderboard has the same 8 teams, no Solo, no name, email or student', pd.teams.length === 8 && TEAMS.every(t => pd.teams.some(r => r.team === t)) && !/Solo|"(name|email|student|id)"|@/i.test(pb), pd.teams.map(r => `${r.team}:${r.score}`).join(' '));
  } else out('      (podium bridge not run: set PODIUM_URL to a throwaway podium to check it)');

  // ---------- the teacher ends the run, then run 2 with the late laptops ----------
  viewer.n.send({ t: 'end' }); await wait(250);
  const endMsg = last(viewer, 'end');
  check('end: the teacher\'s end reaches all clients with the final boss HP and dead state', all.filter(c => !c.closed).every(c => last(c, 'end')) && endMsg.boss.hp === fin.hp && endMsg.win === fin.dead, `HP ${endMsg.boss.hp} / ${endMsg.boss.max}, defeated ${endMsg.win}`);

  const JUDGED2 = 6, lateClients = late;
  const players2 = [...laptops.filter(c => !c.closed), ...lateClients];
  viewer.n.send({ t: 'load', floor: FLOOR, tier: TIER, judged: JUDGED2, winMs: WIN }); await wait(300);
  const b2 = last(viewer, 'boss');
  check('next run: the late laptops get the load, and the boss is sized for nine teams (900 HP)', lateClients.every(c => last(c, 'load')) && b2.hp === 900 && b2.max === 900 && !b2.dead, `boss ${b2.hp} / ${b2.max}`);
  const before2 = viewer.got.chord.length;
  viewer.n.send({ t: 'start', lead: LEAD, bpm: 120, bpc: 1, label: 'class-sim' });
  await new Promise(r => { const iv = setInterval(() => { if (players2.every(c => (c.got.start || []).length)) { clearInterval(iv); r(); } }, 10); });
  const s2 = last(viewer, 'start').at;
  check('next run: the late laptops receive this run\'s start, with the same shared time as everyone', lateClients.every(c => c.got.start.length === 1 && c.got.start[0].at === s2) && players2.every(c => last(c, 'start').at === s2));
  for (const c of players2) for (let ev = 0; ev < JUDGED2; ev++) { const err = ev % 2 ? 3 : -3; setTimeout(() => c.n.hit({ ev, part: c.role, err, pc: 0 }), Math.max(0, s2 + ev * STEP + err - c.n.serverNow())); }
  await wait(s2 - viewer.n.serverNow() + JUDGED2 * STEP + 700);
  const run2 = viewer.got.chord.slice(before2), byTeam = t => run2.filter(m => m.party === t);
  check('next run: all nine teams made every chord, Team 4 with its returned fifth (Harmony), Team 9 alone with its single part', [...TEAMS].every(t => byTeam(t).length === JUDGED2 && byTeam(t).every(m => m.made && m.harmony)) && byTeam('Team 9').length === JUDGED2 && byTeam('Team 9').every(m => m.made && !m.harmony), `Team 4: ${byTeam('Team 4').filter(m => m.made && m.harmony).length}/${JUDGED2} made with Harmony; Team 9: ${byTeam('Team 9').filter(m => m.made).length}/${JUDGED2} made`);
  check('next run: one boss, 900 HP at start, announced to all 26 live clients', [viewer, ...players2].every(c => c.got.boss.some(m => m.max === 900)) && new Set([viewer, ...players2].map(c => last(c, 'boss').hp)).size === 1, `final ${last(viewer, 'boss').hp} / 900`);

  // ---------- privacy over everything every client received ----------
  const every = JSON.stringify([...all, ...late].map(c => c.got));
  check('privacy: no per-part timing, name or email in anything any of the 27 clients received', !/"err"|"name"|email|student|@/i.test(every.replace(/"hello"/g, '')) && viewer.got.chord.every(m => Object.values(m.parts).every(v => typeof v === 'boolean')));
  [...all, ...late].forEach(c => { try { c.n.ws.close(); } catch (e) { /* closed */ } });
} catch (e) { failed = true; out('ERROR ' + (e && e.stack || e)); }
finally { srv.kill(); fs.rmSync(logs, { recursive: true, force: true }); }
const bad = results.filter(r => !r.ok);
out(`\n${results.length - bad.length} of ${results.length} class-sim checks passed (seed ${SEED})`);
process.exit(bad.length || failed ? 1 : 0);
