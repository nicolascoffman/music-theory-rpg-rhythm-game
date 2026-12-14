import test from 'node:test';
import assert from 'node:assert/strict';
import { CC } from './load.js';
const A = CC.assessment, { FLOORS } = CC.content;
let id = 0;
const att = (o = {}) => ({ id: 'a' + id++, floor: 0, tier: 0, role: 'root', total: 16, made: 12, tight: 6, errMs: 40, harmony: null, streak: 8, completed: true, win: true, t: 1e12 + id * 1000, ...o });
const team = (attempts, ev = {}) => ({ id: 'team-1', label: 'Team 1', attempts, ev, decision: {} });

test('bands: A 7–8, B 5–6, C 3–4, D 1–2, and 0 is below the bands', () => {
  assert.deepEqual([8, 7, 6, 5, 4, 3, 2, 1, 0].map(A.band), ['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D', '—']);
  assert.equal(A.level(1), 8); assert.equal(A.level(0), 0); assert.equal(A.level(null), null);
});

test('no evidence: every criterion says "not enough evidence" and no level is invented', () => {
  const p = A.propose(team([]));
  for (const k of 'ABCD') { assert.equal(p[k].state, 'nee'); assert.equal(p[k].level, null); assert.equal(p[k].confidence, null); assert.equal(p[k].band, null); }
  assert.deepEqual(A.gradeRow(team([])), { A: null, B: null, C: null, D: null });
});

test('thin evidence stays "not enough evidence": one attempt is not enough for B or C', () => {
  const p = A.propose(team([att()]));
  assert.equal(p.B.state, 'nee'); assert.equal(p.C.state, 'nee');
  assert.equal(p.B.evidence, 1); assert.equal(p.B.need, 3);
});

test('C proposes from accuracy, timing, Harmony, completion and best run; each reason is quoted', () => {
  const strong = (f) => att({ floor: f, made: 15, tight: 12, errMs: 15, harmony: .8, streak: 14 });
  const p = A.propose(team([strong(0), strong(1), strong(2)]));
  assert.equal(p.C.state, 'proposal'); assert.ok(p.C.level >= 7, `level ${p.C.level}`); assert.equal(p.C.band, 'A');
  assert.equal(p.C.confidence, 'low');               // 3 attempts against need 2: not yet 2x
  assert.ok(p.C.basis.some(b => /Harmony: 80%/.test(b)), p.C.basis.join('|'));
  assert.ok(p.C.basis.some(b => /Timing off by 15 ms/.test(b)));
  const weak = A.propose(team([att({ made: 4, tight: 0, errMs: 100, harmony: null, streak: 2, completed: false }), att({ floor: 1, made: 3, tight: 0, errMs: 110, streak: 1, completed: false })]));
  assert.ok(weak.C.level <= 3, `weak level ${weak.C.level}`);
  assert.ok(weak.C.basis.some(b => /Harmony not measured/.test(b)), 'an unmeasured Harmony is said, not scored as zero');
});

test('confidence rises with evidence', () => {
  assert.equal(A.confidence(1, 3), null); assert.equal(A.confidence(3, 3), 'low');
  assert.equal(A.confidence(6, 3), 'medium'); assert.equal(A.confidence(12, 3), 'high');
});

test('A: riddles, bestiary and the style answer', () => {
  const at = [att({ floor: 0 }), att({ floor: 1 })];
  const ev = { riddles: [{ f: 0, ok: true }, { f: 0, ok: true }, { f: 1, ok: true }, { f: 1, ok: false }], bestiary: { 0: true, 1: true }, style: { 0: { ok: true }, 1: { ok: true } } };
  const p = A.propose(team(at, ev));
  assert.equal(p.A.state, 'proposal'); assert.equal(p.A.evidence, 8);
  assert.ok(p.A.level >= 6, `A level ${p.A.level}`);
  assert.ok(p.A.basis[0].includes('3 of 4 right'));
  const none = A.propose(team(at, { riddles: [{ f: 0, ok: false }, { f: 0, ok: false }, { f: 1, ok: false }, { f: 1, ok: false }] }));
  assert.ok(none.A.level <= 2, `no bestiary, all wrong: ${none.A.level}`);
});

test('B: improvement, tier reached, practice and part rotation', () => {
  const flat = A.propose(team([att({ made: 10 }), att({ floor: 1, made: 10 }), att({ floor: 2, made: 10 })]));
  const grown = A.propose(team([att({ made: 6, tight: 1, role: 'root' }), att({ made: 9, tight: 3, role: 'third' }), att({ made: 13, tight: 8, role: 'fifth' }), att({ floor: 0, tier: 1, made: 12, tight: 7, role: 'root' })]));
  assert.ok(grown.B.level > flat.B.level, `${grown.B.level} > ${flat.B.level}`);
  assert.ok(grown.B.basis.some(b => /Parts played: 3 of 3/.test(b)));
  assert.ok(grown.B.basis.some(b => /Highest tier cleared: Adept/.test(b)));
});

test('D: structured reflections and the attempt graph, with the chord they named checked against the run', () => {
  const at = [att({ id: 'x1', floor: 0, tier: 0 }), att({ id: 'x2', floor: 0, tier: 1 }), att({ id: 'x3', floor: 0, tier: 1 })];
  const ev = { reflections: [{ f: 0, aid: 'x1', change: 'timing', plan: 'tier', hard: 'Am', hardTrue: 'Am' }, { f: 0, aid: 'x2', change: 'notes', plan: 'swap', hard: 'F', hardTrue: 'G' }], graphViews: 2 };
  const p = A.propose(team(at, ev));
  assert.equal(p.D.state, 'proposal');
  assert.ok(p.D.basis.some(b => /1 of 2 right/.test(b)), p.D.basis.join('|'));
  assert.ok(p.D.basis.some(b => b === 'Followed their own plan: 1 of 2'), p.D.basis.join('|'));
  assert.ok(p.D.basis.some(b => /graph opened 2 times/.test(b)));
  const quiet = A.propose(team(at, {}));
  assert.equal(quiet.D.state, 'nee', 'no reflections and no graph use: nothing to propose');
});

test('repeats improve the score: best and latest are both kept, and what changed is shown', () => {
  const a1 = att({ made: 8, tight: 2, errMs: 90 }), a2 = att({ made: 12, tight: 6, errMs: 50 }), a3 = att({ made: 11, tight: 5, errMs: 60 });
  const c = A.changes([a1, a2, a3], 0);
  assert.equal(c.n, 3);
  assert.equal(c.best, a2); assert.equal(c.latest, a3); assert.ok(!c.bestIsLatest);
  assert.ok(c.bestScore > c.latestScore && c.latestScore > A.score(a1));
  const err = c.items.find(i => i.k === 'err'); assert.equal(err.from, 50); assert.equal(err.to, 60); assert.equal(err.delta, 10); assert.equal(err.better, false);
  assert.match(c.items.find(i => i.k === 'score').text, /Score \d+ → \d+/);
  assert.equal(A.changes([a1, a2], 0).bestIsLatest, true);
  assert.equal(A.changes([a1], 5), null);
  // a tie goes to the later attempt
  const b1 = att({ made: 10 }), b2 = att({ made: 10 }); assert.equal(A.bestOf([b1, b2]), b2);
  // the proposal's C uses each floor's best run, so a repeat lifts it
  const before = A.propose(team([att({ made: 6, tight: 1, completed: false }), att({ floor: 1, made: 6, tight: 1, completed: false })])).C.level;
  const after = A.propose(team([att({ made: 6, tight: 1, completed: false }), att({ floor: 1, made: 6, tight: 1, completed: false }), att({ made: 14, tight: 10, errMs: 20, streak: 12 }), att({ floor: 1, made: 14, tight: 10, errMs: 20, streak: 12 })])).C.level;
  assert.ok(after > before, `${after} > ${before}`);
});

test('the floor badge on the map is the band of the best run there', () => {
  const at = [att({ made: 4, tight: 0, errMs: 100, completed: false }), att({ made: 15, tight: 12, errMs: 15, streak: 14 })];
  const b = A.floorBand(at, 0); assert.equal(b.score, A.score(at[1])); assert.ok(['A', 'B'].includes(b.band));
  assert.equal(A.floorBand(at, 3), null);
});

test('the teacher decides: accept copies a proposal, override takes a typed level, and a proposal is never a final level', () => {
  const t = team([att(), att({ floor: 1 }), att({ floor: 2 })]), p = A.propose(t);
  let dec = A.accept({}, 'C', p, 5);
  assert.deepEqual(dec.C, { status: 'accepted', level: p.C.level, proposed: p.C.level, at: 5 });
  dec = A.override(dec, 'C', p, 4, 6); assert.deepEqual(dec.C, { status: 'overridden', level: 4, proposed: p.C.level, at: 6 });
  assert.deepEqual(A.override(dec, 'C', p, 9), dec, 'levels above 8 are refused');
  assert.deepEqual(A.override(dec, 'C', p, 2.5), dec);
  assert.deepEqual(A.accept({}, 'A', p), {}, 'nothing to accept when there is not enough evidence');
  // no machine final: the proposal carries no total, no overall level
  assert.deepEqual(Object.keys(p), ['A', 'B', 'C', 'D']);
  for (const k of 'ABCD') assert.ok(!('final' in p[k]) && !('final_level' in p[k]));
});

test('attempt score: accuracy first, then timing, then crits', () => {
  assert.equal(A.score(att({ made: 16, tight: 16, errMs: 0 })), 100);
  assert.equal(A.score(att({ made: 0, tight: 0, errMs: null })), 0);
  assert.ok(A.score(att({ made: 12 })) > A.score(att({ made: 8 })));
  assert.ok(A.score(att({ errMs: 20 })) > A.score(att({ errMs: 120 })));
  assert.equal(A.score(att({ tier: 2, errMs: 70, made: 8, tight: 0 })), Math.round(100 * .6 * .5), 'Master window 70 ms: 70 ms off earns no timing credit');
  assert.ok(FLOORS.length === 8);
});
