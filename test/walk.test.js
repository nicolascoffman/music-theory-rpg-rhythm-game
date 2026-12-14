// The Prologue's walking rules (public/walk.js): one speed, unit diagonals, 8-way facing, feet that never enter
// a wall or pillar, flush stops that do not depend on the frame rate, and a route from every home to every stone.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/walk.js';
const { DIR, FACINGS, ROOM, wish, blocked, step, onStone } = globalThis.CC.walk;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const run = (pos, dirs, seconds, dt = 1 / 120) => { const w = wish(dirs); let d = 0; for (let t = 0; t < seconds - 1e-9; t += dt) d += step(pos, w, Math.min(dt, seconds - t)); return d; };
const rng = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

test('walk: every direction covers the same ground per second, diagonals included', () => {
  for (const d of Object.keys(DIR)) {
    const pos = { x: 200, y: 110 };
    const dist = run(pos, [d], 0.25);
    assert.ok(near(dist, ROOM.SPEED * 0.25), `${d}: ${dist}`);
    assert.ok(near(Math.hypot(pos.x - 200, pos.y - 110), ROOM.SPEED * 0.25), `${d} displacement`);
  }
});

test('walk: arrow keys and pad buttons mix: up+right equals up-right, opposites cancel, three keys settle', () => {
  assert.deepEqual(wish(['up', 'right']), wish(['up-right']));
  assert.deepEqual(wish(['up', 'up-right']), wish(['up-right']));
  assert.equal(wish(['left', 'right']).facing, null);
  assert.equal(wish(['up', 'left', 'right']).facing, 'up');
  assert.equal(wish([]).facing, null);
  for (const d of FACINGS) { const w = wish([d]); assert.ok(near(Math.hypot(w.dx, w.dy), 1), d); assert.equal(w.facing, d); }
});

test('walk: eight distinct facings, one per direction', () => {
  assert.equal(new Set(FACINGS.map(f => wish([f]).facing)).size, 8);
  assert.equal(wish(['down', 'left']).facing, 'down-left');
  assert.equal(wish(['up', 'right']).facing, 'up-right');
});

test('walk: the homes, stones and plates are legal places to stand', () => {
  for (const s of ROOM.stones) {
    assert.ok(!blocked(s.x, s.y), `${s.role} stone is walkable`);
    assert.ok(!blocked(s.x, ROOM.homeY), `${s.role} home is walkable`);
    assert.ok(onStone(s, s));
  }
});

test('walk: feet stop flush against every pillar face, from all four sides, at any frame rate', () => {
  for (const [i, o] of ROOM.obstacles.slice(0, 2).entries()) {
    const f = ROOM.foot, midX = o.x + o.w / 2, midY = o.y + o.h / 2;
    const cases = [
      { from: [o.x - 40, midY], dir: 'right', axis: 'x', edge: o.x - f.hw },
      { from: [o.x + o.w + 40, midY], dir: 'left', axis: 'x', edge: o.x + o.w + f.hw },
      { from: [midX, o.y - 30], dir: 'down', axis: 'y', edge: o.y - f.down },
      { from: [midX, o.y + o.h + 30], dir: 'up', axis: 'y', edge: o.y + o.h + f.up },
    ];
    for (const c of cases) for (const dt of [1 / 240, 1 / 60, 1 / 20]) {
      const pos = { x: c.from[0], y: c.from[1] };
      assert.ok(!blocked(pos.x, pos.y), `start ${c.dir} ${i}`);
      run(pos, [c.dir], 2, dt);
      assert.ok(Math.abs(pos[c.axis] - c.edge) < 0.01, `pillar ${i} ${c.dir} dt=${dt}: ${pos[c.axis]} vs ${c.edge}`);
      assert.ok(!blocked(pos.x, pos.y));
    }
  }
});

test('walk: feet stop flush against all four walls', () => {
  for (const [dir, axis, edge] of [['left', 'x', ROOM.minX], ['right', 'x', ROOM.maxX], ['up', 'y', ROOM.minY], ['down', 'y', ROOM.maxY]]) {
    const pos = { x: 200, y: 110 };
    run(pos, [dir], 5, 1 / 30);
    assert.ok(near(pos[axis], edge, 0.01), `${dir}: ${pos[axis]}`);
  }
});

test('walk: a diagonal into a pillar slides along its face and never sticks or enters', () => {
  const o = ROOM.obstacles[0], pos = { x: o.x - 20, y: o.y + 2 };
  run(pos, ['right', 'down'], 0.3);
  assert.ok(!blocked(pos.x, pos.y));
  assert.ok(pos.y > o.y + 2 + 18, `slid down the face: y=${pos.y}`);
  assert.ok(near(pos.x, o.x - ROOM.foot.hw, 0.01));
});

test('walk: 40,000 random steps of random 8-way input at random frame times never put the feet in a solid', () => {
  const r = rng(7), names = Object.keys(DIR);
  for (const home of ROOM.stones) {
    const pos = { x: home.x, y: ROOM.homeY };
    let w = wish([names[0]]);
    for (let i = 0; i < 40000 / 3; i++) {
      if (i % 40 === 0) w = wish(Array.from({ length: Math.floor(r() * 3) }, () => names[Math.floor(r() * 8)]));
      const dt = 0.001 + r() * 0.049, d = step(pos, w, dt);
      assert.ok(d <= ROOM.SPEED * dt + 1e-6, `faster than ${ROOM.SPEED}: ${d / dt}`);
      assert.ok(!blocked(pos.x, pos.y), `inside a solid at ${pos.x},${pos.y}`);
    }
  }
});

test('walk: from every home there is a route to every stone (flood fill over the walkable floor)', () => {
  const cell = 2, seen = new Set(), key = (x, y) => `${x},${y}`;
  const start = ROOM.stones[0], q = [[start.x, ROOM.homeY]];
  seen.add(key(...q[0]));
  while (q.length) {
    const [x, y] = q.pop();
    for (const [dx, dy] of Object.values(DIR)) {
      const nx = x + dx * cell, ny = y + dy * cell;
      if (!seen.has(key(nx, ny)) && !blocked(nx, ny)) { seen.add(key(nx, ny)); q.push([nx, ny]); }
    }
  }
  for (const home of ROOM.stones) assert.ok(seen.has(key(home.x, ROOM.homeY)), `${home.role} home is connected`);
  for (const s of ROOM.stones) {
    let hit = false;
    for (const k of seen) { const [x, y] = k.split(',').map(Number); if (onStone({ x, y }, s)) { hit = true; break; } }
    assert.ok(hit, `${s.role} stone is reachable`);
  }
});

test('walk: pressing down from home puts each hero on its own stone, and no other', () => {
  for (const s of ROOM.stones) {
    const pos = { x: s.x, y: ROOM.homeY }, w = wish(['down']);
    let t = 0;
    while (!onStone(pos, s) && t < 5) { step(pos, w, 1 / 120); t += 1 / 120; }
    assert.ok(onStone(pos, s), `${s.role} arrives`);
    assert.ok(t < 1.5, `${s.role} arrives in ${t.toFixed(2)} s`);
    for (const o of ROOM.stones) if (o !== s) assert.ok(!onStone(pos, o), `${s.role} is only on its own stone`);
  }
});
