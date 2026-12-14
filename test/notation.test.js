import test from 'node:test';
import assert from 'node:assert/strict';
import { CC } from './load.js';
import '../public/notation.js';
const N = CC.notation, { chord } = CC.theory, { PRE, FORM } = CC.content;
const names = sym => N.noteNames(chord(sym)).join(' ');

test('notation: C major reads C4 E4 G4 at middle C, root position', () => {
  const v = N.voicing(chord('C'));
  assert.deepEqual(v.notes.map(n => n.name), ['C4', 'E4', 'G4']);
  assert.deepEqual(v.notes.map(n => n.midi), [60, 64, 67]);
  assert.deepEqual(v.notes.map(n => n.role), ['root', 'third', 'fifth']);
  assert.equal(N.abcFor([chord('C')]).split('\n').pop(), '"C"[CEG] |]');
});

test('notation: the game chords spell correctly (naturals, sharps, flats, minor, 7ths)', () => {
  const want = {
    C: 'C4 E4 G4', G: 'G4 B4 D5', F: 'F4 A4 C5', Am: 'A4 C5 E5', Dm: 'D4 F4 A4', Em: 'E4 G4 B4', E: 'E4 G#4 B4',
    B: 'B4 D#5 F#5', Bb: 'Bb4 D5 F5', Eb: 'Eb4 G4 Bb4', 'F#': 'F#4 A#4 C#5', 'F#m': 'F#4 A4 C#5', 'C#m': 'C#4 E4 G#4',
    Fm: 'F4 Ab4 C5', Bdim: 'B4 D5 F5', Cdim: 'C4 Eb4 Gb4', Caug: 'C4 E4 G#4',
    Fmaj7: 'F4 A4 C5', G7: 'G4 B4 D5', Gm7: 'G4 Bb4 D5', Gb7b5: 'Gb4 Bb4 C5', D7b9: 'D4 F#4 A4', Gbmaj7: 'Gb4 Bb4 Db5', B7: 'B4 D#5 F#5',
    F7: 'F4 A4 C5', Eb7: 'Eb4 G4 Bb4', Am7: 'A4 C5 E5', C7b9: 'C4 E4 G4', Bbmaj7: 'Bb4 D5 F5', Fm7: 'F4 Ab4 C5',
  };
  for (const [sym, notes] of Object.entries(want)) assert.equal(names(sym), notes, sym);
  assert.equal(N.voicing(chord('Fmaj7')).seventh, 'E');
  assert.equal(N.voicing(chord('Gm7')).seventh, 'F');
});

test('notation: ABC carries each accidental and the right octave mark', () => {
  const abc = syms => N.abcFor(syms.map(chord)).split('\n').pop();
  assert.equal(abc(['C', 'G', 'Am', 'F']), '"C"[CEG] | "G"[GBd] | "Am"[Ace] | "F"[FAc] |]');
  assert.equal(abc(['Bb', 'F#m']), '"Bb"[_Bdf] | "F#m"[^FA^c] |]');
  assert.equal(abc(['B']), '"B"[B^d^f] |]');
  assert.match(N.abcFor([chord('Gb7b5')]), /"Gb7b5"\[_G_Bc\]/);
  assert.match(N.abcFor([chord('Am'), chord('E')], { labels: ['i', 'V'] }), /"\^i"\[Ace\] \| "\^V"\[E\^GB\] \|\]/);   // Roman numerals ride as annotations
});

test('notation: every chord of every preset and of Garota keeps the rules (root in octave 4, ascending, pitch classes match)', () => {
  const syms = new Set([...PRE.flatMap(p => p.c.split(/\s+/)).filter(Boolean), ...FORM.bars]);
  assert.ok(syms.size >= 25, 'the real chart data, not a hand list: ' + syms.size);
  for (const sym of syms) {
    const c = chord(sym), v = N.voicing(c), m = v.notes.map(n => n.midi);
    assert.ok(c && v, sym);
    assert.equal(v.notes[0].oct, 4, `${sym} root octave`);
    assert.ok(m[0] >= 59 && m[0] <= 71, `${sym} root between B3 and B4`);
    assert.ok(m[0] < m[1] && m[1] < m[2], `${sym} ascending`);
    assert.ok(m[2] <= 84, `${sym} stays within a ledger line of the staff`);
    assert.deepEqual(v.notes.map(n => n.midi % 12), c.parts.map(p => p.pc), `${sym} pitch classes`);
    v.notes.forEach(n => assert.equal(Math.abs(n.acc) <= 1, true, `${sym} no double accidentals ${n.name}`));
    assert.deepEqual(v.notes.map(n => n.name.replace(/\d/, '')), c.parts.map(p => p.n), `${sym} uses the game's own spelling`);
    // thirds stack on letters: root, third and fifth sit on lines or spaces two letters apart, except the one
    // enharmonic fifth (Gb7b5) the theory module respells to avoid a double flat
    if (sym !== 'Gb7b5') { const L = 'CDEFGAB', i = L.indexOf(v.notes[0].letter); assert.equal(v.notes[1].letter, L[(i + 2) % 7], sym); assert.equal(v.notes[2].letter, L[(i + 4) % 7], sym); }
  }
});
