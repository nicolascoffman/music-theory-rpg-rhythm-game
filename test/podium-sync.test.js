import test from 'node:test';
import assert from 'node:assert/strict';
import { toPodium } from '../server/podium.js';

test('podium bridge converts 0–100 to 0–1 and keeps only team fields', () => {
  const row = { team: 'Red', floor: 3, tier: 'Adept', score: 82, harmony: 61,
    grade: { A: 6, B: 7, C: null, D: 4 }, attempts: 2, updated: '2026-12-14T10:00:00.000Z',
    cleared: true, gain: 12, name: 'Maria', student: 'S07' };
  assert.deepEqual(toPodium(row), { team: 'Red', floor: 3, tier: 'Adept', score: .82, harmony: .61,
    grade: { A: 6, B: 7, C: null, D: 4 }, attempts: 2, updated: '2026-12-14T10:00:00.000Z' });
});

test('podium bridge: a null Harmony stays null, and bad rows are refused', () => {
  const r = toPodium({ team: 'Blue', floor: 1, tier: 'Novice', score: 0, harmony: null,
    grade: { A: null, B: null, C: 6, D: null }, attempts: 1, updated: '2026-12-14T10:00:00.000Z' });
  assert.equal(r.harmony, null);
  assert.equal(toPodium({ ...r, team: 'a@b.c' })?.team, 'a@b.c'); // label validation belongs to the server/teams module
  assert.equal(toPodium(null), null);
  assert.equal(toPodium({ team: 'X', floor: 1, tier: 'Novice', score: 82, attempts: 1 }), null, 'missing grade is refused');
  assert.equal(toPodium({ team: 'X', floor: 1, tier: 'Novice', score: 101, grade: {}, attempts: 1 }), null, 'score out of range is refused');
});
