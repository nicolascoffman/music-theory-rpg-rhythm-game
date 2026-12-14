// Attempt scoring, best/latest, and the provisional MYP A–D proposal. Pure: no DOM, no storage.
//
// This is a PROPOSAL from gameplay evidence, quoting its reasons. It is never a grade: there is no total, no
// final level, and nothing here writes to Toddle or a gradebook. A teacher accepts or overrides each criterion,
// and only the teacher's decision is a level. Evidence belongs to a team, never to a student.
(() => {
const { WIN_MS, TIERS } = globalThis.CC.content;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
// A weighted mean over the terms that have evidence; a missing term (null) is left out, not counted as zero.
const blend = pairs => { let w = 0, s = 0; for (const [wt, x] of pairs) if (x != null && !Number.isNaN(x)) { w += wt; s += wt * x; } return w ? s / w : null; };
const level = x => x == null ? null : clamp(Math.round(8 * x), 0, 8);
const band = l => l == null ? null : l >= 7 ? 'A' : l >= 5 ? 'B' : l >= 3 ? 'C' : l >= 1 ? 'D' : '—';
const CRIT = { A: 'Investigating', B: 'Developing', C: 'Creating / Performing', D: 'Evaluating' };
// How many events a criterion needs before it will propose anything, and how many make it "high" confidence.
const NEED = { A: 4, B: 3, C: 2, D: 2 };
const confidence = (n, need) => n < need ? null : n < 2 * need ? 'low' : n < 4 * need ? 'medium' : 'high';

// ---------- one attempt ----------
// attempt: { floor, tier, role, total, made, tight, errMs, harmony, streak, completed, win, hard, t }
//   total = chords in the chart; made = chords the team landed; errMs = mean timing error of landed notes (ms, absolute);
//   harmony = share of chords landed together within 30 ms (0–1) or null when the parts were not judged together.
const acc = a => a.total ? a.made / a.total : 0;
const timing = a => a.errMs == null ? null : 1 - clamp(a.errMs / WIN_MS[TIERS[a.tier].win]);
const score = a => Math.round(100 * (0.6 * acc(a) + 0.25 * (timing(a) ?? 0) + 0.15 * (a.made ? a.tight / a.made : 0)));

const floors = at => [...new Set(at.map(a => a.floor))].sort((x, y) => x - y);
const ofFloor = (at, f) => at.filter(a => a.floor === f);
const bestOf = list => list.reduce((b, a) => !b || score(a) >= score(b) ? a : b, null);   // a tie goes to the later attempt

// Repeats improve the score: best and latest are both kept, and the change since last time is shown.
function changes(at, f) {
  const list = ofFloor(at, f); if (!list.length) return null;
  const latest = list[list.length - 1], previous = list.length > 1 ? list[list.length - 2] : null, best = bestOf(list);
  const row = (k, name, get, unit, lowerBetter) => {
    const to = get(latest), from = previous && get(previous); if (to == null) return null;
    const d = from == null ? null : Math.round(to - from);
    return { k, name, to: Math.round(to), from: from == null ? null : Math.round(from), delta: d, better: d == null || d === 0 ? null : lowerBetter ? d < 0 : d > 0, text: from == null ? `${name} ${Math.round(to)}${unit}` : `${name} ${Math.round(from)} → ${Math.round(to)}${unit}` };
  };
  const items = [row('score', 'Score', score, ''), row('acc', 'Chords landed', a => 100 * acc(a), '%'), row('err', 'Timing off by', a => a.errMs, ' ms', true), row('harmony', 'Harmony', a => a.harmony == null ? null : 100 * a.harmony, '%')].filter(Boolean);
  return { n: list.length, latest, previous, best, bestScore: score(best), latestScore: score(latest), bestIsLatest: best === latest, items };
}

// ---------- the four criteria ----------
const evOf = team => ({ riddles: [], bestiary: {}, style: {}, reflections: [], graphViews: 0, ...(team.ev || {}) });

function critA(at, ev) {
  const asked = ev.riddles.length, right = ev.riddles.filter(r => r.ok).length;
  const seen = new Set([...floors(at), ...ev.riddles.map(r => r.f)]);
  const viewed = [...seen].filter(f => ev.bestiary[f]).length, styleOk = [...seen].filter(f => ev.style[f] && ev.style[f].ok).length, styleN = [...seen].filter(f => ev.style[f]).length;
  const n = asked + Object.keys(ev.bestiary).length + Object.keys(ev.style).length;
  const x = blend([[.5, asked ? right / asked : null], [.2, seen.size ? viewed / seen.size : null], [.3, seen.size ? styleOk / seen.size : null]]);
  return { n, x, basis: [`Riddle doors: ${right} of ${asked} right`, `Bestiary opened on ${viewed} of ${seen.size} floors met`, `Style question: ${styleOk} right of ${styleN} answered`] };
}
function critB(at) {
  const fl = floors(at), repeats = at.length - fl.length;
  const gains = fl.map(f => ofFloor(at, f)).filter(l => l.length > 1).map(l => clamp((score(bestOf(l)) - score(l[0])) / 25));
  const won = at.filter(a => a.win).map(a => a.tier), top = won.length ? Math.max(...won) + 1 : 0;
  const roles = new Set(at.map(a => a.role).filter(Boolean)), parts = ['root', 'third', 'fifth'].filter(r => roles.has(r)).length || (roles.has('all') ? 1 : 0);
  const x = blend([[.35, gains.length ? mean(gains) : null], [.25, at.length ? top / 3 : null], [.2, at.length ? clamp(repeats / 4) : null], [.2, at.length ? clamp(parts / 3) : null]]);
  return { n: at.length, x, basis: [gains.length ? `Best score rose ${Math.round(25 * mean(gains))} points on average over repeat attempts` : 'No floor repeated yet, so improvement is not measured', `Highest tier cleared: ${top ? TIERS[top - 1].n : 'none yet'}`, `${repeats} practice repeat${repeats === 1 ? '' : 's'}`, `Parts played: ${parts} of 3`] };
}
function critC(at) {
  const best = floors(at).map(f => bestOf(ofFloor(at, f)));        // the best run on each floor: repeats lift this
  const h = best.map(a => a.harmony).filter(v => v != null);
  const x = blend([[.35, mean(best.map(acc))], [.2, mean(best.map(timing).filter(v => v != null))], [.15, h.length ? mean(h) : null], [.15, best.length ? best.filter(a => a.completed).length / best.length : null], [.15, mean(best.map(a => a.total ? clamp((a.streak || 0) / a.total) : 0))]]);
  const e = best.map(a => a.errMs).filter(v => v != null);
  return { n: at.length, x, basis: [`Chords landed: ${best.length ? Math.round(100 * mean(best.map(acc))) : 0}% (best run per floor)`, e.length ? `Timing off by ${Math.round(mean(e))} ms on average` : 'No timing yet', h.length ? `Harmony: ${Math.round(100 * mean(h))}% of chords together` : 'Harmony not measured (needs parts judged together)', `Finished the chart on ${best.filter(a => a.completed).length} of ${best.length} floors`] };
}
function critD(at, ev) {
  const rs = ev.reflections, hardN = rs.filter(r => r.hard && r.hardTrue), hardOk = hardN.filter(r => r.hard === r.hardTrue).length;
  // A stated plan is followed when the next attempt on that floor did it: harder tier, or a different part.
  const evaluable = rs.map(r => { const l = ofFloor(at, r.f), i = l.findIndex(a => a.id === r.aid), nx = i >= 0 ? l[i + 1] : null; if (!nx || !['tier', 'swap'].includes(r.plan)) return null; return r.plan === 'tier' ? nx.tier > l[i].tier : nx.role !== l[i].role; }).filter(v => v != null);
  const finished = at.filter(a => a.completed).length, n = rs.length + ev.graphViews;
  const x = blend([[.3, finished ? clamp(rs.length / finished) : null], [.25, hardN.length ? hardOk / hardN.length : null], [.2, evaluable.length ? evaluable.filter(Boolean).length / evaluable.length : null], [.25, at.length ? clamp(ev.graphViews / 2) : null]]);
  return { n, x, basis: [`Reflections: ${rs.length} for ${finished} finished runs`, hardN.length ? `Named the chord they missed most: ${hardOk} of ${hardN.length} right` : 'No hardest-chord answer yet', evaluable.length ? `Followed their own plan: ${evaluable.filter(Boolean).length} of ${evaluable.length}` : 'No plan to check yet', `Attempt graph opened ${ev.graphViews} time${ev.graphViews === 1 ? '' : 's'}`] };
}

// The proposal: one entry per criterion. level is null (state 'nee') until there is enough evidence.
function propose(team) {
  const at = team.attempts || [], ev = evOf(team);
  const raw = { A: critA(at, ev), B: critB(at), C: critC(at), D: critD(at, ev) }, out = {};
  for (const k of 'ABCD') {
    const r = raw[k], conf = confidence(r.n, NEED[k]), ok = conf != null && r.x != null, l = ok ? level(r.x) : null;
    out[k] = { crit: CRIT[k], level: l, band: band(l), evidence: r.n, need: NEED[k], confidence: ok ? conf : null, state: ok ? 'proposal' : 'nee', basis: r.basis };
  }
  return out;
}

// What a floor's badge on the map shows: the performance band of the team's best run there (criterion C inputs only).
function floorBand(at, f) {
  const b = bestOf(ofFloor(at, f)); if (!b) return null;
  const l = level(critC([b]).x); return { level: l, band: band(l), score: score(b) };
}

// ---------- the teacher's call ----------
// decisions: { A:{status,level,proposed,at}, ... }. Only these are levels; the proposal is never one.
const validLevel = l => Number.isInteger(l) && l >= 0 && l <= 8;
const accept = (dec, k, proposal, now = Date.now()) => proposal[k].level == null ? dec : { ...dec, [k]: { status: 'accepted', level: proposal[k].level, proposed: proposal[k].level, at: now } };
const override = (dec, k, proposal, lv, now = Date.now()) => validLevel(lv) ? { ...dec, [k]: { status: 'overridden', level: lv, proposed: proposal[k].level, at: now } } : dec;

// What the podium row carries: the machine's proposed levels (null = not enough evidence), never a teacher decision.
const gradeRow = team => { const p = propose(team); return { A: p.A.level, B: p.B.level, C: p.C.level, D: p.D.level }; };

globalThis.CC.assessment = { CRIT, NEED, blend, level, band, confidence, acc, timing, score, floors, ofFloor, bestOf, changes, evOf, propose, floorBand, validLevel, accept, override, gradeRow };
})();
