// Teams: de-identified labels, part rotation, storage shape, and the team-only leaderboard. Pure: no DOM.
// A team is a label like "Team 1" or "Red". There is no field anywhere for a student's name, email, ID or grade,
// and no per-person timing: a run is stored as team totals. validRow() is the gate for anything sent to a server.
(() => {
const { FLOORS, TIERS } = globalThis.CC.content, A = globalThis.CC.assessment, M = globalThis.CC.worldmap;
const PARTS = ['root', 'third', 'fifth'];
const SOLO = 'solo';
const SUGGEST = ['Team 1', 'Team 2', 'Team 3', 'Team 4', 'Team 5', 'Team 6', 'Red', 'Blue', 'Green', 'Gold', 'Violet', 'Orange'];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

// Short, plain labels only. Four or more digits in a row looks like a school ID, so it is refused.
function cleanLabel(s) {
  const label = String(s ?? '').trim().replace(/\s+/g, ' ');
  if (!label) return { ok: false, msg: 'Type a team label, like Team 1 or Red.' };
  if (label.length > 16) return { ok: false, msg: 'Keep the label to 16 characters.' };
  if (!/^[\p{L}\p{N}][\p{L}\p{N} \-]*$/u.test(label)) return { ok: false, msg: 'Use letters, numbers, spaces and dashes only.' };
  if (/\d{4,}/.test(label)) return { ok: false, msg: 'That looks like an ID number. Use a label like Team 1 or Red.' };
  return { ok: true, label };
}
const slug = l => l.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
const freshEv = () => ({ riddles: [], bestiary: {}, style: {}, reflections: [], graphViews: 0 });
const newTeam = label => ({ id: slug(label), label, rotation: 0, state: M.fresh(), attempts: [], ev: freshEv(), decision: {} });

// Seats are anonymous slots 1–3 on a team. Rotating moves every seat to the next part.
const seatPart = (team, seat) => PARTS[(((seat - 1) + team.rotation) % 3 + 3) % 3];
const rotate = (team, by = 1) => ({ ...team, rotation: ((team.rotation + by) % 3 + 3) % 3 });

// ---------- storage ----------
const KEY = 'chordcrew.teams.v2';
const heal = t => ({ ...newTeam(t.label || 'Team'), ...t, state: { ...M.fresh(), ...(t.state || {}) }, ev: { ...freshEv(), ...(t.ev || {}) }, attempts: t.attempts || [], decision: t.decision || {} });
function load(storage) {
  let db; try { db = JSON.parse(storage.getItem(KEY) || 'null'); } catch (e) { db = null; }
  if (!db || !db.teams) {
    db = { v: 2, current: SOLO, order: [SOLO], teams: { [SOLO]: newTeam('Solo') } };
    try { db.teams[SOLO].state.prog = JSON.parse(storage.getItem('chordcrew.prog') || '{}'); } catch (e) { /* keep empty */ }   // progress from the first build
  }
  db.teams[SOLO] = heal({ ...(db.teams[SOLO] || {}), id: SOLO, label: 'Solo' });
  for (const id of Object.keys(db.teams)) db.teams[id] = heal({ ...db.teams[id], id });
  db.order = [SOLO, ...(db.order || []).filter(id => id !== SOLO && db.teams[id])];
  if (!db.teams[db.current]) db.current = SOLO;
  return db;
}
const save = (storage, db) => { try { storage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* private mode: play on */ } };
const current = db => db.teams[db.current];
function addTeam(db, raw) {
  const c = cleanLabel(raw); if (!c.ok) return c;
  const id = slug(c.label); if (db.teams[id]) return { ok: false, msg: `${c.label} already exists.` };
  db.teams[id] = newTeam(c.label); db.order.push(id); db.current = id;
  return { ok: true, label: c.label, id };
}
function removeTeam(db, id) {
  if (id === SOLO || !db.teams[id]) return false;
  delete db.teams[id]; db.order = db.order.filter(x => x !== id); if (db.current === id) db.current = SOLO; return true;
}

// ---------- the podium row: one per team per floor, team totals only ----------
// { team, floor (1-based), tier, score, harmony (0–100 or null), grade:{A,B,C,D} (proposed levels or null),
//   attempts, updated (ISO), cleared, gain }.  cleared / gain are what the ranking formula needs from a row.
const ROW_KEYS = ['team', 'floor', 'tier', 'score', 'harmony', 'grade', 'attempts', 'updated', 'cleared', 'gain'];
function rowsFor(team) {
  if (team.id === SOLO) return [];
  const grade = A.gradeRow(team);
  return A.floors(team.attempts).map(f => {
    const list = A.ofFloor(team.attempts, f), b = A.bestOf(list);
    return { team: team.label, floor: f + 1, tier: TIERS[b.tier].n, score: A.score(b), harmony: b.harmony == null ? null : Math.round(100 * b.harmony), grade,
      attempts: list.length, updated: new Date(Math.max(...list.map(a => a.t || 0))).toISOString(), cleared: M.cleared(team.state.prog, f), gain: Math.max(0, A.score(b) - A.score(list[0])) };
  });
}
const isInt = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
// Server side gate: exactly these fields, a clean label, sane numbers. Anything else (a name, an email) is refused.
function validRow(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  if (Object.keys(r).some(k => !ROW_KEYS.includes(k))) return null;
  const c = cleanLabel(r.team); if (!c.ok || c.label === 'Solo') return null;
  const g = r.grade; if (!g || typeof g !== 'object' || Object.keys(g).some(k => !'ABCD'.includes(k) || k.length !== 1)) return null;
  for (const k of 'ABCD') if (g[k] != null && !isInt(g[k], 0, 8)) return null;
  if (!isInt(r.floor, 1, FLOORS.length) || !TIERS.some(t => t.n === r.tier) || !isInt(r.score, 0, 100) || !isInt(r.attempts, 1, 9999)) return null;
  if (r.harmony != null && !isInt(r.harmony, 0, 100)) return null;
  if (r.cleared != null && typeof r.cleared !== 'boolean') return null;
  if (r.gain != null && !isInt(r.gain, 0, 100)) return null;
  const u = Date.parse(r.updated); if (Number.isNaN(u)) return null;
  return { team: c.label, floor: r.floor, tier: r.tier, score: r.score, harmony: r.harmony ?? null, grade: { A: g.A ?? null, B: g.B ?? null, C: g.C ?? null, D: g.D ?? null }, attempts: r.attempts, updated: new Date(u).toISOString(), cleared: !!r.cleared, gain: r.gain ?? 0 };
}

// ---------- ranking ----------
const WEIGHTS = { P: 50, H: 25, F: 15, I: 10 };
const FORMULA = 'Points = 50% performance + 25% Harmony + 15% floors cleared + 10% improvement. Performance is the average of the team\'s best score on each floor it has played. Harmony is the share of chords landed together (counted only where parts were judged together). Floors cleared is out of ' + FLOORS.length + '. Improvement is the points gained from a floor\'s first attempt to its best. A missing part is left out, not scored as zero. Ties go to performance, then Harmony.';
function rankRows(rows) {
  const by = {}; for (const r of rows) (by[r.team] ||= []).push(r);
  const out = Object.entries(by).map(([team, rs]) => {
    const P = mean(rs.map(r => r.score)), hs = rs.map(r => r.harmony).filter(v => v != null), H = hs.length ? mean(hs) : null;
    const F = 100 * rs.filter(r => r.cleared).length / FLOORS.length, gs = rs.filter(r => r.attempts > 1).map(r => 100 * clamp(r.gain / 30)), I = gs.length ? mean(gs) : null;
    const pts = A.blend([[WEIGHTS.P, P], [WEIGHTS.H, H], [WEIGHTS.F, F], [WEIGHTS.I, I]]);
    const best = rs.reduce((b, r) => !b || r.score > b.score ? r : b, null);
    return { team, points: Math.round(pts * 10) / 10, P, H, F, I, floors: rs.length, cleared: rs.filter(r => r.cleared).length, attempts: rs.reduce((s, r) => s + r.attempts, 0), best, grade: best.grade, updated: rs.map(r => r.updated).sort().pop() };
  });
  out.sort((a, b) => b.points - a.points || b.P - a.P || (b.H ?? -1) - (a.H ?? -1) || a.team.localeCompare(b.team));
  out.forEach((r, i) => { r.rank = i > 0 && out[i - 1].points === r.points && out[i - 1].P === r.P && out[i - 1].H === r.H ? out[i - 1].rank : i + 1; });
  return out;
}
const rowsOf = db => db.order.flatMap(id => rowsFor(db.teams[id]));

globalThis.CC.teams = { PARTS, SOLO, SUGGEST, cleanLabel, slug, newTeam, seatPart, rotate, load, save, current, addTeam, removeTeam, ROW_KEYS, rowsFor, rowsOf, validRow, WEIGHTS, FORMULA, rankRows };
})();
