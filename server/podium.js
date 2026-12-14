// Convert one team-only Chord Crew row into the podium leaderboard row shape.
// Pure; no network. The game row is 0–100 and may carry null grades/harmony; podium
// stores 0–1 and nullable criteria, so this is the only place units change.
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const lvl = v => (Number.isInteger(v) && v >= 0 && v <= 8 ? v : null);

export function toPodium(row) {
  if (!row || typeof row !== 'object') return null;
  const grade = row.grade && typeof row.grade === 'object' ? row.grade : null;
  if (!grade) return null;
  const score = num(row.score, 0, 100);
  const harmony = row.harmony == null ? null : num(row.harmony, 0, 100);
  if (score == null || !row.team || !Number.isInteger(row.floor) || !row.tier || !Number.isInteger(row.attempts)) return null;
  return {
    team: row.team,
    floor: row.floor,
    tier: row.tier,
    score: score / 100,
    harmony: harmony == null ? null : harmony / 100,
    grade: { A: lvl(grade.A), B: lvl(grade.B), C: lvl(grade.C), D: lvl(grade.D) },
    attempts: row.attempts,
    updated: row.updated,
  };
}
