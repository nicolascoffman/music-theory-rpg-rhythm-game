// Top-down walking for the Prologue room. Pure: no DOM, no clock. Loads as a classic <script> (file:// safe)
// and as a side-effect import in Node tests; both attach to globalThis.CC.walk.
//
// The rules (each one is pinned by test/walk.test.js and by tools/intro-movement-check.mjs):
//   * one speed in every direction: input is a unit vector, so a diagonal covers the same ground per second;
//   * the hero's FEET (a small box, not the 34 px sprite) collide with walls and pillars, so the sprite may
//     overlap the pillar it walks behind but the feet never enter it;
//   * movement is per axis in <= 1 px chunks and stops flush on the edge (no tunnelling, no frame-rate gap),
//     which makes a blocked diagonal slide along the face instead of sticking;
//   * facing is 8-way and follows the input, not the result, so a hero pushing a wall still faces it.
(() => {
const DIR = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
  'up-left': [-1, -1], 'up-right': [1, -1], 'down-left': [-1, 1], 'down-right': [1, 1],
};
const FACINGS = ['up', 'up-right', 'right', 'down-right', 'down', 'down-left', 'left', 'up-left'];

// The room. One copy: intro.js draws it, the tests walk it.
const ROOM = {
  W: 400, H: 260, WALL: 14, SPEED: 110,           // logical pixels, pixels per second
  STRIDE: 14,                                     // pixels walked per footstep (drives the bob)
  foot: { hw: 11, up: 5, down: 3 },               // feet box: half-width, reach above and below the feet point
  minX: 30, maxX: 370, minY: 64, maxY: 236,       // where the feet point may go (inside the walls)
  obstacles: [
    { x: 132, y: 138, w: 28, h: 28 },             // pillar, left of Tia's lane
    { x: 240, y: 138, w: 28, h: 28 },             // pillar, right of Tia's lane
    { x: 178, y: 18,  w: 44, h: 30 },             // altar door (behind the walkable floor)
  ],
  // Stones are pressure plates on the floor: walkable, matched by role. y is the plate centre = where feet rest.
  stones: [{ role: 'root', x: 88, y: 201 }, { role: 'third', x: 200, y: 201 }, { role: 'fifth', x: 312, y: 201 }],
  stoneRx: 17, stoneRy: 14,                       // a hero is "on" a stone when the feet point is inside this box
  homeY: 100,
};

const clamp1 = v => Math.max(-1, Math.min(1, v));
const facingName = (dx, dy) => [dy < 0 ? 'up' : dy > 0 ? 'down' : '', dx < 0 ? 'left' : dx > 0 ? 'right' : ''].filter(Boolean).join('-') || null;

// Any mix of direction names (keys and pad buttons together) -> a unit vector and the 8-way facing.
// Opposite directions cancel; a null facing means "no input".
function wish(dirs) {
  let dx = 0, dy = 0;
  for (const d of dirs) { const v = DIR[d]; if (v) { dx += v[0]; dy += v[1]; } }
  dx = clamp1(dx); dy = clamp1(dy);
  if (!dx && !dy) return { dx: 0, dy: 0, facing: null };
  const len = Math.hypot(dx, dy);
  return { dx: dx / len, dy: dy / len, facing: facingName(dx, dy) };
}

function blocked(x, y, room = ROOM) {
  if (x < room.minX || x > room.maxX || y < room.minY || y > room.maxY) return true;
  const f = room.foot;
  for (const o of room.obstacles) {
    if (x + f.hw > o.x && x - f.hw < o.x + o.w && y + f.down > o.y && y - f.up < o.y + o.h) return true;
  }
  return false;
}

// Move along one axis by d, 1 px at a time; on contact bisect to the edge so the hero stops flush.
function moveAxis(pos, axis, d, room) {
  let rem = d;
  while (Math.abs(rem) > 1e-9) {
    const s = Math.abs(rem) > 1 ? Math.sign(rem) : rem;
    const nx = axis === 'x' ? pos.x + s : pos.x, ny = axis === 'y' ? pos.y + s : pos.y;
    if (!blocked(nx, ny, room)) { pos.x = nx; pos.y = ny; rem -= s; continue; }
    let lo = 0, hi = s;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      (axis === 'x' ? blocked(pos.x + mid, pos.y, room) : blocked(pos.x, pos.y + mid, room)) ? hi = mid : lo = mid;
    }
    if (axis === 'x') pos.x += lo; else pos.y += lo;
    return;
  }
}

// One simulation step. pos = { x, y } is changed in place. Returns the distance actually walked.
function step(pos, w, dt, room = ROOM) {
  if (!w.facing) return 0;
  const x0 = pos.x, y0 = pos.y, d = room.SPEED * dt;
  moveAxis(pos, 'x', w.dx * d, room);
  moveAxis(pos, 'y', w.dy * d, room);
  return Math.hypot(pos.x - x0, pos.y - y0);
}

const onStone = (pos, stone, room = ROOM) => Math.abs(pos.x - stone.x) <= room.stoneRx && Math.abs(pos.y - stone.y) <= room.stoneRy;

const T = globalThis.CC ||= {};
T.walk = { DIR, FACINGS, ROOM, wish, facingName, blocked, step, onStone };
})();
