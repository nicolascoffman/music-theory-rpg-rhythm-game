// Chord spelling and Roman numerals. Pure: no DOM. Loads as a classic <script> (file:// safe)
// and as a side-effect import in Node tests; both attach to globalThis.CC.theory.
(() => {
const LET = 'CDEFGAB', NAT = [0, 2, 4, 5, 7, 9, 11];
const PCN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

// Triads are what players play (root, third, fifth). A 7 / maj7 / m7 adds a `seventh` the backing plays;
// b5 flattens the fifth. Other tensions (b9, #11) stay in `sym` for reading and are not played.
function chord(sym) {
  const m = /^([A-Ga-g])([#b♯♭]?)(.*)$/.exec(String(sym).trim()); if (!m) return null;
  const li = LET.indexOf(m[1].toUpperCase()), a = m[2].replace('♯', '#').replace('♭', 'b');
  const pc = (NAT[li] + (a === '#' ? 1 : a === 'b' ? -1 : 0) + 12) % 12, r = m[3];
  let q = 'maj', qs = '', rest = r;
  if (/^(dim|°|o)/.test(r)) { q = 'dim'; qs = 'dim'; rest = r.replace(/^(dim|°|o)/, ''); }
  else if (/^(aug|\+)/.test(r)) { q = 'aug'; qs = '+'; rest = r.replace(/^(aug|\+)/, ''); }
  else if (/^(min|m(?!aj)|-)/.test(r)) { q = 'min'; qs = 'm'; rest = r.replace(/^(min|m|-)/, ''); }
  // anything we don't know (sus4, add9...) is ignored, as the original triad-only parser did
  rest = (/^(maj7|M7|Δ|7|b5|♭5|)(b5|♭5|b9|♭9|#11|♯11|9|13)*/.exec(rest) || [''])[0];
  const flat5 = /b5|♭5/.test(rest);
  let iv = { maj: [4, 7], min: [3, 7], dim: [3, 6], aug: [4, 8] }[q];
  if (flat5 && q !== 'dim') iv = [iv[0], iv[1] - 1];
  const rn = LET[li] + a;
  const sp = (st, se) => {
    const l = (li + st) % 7, t = (pc + se) % 12, d = ((t - NAT[l]) % 12 + 18) % 12 - 6;
    // double accidentals (a Gb7b5's fifth, "Dbb") read badly: use the plain flat name instead
    return Math.abs(d) > 1 ? { n: PCN[t], pc: t } : { n: LET[l] + (d > 0 ? '#'.repeat(d) : 'b'.repeat(-d)), pc: t };
  };
  const c = { sym: rn + qs + rest.replace(/♭/g, 'b').replace(/♯/g, '#'), q, li, pc, parts: [{ n: rn, pc }, sp(2, iv[0]), sp(4, iv[1])] };
  if (/^(maj7|M7|Δ)/.test(rest)) c.seventh = sp(6, 11);
  else if (/^7/.test(rest)) c.seventh = sp(6, q === 'dim' ? 9 : 10);
  c.dom = q === 'maj' && /^7/.test(rest);          // a dominant seventh: the V of something
  c.min7 = q === 'min' && !!c.seventh;
  return c;
}

function roman(c, key) {
  const k = chord(key || 'C'); if (!k) return '?';
  const minor = k.q === 'min', deg = (c.li - k.li + 7) % 7, sc = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const d = ((c.pc - (k.pc + sc[deg])) % 12 + 18) % 12 - 6;
  let n = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][deg];
  if (c.q === 'min' || c.q === 'dim') n = n.toLowerCase();
  return (d > 0 ? '#'.repeat(d) : 'b'.repeat(-d)) + n + (c.q === 'dim' ? '°' : c.q === 'aug' ? '+' : '');
}

// Tag each chord of a form for the ii–V colour: 'ii' (minor 7th heading into a dominant), 'V' (a dominant that
// resolves a fourth up, or a tritone sub a half step down) and 'I' (the chord it resolves to).
function analyze(syms) {
  const cs = syms.map(chord), tags = cs.map(() => '');
  const toward = (a, b) => b && ((b.pc - a.pc + 12) % 12 === 5 || (b.pc - a.pc + 12) % 12 === 11);
  cs.forEach((c, i) => {
    const n = cs[i + 1]; if (!c || !n) return;
    if (c.dom && toward(c, n) && n.pc !== c.pc) { tags[i] = 'V'; }
    else if (c.min7 && n.dom && toward(c, n)) tags[i] = 'ii';
  });
  // The resolution: the first chord after a V that is not that dominant's own repeat.
  cs.forEach((c, i) => { if (tags[i] === 'V') { let j = i + 1; while (cs[j] && cs[j].sym === c.sym) j++; if (cs[j] && !tags[j]) tags[j] = 'I'; } });
  return tags;
}

const T = globalThis.CC ||= {};
T.theory = { LET, NAT, PCN, chord, roman, analyze };
})();
