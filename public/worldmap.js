// The circle-of-fifths world: 12 keys, a major-key town on the rim and its relative-minor dungeon inside,
// a Giant Steps portal at the centre. Pure state rules (unlock, travel, door gate); no DOM. The game draws it.
// State: { at, opened:{loc:true}, prog:{floor:tierBitmask}, unlock }. Progress is per team.
(() => {
const { chord } = globalThis.CC.theory, { FLOORS } = globalThis.CC.content;

// town, relative-minor dungeon, the chord that opens the town's door (its V), the chord that opens the dungeon's (V of i)
const RING = [['C', 'Am', 'G', 'E'], ['G', 'Em', 'D', 'B'], ['D', 'Bm', 'A', 'F#'], ['A', 'F#m', 'E', 'C#'], ['E', 'C#m', 'B', 'G#'], ['B', 'G#m', 'F#', 'D#'],
  ['F#', 'D#m', 'C#', 'A#'], ['Db', 'Bbm', 'Ab', 'F'], ['Ab', 'Fm', 'Eb', 'C'], ['Eb', 'Cm', 'Bb', 'G'], ['Bb', 'Gm', 'F', 'D'], ['F', 'Dm', 'C', 'A']];
const CX = 180, CY = 180, R_TOWN = 138, R_DUNGEON = 88;     // map units: the map is a 360 x 360 square
const at = (i, r) => { const a = (-90 + i * 30) * Math.PI / 180; return { x: +(CX + r * Math.cos(a)).toFixed(1), y: +(CY + r * Math.sin(a)).toFixed(1) }; };

const LOCS = [];
RING.forEach(([t, d, dt, dd], i) => {
  LOCS.push({ id: t, kind: 'town', i, key: t, ...at(i, R_TOWN), door: dt });
  LOCS.push({ id: d, kind: 'dungeon', i, key: d, ...at(i, R_DUNGEON), door: dd });
});
// Giant Steps: B, G and Eb are a major third apart, so they sit 120 degrees apart on the circle. The portal is the
// centre, and its door is F#: the V of B, where the tune starts.
LOCS.push({ id: 'portal', kind: 'portal', i: -1, key: 'B', x: CX, y: CY, door: 'F#' });
const PORTAL_TOWNS = ['B', 'G', 'Eb'];

const loc = id => LOCS.find(l => l.id === id);
const START = 'C';
const label = id => id === 'portal' ? 'Giant Steps portal' : String(id).replace('#', '♯').replace(/([A-G])b/, '$1♭') + (loc(id) && loc(id).kind === 'dungeon' ? ' minor' : ' major');
const floorsAt = id => FLOORS.map((f, i) => f.node === id ? i : -1).filter(i => i >= 0);

const tiers = (prog, i) => [0, 1, 2].map(k => !!((prog[i] || 0) & (1 << k)));
const cleared = (prog, i) => (prog[i] || 0) > 0;
const floorOpen = (c, i) => i === 0 || !!c.unlock || cleared(c.prog, i - 1);

// Why a place is sealed, or '' when it is open. Only the portal and the encore town are sealed by progress.
function sealed(c, id) {
  if (c.unlock) return '';
  if (id === 'portal') { const n = [0, 1, 2, 3, 4, 5].filter(i => !cleared(c.prog, i)).map(i => i + 1); return n.length ? `Clear Floor${n.length > 1 ? 's' : ''} ${n.join(', ')} first.` : ''; }
  if (id === 'F') return cleared(c.prog, 6) ? '' : 'The encore opens after Floor 7, Giant Steps.';
  return '';
}

const doorChord = id => { const l = loc(id), ch = l && chord(l.door); return ch && { sym: l.door, notes: ch.parts.map(p => p.n), pcs: ch.parts.map(p => p.pc) }; };
const needsDoor = (c, id) => id !== c.at && !c.unlock && !(c.opened || {})[id];

// Walk the rim by the short way: the party never teleports, it walks through the neighbouring keys.
function route(from, to) {
  const town = id => { const l = loc(id); return l.kind === 'portal' ? 'B' : RING[l.i][0]; };
  const a = loc(town(from)).i, b = loc(town(to)).i, up = (b - a + 12) % 12, step = up <= 6 ? 1 : -1, n = up <= 6 ? up : 12 - up;
  const ids = [from];
  if (town(from) !== from) ids.push(town(from));
  for (let k = 1; k <= n; k++) ids.push(RING[(a + step * k + 12) % 12][0]);
  if (town(to) !== to) ids.push(to);
  return ids.filter((id, k) => id !== ids[k - 1]);
}

// travel: can the party go to `id` right now? The caller plays the door when the answer is `door`.
function travel(c, id) {
  const l = loc(id); if (!l) return { ok: false, reason: 'unknown', msg: 'No such place.' };
  if (id === c.at) return { ok: true, same: true, path: [id], ms: 0 };
  const s = sealed(c, id); if (s) return { ok: false, reason: 'sealed', msg: s };
  if (needsDoor(c, id)) { const d = doorChord(id); return { ok: false, reason: 'door', door: d, msg: `The door is shut. Play ${d.sym} (${d.notes.join(' – ')}) to open it.` }; }
  return { ok: true, path: route(c.at, id), ms: 2000 };
}
const openDoor = (c, id) => ({ ...c, opened: { ...(c.opened || {}), [id]: true } });
const arrive = (c, id) => ({ ...c, at: id });

// The door is a short playable gate: every note of the door chord, any octave, inside `windowMs`.
// presses: [{pc, t}] in ms. Anything else played is reported so the screen can say what was off.
function gate(id, presses, now, windowMs = 3000) {
  const d = doorChord(id), live = presses.filter(p => now - p.t <= windowMs && now >= p.t);
  const have = d.pcs.filter(pc => live.some(p => p.pc === pc)), wrong = [...new Set(live.map(p => p.pc).filter(pc => !d.pcs.includes(pc)))];
  return { open: have.length === d.pcs.length, have: d.notes.filter((n, k) => have.includes(d.pcs[k])), missing: d.notes.filter((n, k) => !have.includes(d.pcs[k])), wrong, door: d };
}

// The next fight worth taking: the lowest open floor without a Novice clear, then Adept, then Master.
function recommend(c) {
  for (let k = 0; k < 3; k++) for (let i = 0; i < FLOORS.length; i++) {
    if (!floorOpen(c, i) || tiers(c.prog, i)[k]) continue;
    if (!c.unlock && sealed(c, FLOORS[i].node)) continue;
    return { floor: i, tier: k, node: FLOORS[i].node };
  }
  return null;
}

const T = globalThis.CC;
T.worldmap = { RING, LOCS, PORTAL_TOWNS, START, loc, label, floorsAt, tiers, cleared, floorOpen, sealed, doorChord, needsDoor, route, travel, openDoor, arrive, gate, recommend, fresh: () => ({ at: START, opened: { [START]: true }, prog: {}, unlock: false }) };
})();
