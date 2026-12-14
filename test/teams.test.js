import test from 'node:test';
import assert from 'node:assert/strict';
import { CC } from './load.js';
const Tm = CC.teams, A = CC.assessment, { FLOORS } = CC.content;
let n = 0;
const att = (o = {}) => ({ id: 'a' + n++, floor: 0, tier: 0, role: 'root', total: 16, made: 12, tight: 6, errMs: 40, harmony: null, streak: 8, completed: true, win: true, t: Date.parse('2026-12-14T10:00:00Z') + n * 1000, ...o });
const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); }, dump: () => m }; };
const mk = (label, attempts, prog = {}) => ({ ...Tm.newTeam(label), attempts, state: { ...CC.worldmap.fresh(), prog } });

test('team labels are de-identified: plain labels pass; emails, IDs and symbols do not', () => {
  for (const ok of ['Team 1', 'Red', 'Equipo Azul', 'Púrpura', 'Team-A', ' Gold ']) assert.ok(Tm.cleanLabel(ok).ok, ok);
  assert.equal(Tm.cleanLabel('  Team   1 ').label, 'Team 1');
  for (const bad of ['', '   ', 'maria@school.edu', '20231234', 'Team 12345', 'a'.repeat(17), '<b>Red</b>', 'Red; DROP', 'x.y']) assert.ok(!Tm.cleanLabel(bad).ok, bad);
  assert.ok(Tm.SUGGEST.every(l => Tm.cleanLabel(l).ok));
});

test('teams are added once, removed, and Solo stays', () => {
  const db = Tm.load(mem());
  assert.equal(db.current, 'solo'); assert.deepEqual(db.order, ['solo']);
  assert.ok(Tm.addTeam(db, 'Team 1').ok); assert.ok(Tm.addTeam(db, 'Red').ok);
  assert.ok(!Tm.addTeam(db, 'team 1').ok, 'a label can only be used once');
  assert.ok(!Tm.addTeam(db, 'a@b.c').ok);
  assert.deepEqual(db.order, ['solo', 'team-1', 'red']); assert.equal(db.current, 'red');
  assert.ok(Tm.removeTeam(db, 'red')); assert.equal(db.current, 'solo'); assert.ok(!Tm.removeTeam(db, 'solo'));
});

test('a team has three parts and the teacher rotates them', () => {
  const t = Tm.newTeam('Team 1');
  assert.deepEqual([1, 2, 3].map(s => Tm.seatPart(t, s)), ['root', 'third', 'fifth']);
  const r = Tm.rotate(t); assert.deepEqual([1, 2, 3].map(s => Tm.seatPart(r, s)), ['third', 'fifth', 'root']);
  const r3 = Tm.rotate(Tm.rotate(r)); assert.deepEqual([1, 2, 3].map(s => Tm.seatPart(r3, s)), ['root', 'third', 'fifth']);
  assert.deepEqual([1, 2, 3].map(s => Tm.seatPart(Tm.rotate(t, -1), s)), ['fifth', 'root', 'third']);
});

test('storage holds team totals only: no name, email, student, seat or per-note timing field exists', () => {
  const s = mem(), db = Tm.load(s);
  Tm.addTeam(db, 'Team 1'); const t = Tm.current(db); t.attempts.push(att({ harmony: .5 }), att());
  t.ev.riddles.push({ f: 0, ok: true }); t.ev.reflections.push({ f: 0, aid: 'a1', change: 'timing', plan: 'tier', hard: 'Am', hardTrue: 'Am' });
  Tm.save(s, db);
  const keys = new Set(); (function walk(v) { if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v) && !/^\d+$/.test(k) && !/^(solo|team-\d+|[A-G][#b]?m?|portal)$/.test(k)) keys.add(k); walk(x); } })(JSON.parse(s.dump()['chordcrew.teams.v2']));
  const allowed = new Set(['v', 'current', 'order', 'teams', 'id', 'label', 'rotation', 'state', 'at', 'opened', 'prog', 'unlock', 'attempts', 'ev', 'decision', 'floor', 'tier', 'role', 'total', 'made', 'tight', 'errMs', 'harmony', 'streak', 'completed', 'win', 'hard', 't', 'riddles', 'bestiary', 'style', 'reflections', 'graphViews', 'f', 'ok', 'aid', 'change', 'plan', 'hardTrue']);
  assert.deepEqual([...keys].filter(k => !allowed.has(k)), []);
  for (const k of ['name', 'email', 'student', 'seat', 'user', 'errs', 'errors']) assert.ok(!keys.has(k), k);
  const again = Tm.load(s); assert.equal(again.teams['team-1'].attempts.length, 2); assert.equal(again.current, 'team-1');
});

test('progress from the first build moves to Solo', () => {
  const s = mem(); s.setItem('chordcrew.prog', JSON.stringify({ 0: 3, 1: 1 }));
  assert.deepEqual(Tm.load(s).teams.solo.state.prog, { 0: 3, 1: 1 });
});

test('podium rows have exactly the shared shape, one per team per floor, and never carry Solo', () => {
  const t = mk('Team 1', [att({ made: 8 }), att({ made: 13, harmony: .6 }), att({ floor: 1, made: 10 })], { 0: 1 });
  const rows = Tm.rowsFor(t);
  assert.equal(rows.length, 2);
  assert.deepEqual(Object.keys(rows[0]).sort(), [...Tm.ROW_KEYS].sort());
  const r = rows[0]; assert.equal(r.team, 'Team 1'); assert.equal(r.floor, 1); assert.equal(r.tier, 'Novice'); assert.equal(r.attempts, 2); assert.equal(r.harmony, 60); assert.equal(r.cleared, true);
  assert.equal(r.score, A.score(att({ made: 13 }))); assert.ok(r.gain > 0);
  assert.deepEqual(Object.keys(r.grade), ['A', 'B', 'C', 'D']); assert.match(r.updated, /^2026-12-14T/);
  assert.deepEqual(Tm.rowsFor({ ...t, id: 'solo' }), []);
  for (const row of rows) assert.deepEqual(Tm.validRow(JSON.parse(JSON.stringify(row))), row);
});

test('the server gate refuses anything that is not a team row', () => {
  const good = Tm.rowsFor(mk('Red', [att(), att()], { 0: 1 }))[0];
  assert.ok(Tm.validRow(good));
  for (const [what, bad] of [['a name', { ...good, name: 'Maria' }], ['an email', { ...good, email: 'a@b.c' }], ['a student', { ...good, student: 'S07' }], ['a per-note time', { ...good, errs: [3, 5] }],
    ['an email as the team', { ...good, team: 'a@b.c' }], ['a long ID as the team', { ...good, team: 'Team 20231234' }], ['Solo', { ...good, team: 'Solo' }],
    ['floor 9', { ...good, floor: 9 }], ['score 101', { ...good, score: 101 }], ['grade level 9', { ...good, grade: { ...good.grade, A: 9 } }], ['a grade field', { ...good, grade: { ...good.grade, E: 1 } }], ['no date', { ...good, updated: 'x' }], ['an array', [good]], ['null', null]])
    assert.equal(Tm.validRow(bad), null, what);
});

test('ranking: performance first, Harmony second, then floors cleared and improvement; the formula is on screen', () => {
  const row = (team, o) => ({ team, floor: 1, tier: 'Novice', score: 60, harmony: null, grade: { A: null, B: null, C: null, D: null }, attempts: 1, updated: '2026-12-14T10:00:00.000Z', cleared: false, gain: 0, ...o });
  const rows = [row('Blue', { score: 90, harmony: 70, cleared: true }), row('Red', { score: 70, harmony: 90, cleared: true }), row('Gold', { score: 90, harmony: 40, cleared: true }),
    row('Green', { score: 50 }), row('Violet', { floor: 1, score: 50, attempts: 3, gain: 30 })];
  const r = Tm.rankRows(rows);
  // Red trails Gold by 20 performance points but leads by 50 Harmony points: 20 x 50% < 50 x 25%, so Red is ahead
  assert.deepEqual(r.map(x => x.team), ['Blue', 'Red', 'Gold', 'Violet', 'Green'], 'weighted, not lexicographic; improvement beats none at equal score');
  assert.deepEqual(r.map(x => x.rank), [1, 2, 3, 4, 5]);
  // ...but performance leads: 30 performance points outweigh a 20-point Harmony deficit
  assert.deepEqual(Tm.rankRows([row('Lo', { score: 60, harmony: 60 }), row('Hi', { score: 90, harmony: 40 })]).map(x => x.team), ['Hi', 'Lo']);
  // Blue: P 90, H 70, F 12.5, no improvement term: (50*90 + 25*70 + 15*12.5) / 90
  assert.equal(r[0].points, Math.round(((50 * 90 + 25 * 70 + 15 * 12.5) / 90) * 10) / 10);
  assert.ok(r.find(x => x.team === 'Green').H === null, 'unmeasured Harmony is left out, not zero');
  assert.ok(Tm.FORMULA.includes('50% performance') && Tm.FORMULA.includes('25% Harmony') && Tm.FORMULA.includes('15% floors cleared') && Tm.FORMULA.includes('10% improvement'));
  const tie = Tm.rankRows([row('A1', {}), row('B1', {})]); assert.deepEqual(tie.map(x => x.rank), [1, 1]);
});

test('the local leaderboard is built from this browser only, and from team rows only', () => {
  const db = Tm.load(mem()); Tm.addTeam(db, 'Team 1'); Tm.addTeam(db, 'Team 2');
  db.teams.solo.attempts.push(att());
  db.teams['team-1'].attempts.push(att({ made: 14 }), att({ floor: 1, made: 9 })); db.teams['team-2'].attempts.push(att({ made: 7 }));
  const rows = Tm.rowsOf(db), rk = Tm.rankRows(rows);
  assert.deepEqual(rk.map(x => x.team), ['Team 1', 'Team 2']);
  assert.ok(rows.every(r => r.team !== 'Solo'));
  assert.equal(FLOORS.length, 8);
});
