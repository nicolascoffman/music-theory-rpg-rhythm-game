import test from 'node:test';
import assert from 'node:assert/strict';
import { CC } from './load.js';
const W = CC.worldmap, { FLOORS } = CC.content;
const ctx = (o = {}) => ({ ...W.fresh(), ...o });
const cleared = (...floors) => Object.fromEntries(floors.map(i => [i, 1]));

test('the circle of fifths has 12 towns, each with a relative-minor dungeon, plus the portal', () => {
  assert.equal(W.RING.length, 12);
  assert.equal(W.LOCS.filter(l => l.kind === 'town').length, 12);
  assert.equal(W.LOCS.filter(l => l.kind === 'dungeon').length, 12);
  assert.deepEqual(W.RING[0].slice(0, 2), ['C', 'Am']);
  assert.deepEqual(W.RING.map(r => r[0]), ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F']);
  // B, G and Eb are a major third apart: 120 degrees round the circle, so the portal joins them
  const idx = id => W.loc(id).i; assert.deepEqual(['G', 'B', 'Eb'].map(idx).map((v, k, a) => (a[(k + 1) % 3] - v + 12) % 12), [4, 4, 4]);
});

test('all eight floors are placed on the map and reachable by a teacher unlock', () => {
  assert.deepEqual(W.floorsAt('C'), [0, 1, 2, 3]);
  assert.deepEqual(W.floorsAt('Am'), [4, 5]);
  assert.deepEqual(W.floorsAt('portal'), [6]);
  assert.deepEqual(W.floorsAt('F'), [7]);
  const t = ctx({ unlock: true });
  for (let i = 0; i < FLOORS.length; i++) {
    assert.ok(W.floorOpen(t, i), `floor ${i + 1} open`);
    const r = W.travel(t, FLOORS[i].node); assert.ok(r.ok, `travel to floor ${i + 1}: ${r.msg}`);
  }
});

test('floors unlock in order; Giant Steps needs Floors 1–6; the encore needs Floor 7', () => {
  let c = ctx();
  assert.ok(W.floorOpen(c, 0)); assert.ok(!W.floorOpen(c, 1));
  c = ctx({ prog: cleared(0) }); assert.ok(W.floorOpen(c, 1)); assert.ok(!W.floorOpen(c, 2));
  assert.match(W.sealed(c, 'portal'), /Floors 2, 3, 4, 5, 6/);
  assert.equal(W.travel(c, 'portal').reason, 'sealed');
  c = ctx({ prog: cleared(0, 1, 2, 3, 4, 5) });
  assert.equal(W.sealed(c, 'portal'), ''); assert.ok(W.floorOpen(c, 6));
  assert.match(W.sealed(c, 'F'), /after Floor 7/); assert.ok(!W.floorOpen(c, 7));
  c = ctx({ prog: cleared(0, 1, 2, 3, 4, 5, 6) });
  assert.equal(W.sealed(c, 'F'), ''); assert.ok(W.floorOpen(c, 7));
  assert.equal(W.sealed(ctx({ unlock: true }), 'F'), '', 'teacher unlock opens the encore');
});

test('travel: a door guards each new key, an open door stays open, staying put costs nothing', () => {
  let c = ctx();
  assert.deepEqual(W.travel(c, 'C'), { ok: true, same: true, path: ['C'], ms: 0 });
  const r = W.travel(c, 'G');
  assert.equal(r.reason, 'door'); assert.equal(r.door.sym, 'D'); assert.match(r.msg, /Play D \(D – F# – A\)/);
  c = W.openDoor(c, 'G'); const go = W.travel(c, 'G');
  assert.ok(go.ok); assert.equal(go.ms, 2000); assert.deepEqual(go.path, ['C', 'G']);
  c = W.arrive(c, 'G'); assert.ok(W.travel(c, 'C').ok, 'back through the start door');
  assert.ok(W.travel(c, 'G').same);
  assert.equal(W.travel(c, 'Em').door.sym, 'B', 'V of E minor is B');
});

test('the walk goes the short way round the rim', () => {
  assert.deepEqual(W.route('C', 'D'), ['C', 'G', 'D']);
  assert.deepEqual(W.route('C', 'Bb'), ['C', 'F', 'Bb']);
  assert.deepEqual(W.route('C', 'Am'), ['C', 'Am']);
  assert.deepEqual(W.route('Am', 'G'), ['Am', 'C', 'G']);
  assert.equal(W.route('C', 'F#').length, 7);
});

test('door chords: D opens G, E opens A minor, F# opens the Giant Steps portal', () => {
  assert.equal(W.doorChord('G').sym, 'D'); assert.deepEqual(W.doorChord('G').notes, ['D', 'F#', 'A']);
  assert.equal(W.doorChord('Am').sym, 'E'); assert.deepEqual(W.doorChord('Am').notes, ['E', 'G#', 'B']);
  assert.equal(W.doorChord('portal').sym, 'F#');
  assert.equal(W.doorChord('F').sym, 'C');
  for (const l of W.LOCS) assert.ok(W.doorChord(l.id), `door for ${l.id}`);
});

test('door gate: all three notes inside the window open it; wrong or missing notes keep it shut and say why', () => {
  const D = [{ pc: 2, t: 0 }, { pc: 6, t: 400 }, { pc: 9, t: 900 }];
  const ok = W.gate('G', D, 1000); assert.ok(ok.open); assert.deepEqual(ok.missing, []);
  const two = W.gate('G', D.slice(0, 2), 1000); assert.ok(!two.open); assert.deepEqual(two.missing, ['A']); assert.deepEqual(two.have, ['D', 'F#']);
  const wrong = W.gate('G', [...D.slice(0, 2), { pc: 0, t: 700 }], 1000); assert.ok(!wrong.open); assert.deepEqual(wrong.wrong, [0]);
  assert.ok(!W.gate('G', D, 5000).open, 'notes older than the window do not count');
  assert.ok(W.gate('G', [{ pc: 9 + 12 * 0, t: 0 }, { pc: 2, t: 10 }, { pc: 6, t: 20 }], 30).open, 'any order, any octave (pitch class)');
  // a failed door is not a dead end: still shut, the party stays put, and the same door can be tried again
  let c = ctx(); assert.equal(W.travel(c, 'G').reason, 'door'); assert.equal(c.at, 'C'); assert.equal(W.travel(c, 'G').reason, 'door');
  assert.ok(W.floorOpen(c, 0), 'Floor 1 is still playable where the party stands');
});

test('recommended next floor follows the team, tier by tier', () => {
  assert.deepEqual(W.recommend(ctx()), { floor: 0, tier: 0, node: 'C' });
  assert.deepEqual(W.recommend(ctx({ prog: { 0: 1 } })), { floor: 1, tier: 0, node: 'C' });
  const all = Object.fromEntries(FLOORS.map((f, i) => [i, 1]));
  assert.deepEqual(W.recommend(ctx({ prog: all })), { floor: 0, tier: 1, node: 'C' }, 'everything on Novice: go harder');
  assert.equal(W.recommend(ctx({ prog: Object.fromEntries(FLOORS.map((f, i) => [i, 7])) })), null);
  assert.deepEqual(W.recommend(ctx({ prog: { 0: 7, 1: 7, 2: 7, 3: 7, 4: 7, 5: 1 } })).node !== 'F', true, 'does not point at the sealed encore');
});

test('per-team progress: tiers read from the bitmask', () => {
  assert.deepEqual(W.tiers({ 2: 5 }, 2), [true, false, true]);
  assert.ok(W.cleared({ 2: 4 }, 2)); assert.ok(!W.cleared({}, 2));
});
