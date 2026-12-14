import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CC } from './load.js';
const { FORM, PRE, FLOORS, floorOf, QUIZ, BEST, STAGES } = CC.content, T = CC.theory;

test('Garota loads as 40 bars, A A B A, one chord a bar', () => {
  assert.equal(FORM.bars.length, 40);
  assert.deepEqual(FORM.rows.map(r => r[0]).join(''), 'AABBA');           // the B section is two 8-bar rows
  assert.equal(FORM.rows.reduce((n, r) => n + r[1], 0), 40);
  const sections = FORM.rows.flatMap(([s, n]) => Array(n).fill(s)).join('');
  assert.equal(sections, 'A'.repeat(16) + 'B'.repeat(16) + 'A'.repeat(8));  // A (8+8), B (16), A (8)
  assert.equal(new Set(FORM.bars).size, 12);
  assert.deepEqual(FORM.bars.slice(0, 8), ['Fmaj7', 'Fmaj7', 'G7', 'G7', 'Gm7', 'Gb7b5', 'Fmaj7', 'Gb7b5']);
  assert.deepEqual(FORM.bars.slice(32), FORM.bars.slice(0, 8), 'the last A is the first A');
});

test('the preset, the floor and the stage line up: an F-key encore at the F node', () => {
  const i = PRE.findIndex(p => p.id === 'garota'), f = FLOORS[7];
  assert.equal(f.p, i); assert.equal(f.node, 'F'); assert.ok(f.encore);
  assert.equal(PRE[i].c.split(' ').length, 40); assert.equal(PRE[i].k, 'F');
  assert.equal(floorOf(PRE[i].c, 'F'), 7);
  assert.equal(f.bpc * f.loops * 40, 160, 'one pass through the form, four beats a bar');
  assert.equal(f.bpm + 32, 120, 'Master plays at the tempo of the recording-free chart: 120');
  assert.ok(STAGES.garota.n && QUIZ[7].length === 3 && BEST[7].q);
});

test('every chord parses to a triad the party plays, with the 7th kept for the backing', () => {
  const c = Object.fromEntries([...new Set(FORM.bars)].map(s => [s, T.chord(s)]));
  for (const [s, ch] of Object.entries(c)) { assert.ok(ch, s); assert.equal(ch.parts.length, 3, s); assert.ok(ch.seventh, `${s} has a 7th`); assert.equal(ch.sym, s); }
  assert.deepEqual(c.Fmaj7.parts.map(p => p.n), ['F', 'A', 'C']); assert.equal(c.Fmaj7.seventh.n, 'E');
  assert.deepEqual(c.G7.parts.map(p => p.n), ['G', 'B', 'D']); assert.equal(c.G7.seventh.n, 'F');
  assert.deepEqual(c.Gm7.parts.map(p => p.n), ['G', 'Bb', 'D']);
  assert.deepEqual(c.Gb7b5.parts.map(p => p.n), ['Gb', 'Bb', 'C'], 'a flat five is spelled C, not Dbb');
  assert.deepEqual(c['F#m7'].parts.map(p => p.n), ['F#', 'A', 'C#']);
  assert.equal(T.roman(c.Gm7, 'F'), 'ii'); assert.equal(T.roman(c.G7, 'F'), 'II'); assert.equal(T.roman(c.Fmaj7, 'F'), 'I');
});

test('ii–V and resolution are marked on the long form', () => {
  const tag = T.analyze(FORM.bars);
  assert.equal(tag.length, 40);
  assert.deepEqual(tag.slice(4, 7), ['ii', 'V', 'I'], 'Gm7 → Gb7b5 → Fmaj7: ii, tritone-sub V, home');
  assert.deepEqual([tag[28], tag[29]], ['ii', 'V'], 'Am7 → D7b9');
  assert.deepEqual([tag[30], tag[31], tag[32]], ['ii', 'V', 'I'], 'Gm7 → C7b9 → Fmaj7 closes the bridge');
  assert.equal(tag[0], ''); assert.equal(tag[16], '');
  // The classic: Dm7 G7 Cmaj7
  assert.deepEqual(T.analyze(['Dm7', 'G7', 'Cmaj7']), ['ii', 'V', 'I']);
  assert.deepEqual(T.analyze(['C', 'G', 'Am', 'F']), ['', '', '', ''], 'plain triads are not ii–V');
});

test('the old triad floors still parse and spell as before', () => {
  assert.deepEqual(T.chord('Am').parts.map(p => p.n), ['A', 'C', 'E']);
  assert.deepEqual(T.chord('Bb').parts.map(p => p.n), ['Bb', 'D', 'F']);
  assert.deepEqual(T.chord('F#').parts.map(p => p.n), ['F#', 'A#', 'C#']);
  assert.equal(T.chord('Bdim').sym, 'Bdim'); assert.equal(T.chord('H'), null);
  for (const p of PRE) if (p.c) for (const s of p.c.split(' ')) assert.ok(T.chord(s), `${p.id}: ${s}`);
});

// Cross-check against the teacher's own data when it is on this machine (skipped on Pages CI and other laptops).
const bossa = process.env.BOSSA_JS || path.join(os.homedir(), 'Projects/score/web/bossa.js');
test('the form matches score/web/bossa.js, bar for bar', async t => {
  if (!fs.existsSync(bossa)) return t.skip('bossa.js not found on this machine');
  const b = await import(pathToFileURL(bossa).href);
  assert.deepEqual(b.FORM.map(x => x.key), FORM.bars);
  assert.deepEqual(b.FORM.map(x => x.section).join(''), 'A'.repeat(16) + 'B'.repeat(16) + 'A'.repeat(8));
  assert.equal(b.SONG.key, 'F');
});
