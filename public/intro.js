// Chord Crew prologue: a top-down room where three heroes walk onto the note stones C, E and G
// to unite the party and make the C major chord. The treble staff is real notation (vendored abcjs).
(() => {
const CC = globalThis.CC, $ = id => document.getElementById(id);
const ART = CC.art, P = ART.PAL, THEORY = CC.theory, WALK = CC.walk;

// Logical room size; the canvas is scaled by CSS with image-rendering: pixelated.
// Geometry, speed and collision live in walk.js (pure, tested in test/walk.test.js); this file draws and wires.
const ROOM = WALK.ROOM, { W, H, WALL } = ROOM;
const FACE_GRACE = 0.07;                                   // seconds a diagonal facing survives one key being lifted first
const STEP = 1 / 120;                                      // fixed simulation step: same walk at 30, 60 or 144 fps

// The chord comes from the game's own theory module: root C, third E, fifth G.
const CHORD = THEORY.chord('C');
const ROLE_META = {
  root:  { name: 'Bram',  key: '1', ramp: P.red,  css: 'var(--root)'  },
  third: { name: 'Tia',   key: '2', ramp: P.blue, css: 'var(--third)' },
  fifth: { name: 'Quinn', key: '3', ramp: P.gold, css: 'var(--fifth)' },
};
const ROLES = ['root', 'third', 'fifth'];
const NOTES = CHORD.parts.map((p, i) => {
  const role = ROLES[i], midi = 60 + p.pc;                 // C4 = MIDI 60, E4 = 64, G4 = 67
  return { role, note: p.n, pc: p.pc, midi, label: p.n + Math.floor(midi / 12 - 1),
    freq: 440 * Math.pow(2, (midi - 69) / 12), spec: i === 0 ? P.red[3] : i === 1 ? P.blue[3] : P.gold[3],
    hero: ROLE_META[role].name, ramp: ROLE_META[role].ramp };
});
const NOTE_BY_ROLE = Object.fromEntries(NOTES.map(n => [n.role, n]));

// Three stones in a row, the heroes start just above their own stone.
const STONES = NOTES.map((n, i) => ({ ...n, x: ROOM.stones[i].x, y: ROOM.stones[i].y }));
const START_X = STONES.map(s => s.x);
const OBSTACLES = ROOM.obstacles;

// ---------- pixel helpers ----------
const abgr = hex => { const n = parseInt(hex.slice(1), 16); return (0xff000000 | ((n & 255) << 16) | ((n & 0xff00)) | (n >> 16)) >>> 0; };

function makeBack(buf, role) {
  // Back view: the same sprite with the skin of the head area painted in the hero's hair/hat ramp.
  const src = buf.c, c = document.createElement('canvas'); c.width = buf.w; c.height = buf.h;
  const x = c.getContext('2d'); x.drawImage(src, 0, 0);
  const img = x.getImageData(0, 0, c.width, c.height), u = new Uint32Array(img.data.buffer);
  const skin = new Set(P.skin.map(abgr));
  const paint = abgr({ root: P.orange[2], third: P.violet[2], fifth: P.wood[2] }[role]);
  const headBottom = Math.floor(c.height * 0.64);
  // From behind there are no eyes, brows or mouth: inside the face (middle of the sprite, the rows that held skin) they take the hair colour too.
  const features = new Set([P.white, P.ink[0], P.red[2], P.red[3], P.orange[1]].map(abgr));
  let top = headBottom, bottom = 0;
  for (let y = 0; y < headBottom; y++) for (let px = 0; px < c.width; px++) if (skin.has(u[y * c.width + px])) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  for (let y = 0; y < headBottom; y++) for (let px = 0; px < c.width; px++) {
    const k = y * c.width + px;
    if (skin.has(u[k])) u[k] = paint;
    else if (y >= top && y <= bottom && Math.abs(px - c.width / 2) <= 8 && features.has(u[k])) u[k] = paint;
  }
  x.putImageData(img, 0, 0);
  return c;
}

// ---------- background (painted once with the game's own pixel buffer) ----------
const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
function paintRoom() {
  const b = new ART.Buf(W, H);
  // Moss floor: 16 px tiles, dithered, with a few tufts.
  for (let ty = 0; ty < H; ty += 16) for (let tx = 0; tx < W; tx += 16) {
    const alt = ((tx / 16 + ty / 16) & 1);
    b.rect(tx, ty, 16, 16, alt ? P.moss[0] : P.ink[2]);
    b.stipple(tx, ty, 16, 16, alt ? P.moss[1] : P.moss[0], .35);
  }
  // A worn stone path under each stone and up to the altar.
  for (const sx of START_X) {
    for (let y = 76; y < 214; y += 12) {
      b.rect(sx - 14, y, 28, 12, P.stone[0]);
      b.stipple(sx - 14, y, 28, 12, P.stone[1], .4);
      b.rect(sx - 14, y, 28, 1, P.stone[1]);
    }
  }
  b.rect(184, 48, 32, 40, P.stone[0]); b.stipple(184, 48, 32, 40, P.stone[1], .45);
  // Stone walls around the room.
  b.box(0, 0, W, WALL, P.stone, { tex: 'brick', t: 2 });
  b.box(0, H - WALL, W, WALL, P.stone, { tex: 'brick', t: 2 });
  b.box(0, 0, WALL, H, P.stone, { tex: 'brick', t: 2 });
  b.box(W - WALL, 0, WALL, H, P.stone, { tex: 'brick', t: 2 });
  // Two stone pillars.
  for (const o of OBSTACLES.slice(0, 2)) {
    b.box(o.x, o.y, o.w, o.h, P.stone, { tex: 'brick' });
    b.rect(o.x + 4, o.y + o.h - 4, o.w - 8, 4, P.stone[1]);
    b.px(o.x + 12, o.y + 4, P.gold[4]); b.px(o.x + o.w - 13, o.y + 4, P.gold[4]);
  }
  // Torches by the altar (static glow is drawn live).
  bg.getContext('2d').drawImage(b.flush().c, 0, 0);
}

// ---------- state ----------
const state = {
  active: 'root', united: false, chordPlays: 0, lastChord: [], audio: 'idle',
};
const heroes = {};
ROLES.forEach((role, i) => {
  const front = ART.hero(role);
  heroes[role] = {
    role, name: ROLE_META[role].name, note: NOTE_BY_ROLE[role].note, spec: NOTE_BY_ROLE[role].spec,
    x: START_X[i], y: ROOM.homeY, facing: 'down', moving: false,
    stride: 0, odo: 0, switchAt: -9, narrowT: 0,           // stride: px walked since the last stop (drives the step bob); odo: px walked in total
    sprite: front.c, spriteW: front.w, spriteH: front.h, back: makeBack(front, role),
    home: { x: START_X[i], y: ROOM.homeY },
  };
});
let simTime = 0, switches = 0;
const keysDown = new Map();     // key -> direction, so w and ArrowUp can be held together and released one at a time
const padHeld = new Map();      // pointerId -> pad direction (or null in a gap): one finger slides, two fingers mix
const activeDirs = () => [...keysDown.values(), ...[...padHeld.values()].filter(Boolean)];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- DOM: party buttons, legend, chips ----------
function buildUi() {
  $('party').innerHTML = ROLES.map(role => {
    const m = ROLE_META[role], n = NOTE_BY_ROLE[role];
    return `<button type="button" data-hero="${role}" style="--c:${m.css}" aria-pressed="${role === state.active}">` +
      `<span>${m.key} · ${m.name}</span><small>${role} · ${n.label}</small></button>`;
  }).join('');
  $('legend').innerHTML = NOTES.map(n =>
    `<li style="--c:${ROLE_META[n.role].css}"><i></i><b>${n.label}</b><span>${n.role} · ${n.hero}</span></li>`
  ).join('');
  $('stones').innerHTML = STONES.map(s =>
    `<span class="chip" data-stone="${s.role}" data-on="false" style="--c:${ROLE_META[s.role].css}"><b>${s.note}</b>${s.role}</span>`
  ).join('');
  $('party').addEventListener('click', ev => {
    const b = ev.target.closest('button[data-hero]');
    if (b) selectHero(b.dataset.hero);
  });
  // Touch pad: eight buttons. Press and hold to walk; slide the thumb across the pad to change direction;
  // a second finger on another button mixes (up + right = up-right). Pointer events cover touch, pen and mouse.
  const pad = $('pad');
  const paintPad = () => {
    const on = new Set(padHeld.values());
    pad.querySelectorAll('button[data-dir]').forEach(b => b.setAttribute('aria-pressed', String(on.has(b.dataset.dir))));
  };
  const dirAt = (x, y) => document.elementFromPoint(x, y)?.closest('#pad button[data-dir]')?.dataset.dir || null;
  pad.addEventListener('pointerdown', ev => {
    const b = ev.target.closest('button[data-dir]');
    if (!b) return;
    ev.preventDefault();
    try { b.releasePointerCapture(ev.pointerId); } catch (e) { /* touch captures implicitly; this lets the thumb slide to a neighbour */ }
    padHeld.set(ev.pointerId, b.dataset.dir); paintPad(); wakeAudio();
  });
  addEventListener('pointermove', ev => {
    if (!padHeld.has(ev.pointerId)) return;
    const d = dirAt(ev.clientX, ev.clientY);
    if (d !== padHeld.get(ev.pointerId)) { padHeld.set(ev.pointerId, d); paintPad(); }
  });
  const lift = ev => { if (padHeld.delete(ev.pointerId)) { paintPad(); wakeAudio(); } };   // wakeAudio again: iOS counts the lift as the gesture
  addEventListener('pointerup', lift);
  addEventListener('pointercancel', lift);
  pad.addEventListener('contextmenu', ev => ev.preventDefault());
  // Tap a hero on the canvas to take control of it (same as 1 / 2 / 3).
  room.addEventListener('pointerdown', ev => {
    const r = room.getBoundingClientRect(), x = (ev.clientX - r.left) * W / r.width, y = (ev.clientY - r.top) * H / r.height;
    const hit = ROLES.map(k => heroes[k]).filter(h => Math.abs(x - h.x) <= 18 && y <= h.y + 6 && y >= h.y - h.spriteH).sort((a, b) => b.y - a.y)[0];
    if (hit) selectHero(hit.role);
  });
  $('replay').addEventListener('click', () => { wakeAudio(); playChord(); });
  $('reset').addEventListener('click', resetRoom);
}

function selectHero(role) {
  if (!heroes[role] || state.active === role) return;
  state.active = role; switches += 1;
  heroes[role].switchAt = performance.now() / 1000;      // the ring pulse in drawHero starts here
  $('party').querySelectorAll('button[data-hero]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.hero === role)));
  refreshUi();
}

// ---------- keyboard ----------
const KEYDIR = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
const keyName = ev => ev.key.toLowerCase();
addEventListener('keydown', ev => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const dir = KEYDIR[keyName(ev)];
  if (dir) { ev.preventDefault(); keysDown.set(keyName(ev), dir); wakeAudio(); return; }
  if (ev.key === '1') { ev.preventDefault(); selectHero('root'); return; }
  if (ev.key === '2') { ev.preventDefault(); selectHero('third'); return; }
  if (ev.key === '3') { ev.preventDefault(); selectHero('fifth'); return; }
  if (ev.key === 'Tab') {
    ev.preventDefault();
    const i = ROLES.indexOf(state.active);
    selectHero(ROLES[(i + (ev.shiftKey ? -1 : 1) + ROLES.length) % ROLES.length]);
  }
});
addEventListener('keyup', ev => { keysDown.delete(keyName(ev)); });
// Lose focus (alt-tab, a dialog, a tab switch) with a key down and no keyup arrives: drop everything held.
const releaseAll = () => { keysDown.clear(); padHeld.clear(); $('pad')?.querySelectorAll('button[data-dir]').forEach(b => b.setAttribute('aria-pressed', 'false')); };
addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

// ---------- Web Audio: C major (C4 E4 G4) ----------
let ac = null;
function wakeAudio() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) { state.audio = 'unavailable'; return null; }
  ac ||= new AC();
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  state.audio = ac.state;
  return ac;
}
function playChord() {
  const ctx = wakeAudio();
  state.chordPlays += 1;
  state.lastChord = NOTES.map(n => n.label);
  if (!ctx) return false;
  const t0 = ctx.currentTime + 0.02;
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
  NOTES.forEach((n, i) => {
    const o = ctx.createOscillator();
    o.type = i === 0 ? 'triangle' : 'sine';
    o.frequency.value = n.freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.8);
    o.connect(g).connect(master);
    o.start(t0);
    o.stop(t0 + 1.9);
  });
  state.audio = ctx.state;
  return true;
}

// ---------- stone matching (collision itself is WALK.step: feet box vs walls and pillars) ----------
const onStone = role => WALK.onStone(heroes[role], STONES.find(st => st.role === role), ROOM);
const standingStone = role => STONES.find(s => WALK.onStone(heroes[role], s, ROOM)) || null;

// ---------- update: a fixed 1/120 s step, so the walk is the same at any frame rate ----------
function simulate(dt, dirs = activeDirs()) {
  const h = heroes[state.active], w = WALK.wish(dirs);
  simTime += dt;
  if (w.facing) {
    // Facing follows the input, even when a wall stops the hero. Two keys are never lifted in the same millisecond:
    // when a diagonal narrows to one of its own halves, hold the diagonal facing for FACE_GRACE so a release reads as a diagonal.
    if (h.facing.includes('-') && h.facing !== w.facing && h.facing.split('-').includes(w.facing) && h.narrowT < FACE_GRACE) h.narrowT += dt;
    else { h.facing = w.facing; h.narrowT = 0; }
    const d = WALK.step(h, w, dt, ROOM);
    h.moving = d > 1e-3;
    h.odo += d;
    h.stride = h.moving ? h.stride + d : 0;         // walking in place against a wall is not a walk cycle
  } else {
    h.moving = false;
    h.stride = 0;
    // Let go on your own stone: settle onto its centre so the chord reads cleanly.
    const s = STONES.find(st => st.role === h.role);
    if (WALK.onStone(h, s, ROOM)) {
      const k = 1 - Math.exp(-dt * 14);
      h.x += (s.x - h.x) * k;
      h.y += (s.y - h.y) * k;
    }
  }
}
let acc = 0;
function update(dt) {
  acc += Math.min(0.1, dt);
  while (acc >= STEP) { simulate(STEP); acc -= STEP; }
  // Did all three matching heroes reach their stones?
  if (!state.united && ROLES.every(onStone)) unite();
  refreshUi();
}

function unite() {
  state.united = true;
  playChord();
  $('unite').hidden = false;
  $('staff').classList.add('united');
  $('replay').disabled = false;
  document.body.classList.add('united');
  refreshUi();
}

function resetRoom() {
  state.united = false;
  ROLES.forEach(role => {
    const h = heroes[role];
    h.x = h.home.x; h.y = h.home.y; h.facing = 'down'; h.moving = false; h.stride = 0; h.switchAt = -9;
  });
  state.active = 'root';
  $('unite').hidden = true;
  $('staff').classList.remove('united');
  $('replay').disabled = true;
  document.body.classList.remove('united');
  $('party').querySelectorAll('button[data-hero]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.hero === 'root')));
  refreshUi();
}

// ---------- DOM status (only touched when it changes) ----------
let lastStatus = '', lastChips = '';
function instruction() {
  if (state.united) return 'The party unites! C major — C4 (root) · E4 (third) · G4 (fifth).';
  for (const role of ROLES) {
    const s = standingStone(role);
    if (s && s.role !== role) {
      const mine = NOTE_BY_ROLE[role];
      return `${heroes[role].name} (${role}) is on ${s.note}. The ${role} of C major is ${mine.label}, not ${s.note}.`;
    }
  }
  const missing = ROLES.filter(r => !onStone(r));
  const placed = ROLES.filter(onStone).map(r => `${NOTE_BY_ROLE[r].note} ✓`).join(' · ');
  if (!missing.length) return 'The party unites!';
  const todo = missing.map(r => `${heroes[r].name} (${r}) to ${NOTE_BY_ROLE[r].note}`).join(', ');
  const tail = `Walk ${todo}. Switch heroes with 1 / 2 / 3 or Tab.`;
  return placed ? `${placed} · ${tail}` : `Walk Bram (root) to C, Tia (third) to E, Quinn (fifth) to G. Switch heroes with 1 / 2 / 3 or Tab.`;
}
function refreshUi() {
  const msg = instruction();
  if (msg !== lastStatus) { lastStatus = msg; $('introStatus').textContent = msg; }
  const chips = ROLES.map(r => `${r}:${state.united || onStone(r) ? 1 : 0}`).join('|');
  if (chips !== lastChips) {
    lastChips = chips;
    for (const r of ROLES) $('stones').querySelector(`[data-stone="${r}"]`)?.setAttribute('data-on', String(state.united || onStone(r)));
  }
}

// ---------- drawing ----------
const room = $('room'), ctx = room.getContext('2d');
ctx.imageSmoothingEnabled = false;

function drawStone(s, now) {
  const lit = state.united || onStone(s.role);
  const pulse = lit && !reducedMotion ? (Math.sin(now * 4) * 0.5 + 0.5) : 0;
  const cx = s.x, cy = s.y;
  ctx.save();
  // Pedestal disc
  ctx.fillStyle = P.ink[0];
  ctx.beginPath(); ctx.ellipse(cx, cy + 2, 25, 19, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = lit ? P.stone[2] : P.stone[1];
  ctx.beginPath(); ctx.ellipse(cx, cy, 23, 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = lit ? P.stone[3] : P.stone[2];
  ctx.beginPath(); ctx.ellipse(cx, cy - 2, 18, 12, 0, 0, Math.PI * 2); ctx.fill();
  // Ring in the role's colour
  ctx.strokeStyle = lit ? s.spec : ROLE_META[s.role].ramp[2];
  ctx.lineWidth = lit ? 4 : 3;
  if (lit) ctx.globalAlpha = 0.75 + pulse * 0.25;
  ctx.beginPath(); ctx.ellipse(cx, cy, 21 + (lit ? pulse * 2 : 0), 15 + (lit ? pulse * 1.5 : 0), 0, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 1;
  // Big note name on the stone face
  ctx.font = '13px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = P.ink[0];
  ctx.fillText(s.note, cx + 1, cy + 3);
  ctx.fillStyle = lit ? P.white : s.spec;
  ctx.fillText(s.note, cx, cy + 2);
  // Caption under the stone: the note and the role, so the letter is still readable when a hero stands on the plate.
  ctx.font = '7px "Press Start 2P", monospace';
  ctx.fillStyle = lit ? P.gold4 : P.st4;
  ctx.fillText(`${s.note} · ${s.role.toUpperCase()}`, cx, s.y + 26);
  ctx.restore();
}

const UNIT = Object.fromEntries(Object.entries(WALK.DIR).map(([k, [x, y]]) => [k, [x / Math.hypot(x, y), y / Math.hypot(x, y)]]));

// Which sprite and which foot: 8 facings = front or back view x flipped or not x the floor arrow. One footstep per STRIDE px.
const pose = h => ({
  back: h.facing.startsWith('up'), flip: h.facing.endsWith('left'),
  footUp: h.moving && !reducedMotion && (Math.floor(h.stride / ROOM.STRIDE) & 1) === 1,
});

function drawHero(h, now) {
  const active = h.role === state.active, ramp = ROLE_META[h.role].ramp;
  const { back: up, flip: left, footUp } = pose(h);
  const spr = up ? h.back : h.sprite, sw = h.spriteW, sh = h.spriteH;
  const fx = Math.round(h.x), fy = Math.round(h.y), dy = footUp ? fy - 1 : fy;
  // shadow (narrower while a foot is up)
  ctx.fillStyle = 'rgba(5,4,15,.5)';
  ctx.beginPath(); ctx.ellipse(fx, fy + 1, footUp ? 10 : 12, 5, 0, 0, Math.PI * 2); ctx.fill();
  // selection ring under the active hero, and a ring that opens out when control moves to it
  if (active) {
    ctx.strokeStyle = ramp[3]; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(fx, fy + 1, 15, 7, 0, 0, Math.PI * 2); ctx.stroke();
    const t = now - h.switchAt;
    if (t >= 0 && t < 0.5) {
      const grow = reducedMotion ? 10 : 4 + t * 44;
      ctx.save(); ctx.globalAlpha = 1 - t / 0.5; ctx.strokeStyle = P.white; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(fx, fy + 1, 15 + grow, 7 + grow * 0.45, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (left) { ctx.translate(fx, 0); ctx.scale(-1, 1); ctx.drawImage(spr, -Math.round(sw / 2), dy - sh); }
  else ctx.drawImage(spr, fx - Math.round(sw / 2), dy - sh);
  ctx.restore();
  // facing arrow on the floor, pointing the way the hero is looking (8 directions)
  const [ux, uy] = UNIT[h.facing], ax = fx + ux * 21, ay = fy + 3 + uy * 11;
  ctx.save(); ctx.globalAlpha = active ? 1 : 0.6; ctx.fillStyle = ramp[4]; ctx.strokeStyle = P.ink[0]; ctx.lineWidth = 2; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(ax + ux * 5, ay + uy * 5); ctx.lineTo(ax - uy * 4, ay + ux * 4); ctx.lineTo(ax + uy * 4, ay - ux * 4); ctx.closePath(); ctx.stroke(); ctx.fill();
  ctx.restore();
  // name tag over the active hero: readable from the back of the room
  if (active) {
    const nb = reducedMotion ? 0 : Math.round(Math.sin(now * 5));
    const ty = Math.max(3, fy - sh - 15), label = h.name.toUpperCase(), tw = label.length * 8 + 8;
    ctx.fillStyle = P.ink[0]; ctx.fillRect(fx - tw / 2 - 1, ty - 1, tw + 2, 12);
    ctx.fillStyle = ramp[3]; ctx.fillRect(fx - tw / 2, ty, tw, 10);
    ctx.fillStyle = P.ink[0]; ctx.font = '8px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, fx, ty + 5);
    ctx.fillStyle = ramp[3];
    ctx.beginPath(); ctx.moveTo(fx - 4, ty + 11); ctx.lineTo(fx + 4, ty + 11); ctx.lineTo(fx, ty + 16 + nb); ctx.closePath(); ctx.fill();
  }
}

function draw(now) {
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(bg, 0, 0);
  // torches either side of the altar
  for (const tx of [160, 240]) {
    const f = reducedMotion ? 0 : (Math.sin(now * 9 + tx) > 0 ? 1 : 0);
    ctx.fillStyle = P.wood[2]; ctx.fillRect(tx - 2, 32, 4, 12);
    ctx.fillStyle = P.orange[3]; ctx.fillRect(tx - 3, 26 - f, 6, 7 + f);
    ctx.fillStyle = P.gold[4]; ctx.fillRect(tx - 1, 28 - f, 2, 4);
  }
  // altar door: dark until the party unites, then a lit arch
  const ax = 178, ay = 18, aw = 44, ah = 30;
  ctx.fillStyle = P.ink[0]; ctx.fillRect(ax, ay, aw, ah);
  ctx.fillStyle = state.united ? P.gold[3] : P.stone[1];
  ctx.fillRect(ax + 3, ay + 3, aw - 6, ah - 3);
  ctx.fillStyle = state.united ? P.gold[4] : P.stone[0];
  ctx.fillRect(ax + 9, ay + 8, aw - 18, ah - 8);
  if (state.united) {
    ctx.fillStyle = P.white;
    const spark = Math.floor(now * 6) % 3;
    ctx.fillRect(ax + 14 + spark * 5, ay + 12 + spark * 2, 2, 2);
  }
  // stones, then heroes back-to-front
  for (const s of STONES) drawStone(s, now);
  const order = ROLES.map(r => heroes[r]).sort((a, b) => a.y - b.y);
  for (const h of order) drawHero(h, now);
}

// ---------- the staff (vendored abcjs) ----------
const ABC = ['X:1', 'M:4/4', 'L:1/4', 'K:C', '"C" [CEG]4 |]'].join('\n');
let staffTimer = 0;
function renderStaff() {
  const el = $('staff');
  if (!globalThis.ABCJS || !el) return;
  const width = Math.max(220, el.clientWidth || 320), scale = 1.35;
  el.innerHTML = '';
  // abcjs applies `scale` as a CSS transform, so staffwidth is given in unscaled units (same as score/web/staff.js).
  ABCJS.renderAbc(el, ABC, {
    scale, staffwidth: Math.max(140, Math.floor(width / scale) - 40),
    paddingtop: 2, paddingbottom: 2, add_classes: true,
  });
  el.dataset.ready = 'true';
  const svg = el.querySelector('svg');
  if (!svg) return;
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Treble staff: C major chord, C4, E4 and G4 under the chord symbol C');
  // The CSS transform does not affect layout, so reserve the scaled height in the panel.
  el.style.minHeight = `${Math.ceil((parseFloat(svg.getAttribute('height')) || 120) * scale + 14)}px`;
  // Colour each notehead in its role colour and label it on the right: G4 fifth, E4 third, C4 root.
  const info = {
    C: { label: 'C4 root',  ink: '#b0202a' },
    E: { label: 'E4 third', ink: '#2457b8' },
    G: { label: 'G4 fifth', ink: '#c89a18' },
  };
  const NS = 'http://www.w3.org/2000/svg';
  const notes = [];
  for (const path of svg.querySelectorAll('.abcjs-note path[data-name]')) {
    const name = path.getAttribute('data-name');
    if (!info[name]) continue;
    path.setAttribute('fill', info[name].ink);
    path.setAttribute('stroke', info[name].ink);
    let box; try { box = path.getBBox(); } catch (e) { box = null; }
    if (box) notes.push({ name, box });
  }
  notes.sort((a, b) => a.box.y - b.box.y);
  const labelX = Math.round(Math.max(...notes.map(n => n.box.x + n.box.width), 80) + 26);
  const rows = [48, 74, 100];
  notes.forEach((n, i) => {
    const cy = n.box.y + n.box.height / 2, lx = n.box.x + n.box.width + 2;
    const ly = rows[i] ?? (48 + i * 26);
    const color = info[n.name].ink;
    const line = document.createElementNS(NS, 'path');
    line.setAttribute('d', `M ${lx} ${cy} L ${lx + 9} ${cy} L ${lx + 16} ${ly} L ${labelX - 4} ${ly}`);
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', color);
    line.setAttribute('stroke-width', '0.8');
    line.setAttribute('opacity', '0.75');
    svg.appendChild(line);
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', labelX);
    t.setAttribute('y', Math.round(ly + 3));
    t.setAttribute('font-family', '"Press Start 2P", monospace');
    t.setAttribute('font-size', '8.5');
    t.setAttribute('fill', color);
    t.setAttribute('paint-order', 'stroke');
    t.setAttribute('stroke', '#ffffff');
    t.setAttribute('stroke-width', '2.5');
    t.setAttribute('stroke-linejoin', 'round');
    t.textContent = info[n.name].label;
    svg.appendChild(t);
  });
}

// ---------- boot and animation ----------
paintRoom();
buildUi();
refreshUi();
renderStaff();
addEventListener('resize', () => { clearTimeout(staffTimer); staffTimer = setTimeout(renderStaff, 150); });

let last = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  update(dt);
  draw(t / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
refreshUi();

// A small read-only surface for browser checks and future lessons.
CC.intro = {
  get state() {
    return {
      active: state.active, united: state.united, chordPlays: state.chordPlays, switches, time: simTime,
      padHeld: activeDirs(),
      lastChord: state.lastChord.slice(), audio: state.audio,
      notation: !!document.querySelector('#staff svg'),
      chordSymbol: CHORD.sym,
      heroes: Object.fromEntries(ROLES.map(r => [r, {
        x: Math.round(heroes[r].x), y: Math.round(heroes[r].y),
        facing: heroes[r].facing, moving: heroes[r].moving, odo: Math.round(heroes[r].odo * 100) / 100,
        fx: Math.round(heroes[r].x * 100) / 100, fy: Math.round(heroes[r].y * 100) / 100, onStone: onStone(r),
      }])),
    };
  },
  selectHero, playChord, reset: resetRoom,
  pose: role => pose(heroes[role]),
  // Deterministic walking for checks: runs the same simulate() the animation loop runs, with the given directions.
  advance(seconds, dirs = []) { for (let t = 0; t < seconds - 1e-9; t += STEP) simulate(Math.min(STEP, seconds - t), dirs); if (!state.united && ROLES.every(onStone)) unite(); refreshUi(); },
  notes: NOTES.map(n => ({ role: n.role, label: n.label, freq: Math.round(n.freq * 100) / 100, hero: n.hero })),
};
})();
