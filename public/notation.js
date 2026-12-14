// Battle notation: the chord the party is playing, on a real treble staff (vendored abcjs, no CDN).
// Two halves in one classic script, like theory.js: a pure half (voicing + ABC text, no DOM, tested in Node) and a
// panel half (renders with globalThis.ABCJS when a document exists). Attaches to globalThis.CC.notation.
//
// Voicing, one rule for every chord: closed root position on the treble staff, root in octave 4 (C4..B4), the
// third and fifth stacked above it by the chord's own spelling (theory.js decides Gb or F#). C major reads
// C4 E4 G4; B major reads B4 D#5 F#5. No key signature: every altered note carries its own accidental, so a chord
// reads the same in any key and in Giant Steps' three keys. Only the triad is drawn, because the triad is what the
// party plays; a 7th is named in the caption (the backing plays it). This is a notation voicing, not the audio one
// (game.js plays the root in the bass octave).
(() => {
const CC = globalThis.CC ||= {};
const LET = 'CDEFGAB', NAT = [0, 2, 4, 5, 7, 9, 11], ROLES = ['root', 'third', 'fifth'];
const INK = { root: '#b0202a', third: '#2457b8', fifth: '#9a6e00' };   // dark enough to read on the white staff

// "F#" -> { li: 3, acc: 1 }
function spell(name) {
  const li = LET.indexOf(name[0]), a = name.slice(1);
  return { li, acc: a === '#' ? 1 : a === 'b' ? -1 : 0 };
}
// ABC pitch for a letter, accidental and octave: C4 = C, C5 = c, C6 = c', C3 = C,
function abcPitch(li, acc, oct) {
  const l = LET[li], mark = acc > 0 ? '^' : acc < 0 ? '_' : '';
  return mark + (oct >= 5 ? l.toLowerCase() + "'".repeat(oct - 5) : l + ','.repeat(4 - oct));
}

// chord: the object from CC.theory.chord(sym). Returns the three played notes, low to high.
function voicing(c) {
  if (!c || !c.parts || c.parts.length < 3) return null;
  const r = spell(c.parts[0].n), rootMidi = 60 + NAT[r.li] + r.acc;
  const notes = c.parts.slice(0, 3).map((p, i) => {
    const s = spell(p.n), midi = i === 0 ? rootMidi : rootMidi + (((p.pc - rootMidi) % 12) + 12) % 12;
    const oct = (midi - NAT[s.li] - s.acc) / 12 - 1;
    return { role: ROLES[i], name: LET[s.li] + (s.acc > 0 ? '#' : s.acc < 0 ? 'b' : '') + oct, letter: LET[s.li], acc: s.acc, oct, midi, pc: p.pc, abc: abcPitch(s.li, s.acc, oct) };
  });
  return { sym: c.sym, notes, seventh: c.seventh ? c.seventh.n : null };
}

// ABC for a short window of chords: one whole-note chord per bar, chord symbol above it. `labels` swaps the chord
// symbol for another text (a Roman numeral) drawn as an annotation instead.
function abcFor(chords, { labels } = {}) {
  const bars = chords.map((c, i) => {
    const v = voicing(c); if (!v) return '';
    const head = labels ? `"^${labels[i]}"` : `"${c.sym}"`;
    return `${head}[${v.notes.map(n => n.abc).join('')}]`;
  });
  return ['X:1', 'M:none', 'L:1/1', 'K:C clef=treble', bars.map(b => b + ' |').join(' ').replace(/ \|$/, ' |]')].join('\n');
}

const noteNames = c => { const v = voicing(c); return v ? v.notes.map(n => n.name) : []; };
// "Gb7b5" as abcjs prints it ("G♭7♭5") back to plain ASCII, for comparisons.
const plain = s => String(s).replace(/♯/g, '#').replace(/♭/g, 'b').trim();
const NOTATION = { voicing, abcFor, noteNames, plain, INK, ROLES };
CC.notation = NOTATION;
if (typeof document === 'undefined') return;

// ---------- the panel ----------
const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const LABEL = { now: 'Now', listen: 'Listen', next: 'Up next', idle: 'First chord', hidden: 'From memory' };
let LAST = null, KEY = '', timer = 0;

function decorate(svg, win, show) {
  const NSsvg = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
  const box = el => { try { return el.getBBox(); } catch (e) { return null; } };
  const vb = svg.viewBox.baseVal, H = vb && vb.height || +svg.getAttribute('height') || 100;
  // The current chord is the first bar. Its highlight runs from the end of the clef to the first barline.
  const extra = [...svg.querySelectorAll('.abcjs-staff-extra.abcjs-mm0')].map(box).filter(Boolean);
  const bar0 = box(svg.querySelector('.abcjs-bar.abcjs-mm0'));
  const x0 = extra.length ? Math.max(...extra.map(b => b.x + b.width)) + 2 : 0, x1 = bar0 ? bar0.x : (vb ? vb.width : 100);
  const hl = NSsvg('rect', { class: 'bs-now', x: x0, y: 1, width: Math.max(10, x1 - x0), height: H - 2, rx: 3 });
  svg.insertBefore(hl, svg.firstChild);
  // Colour each notehead by its role (low to high: root, third, fifth) and name it beside the head.
  const heads = [...svg.querySelectorAll('.abcjs-note .abcjs-notehead')];
  const byChord = new Map();
  for (const h of heads) { const g = h.closest('.abcjs-note'), k = g.getAttribute('class'); if (!byChord.has(g)) byChord.set(g, []); byChord.get(g).push(h); void k; }
  let ci = 0;
  for (const [g, hs] of byChord) {
    const v = win[ci++]; if (!v) continue;
    const sorted = hs.map(h => ({ h, b: box(h) })).filter(o => o.b).sort((a, b) => b.b.y - a.b.y);   // lowest on the staff first
    let ceil = Infinity;   // labels fan upward from the lowest note so thirds, a staff space apart, never overprint
    sorted.forEach((o, i) => {
      const role = ROLES[i]; if (!role) return;
      o.h.setAttribute('fill', INK[role]); o.h.setAttribute('stroke', INK[role]); o.h.dataset.role = role; o.h.dataset.note = v.notes[i].name;
      if (ci === 1 && show.names) {
        const y = Math.min(o.b.y + o.b.height / 2 + 3, ceil - 9); ceil = y;
        const t = NSsvg('text', { class: 'bs-name', x: o.b.x + o.b.width + 4, y, fill: INK[role], 'data-role': role });
        t.textContent = v.notes[i].name; svg.appendChild(t);
      }
    });
  }
}

function render(st) {
  const el = $('bstaff'), chips = $('bchips'), cap = $('bcap'), tag = $('btag'); if (!el) return;
  LAST = st; const win = st.chords.map(voicing).filter(Boolean), first = st.chords[0];
  const hidden = st.hidden, roman = !!st.labels, show = { names: !roman };
  const width = Math.floor(el.clientWidth || 300);
  const key = [st.mode, hidden, roman, st.role, width, st.chords.map(c => c.sym).join(' '), (st.labels || []).join(' ')].join('|');
  if (key === KEY) return; KEY = key;
  $('notewin').dataset.mode = hidden ? 'hidden' : st.mode; $('notewin').dataset.chord = hidden || !first ? '' : first.sym;
  tag.textContent = LABEL[hidden ? 'hidden' : st.mode];
  if (hidden || !win.length) {
    el.innerHTML = ''; el.dataset.ready = 'false'; chips.innerHTML = '';
    cap.textContent = hidden ? 'The staff is hidden on this tier: play the chord from memory.' : 'No chord to show.'; return;
  }
  if (!globalThis.ABCJS) { cap.textContent = 'The notation engine did not load.'; return; }
  el.innerHTML = '';
  // The window is the chord in focus and the next one. abcjs lays out two whole-note bars in about 195 units (a fixed 190-unit staff plus margins, so the zoom does not jump between chords), so with
  // responsive:'resize' the SVG scales up to the panel (x1.7 at 340 px): big enough to read a third at a glance. Three bars
  // would need 292 units and shrink every notehead to x1.1, which is why the window stops at two.
  ABCJS.renderAbc(el, abcFor(st.chords.slice(0, 2), { labels: st.labels && st.labels.slice(0, 2) }), {
    staffwidth: 190, responsive: 'resize', paddingtop: 6, paddingbottom: 4, paddingleft: 6, paddingright: 6, add_classes: true,
  });
  const svg = el.querySelector('svg');
  if (svg) {
    const v = win[0];
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Treble staff. Current chord ${plain(first.sym)}${roman ? '' : ': ' + v.notes.map(n => n.name + ' ' + n.role).join(', ')}.` + (win[1] ? ` Next: ${plain(st.chords[1].sym)}.` : ''));
    decorate(svg, win, show);
    el.dataset.ready = 'true';
  }
  const v = win[0], me = st.role;
  chips.innerHTML = v.notes.map(n => `<span class="bchip${me === 'all' || me === n.role ? ' me' : ''}" data-role="${n.role}" data-name="${roman ? '' : n.name}" style="--c:var(--${n.role})"><i></i>${roman ? '' : `<b>${esc(n.name)}</b> `}<small>${n.role}${me === n.role ? ' · you' : ''}</small></span>`).join('');
  cap.textContent = roman ? `Chord ${st.labels[0]}: the notes are on the staff, find the names yourself.` :
    `${plain(first.sym)}: ${v.notes.map(n => n.name).join(' – ')} (root – third – fifth)` + (v.seventh ? `. Backing adds the 7th, ${v.seventh}.` : '.');
}
// st: { chords (the one in focus first, then what follows), mode, hidden, labels, role }.
NOTATION.show = st => render(st);
NOTATION.redraw = () => { if (LAST) { KEY = ''; render(LAST); } };
addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(NOTATION.redraw, 150); });
})();
