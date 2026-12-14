// Chord Crew prologue: a top-down room where three heroes walk onto the note stones C, E and G
// to unite the party and make the C major chord. The treble staff is real notation (vendored abcjs).
(() => {
const CC = globalThis.CC, $ = id => document.getElementById(id);
const ART = CC.art, P = ART.PAL, THEORY = CC.theory;

// Logical room size; the canvas is scaled by CSS with image-rendering: pixelated.
const W = 400, H = 260, WALL = 14, SPEED = 110;
const HERO_R = 10, STONE_RX = 17, STONE_RY = 14;
const MIN_X = WALL + 16, MAX_X = W - WALL - 16;
const MIN_Y = WALL + 50, MAX_Y = H - WALL - 10;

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
const STONES = NOTES.map((n, i) => ({ ...n, x: 88 + i * 112, y: 195 }));
const START_X = STONES.map(s => s.x);
const OBSTACLES = [
  { x: 132, y: 138, w: 28, h: 28 },        // pillar, left of Tia's path
  { x: 240, y: 138, w: 28, h: 28 },        // pillar, right of Tia's path
  { x: 178, y: 18,  w: 44, h: 30 },        // altar door at the top (opens on unite)
];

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
  for (let y = 0; y < headBottom; y++) for (let px = 0; px < c.width; px++) {
    const k = y * c.width + px;
    if (skin.has(u[k])) u[k] = paint;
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
    x: START_X[i], y: 100, facing: 'down', moving: false, phase: 0,
    sprite: front.c, spriteW: front.w, spriteH: front.h, back: makeBack(front, role),
    home: { x: START_X[i], y: 100 },
  };
});
const held = new Set();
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
  // Hold-to-walk touch pad (pointer events cover touch, pen and mouse).
  $('pad').querySelectorAll('button[data-dir]').forEach(btn => {
    const dir = btn.dataset.dir;
    const down = ev => { ev.preventDefault(); held.add(dir); btn.setAttribute('aria-pressed', 'true'); wakeAudio(); };
    const up = ev => { if (ev) ev.preventDefault(); held.delete(dir); btn.setAttribute('aria-pressed', 'false'); };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('contextmenu', ev => ev.preventDefault());
  });
  $('replay').addEventListener('click', () => { wakeAudio(); playChord(); });
  $('reset').addEventListener('click', resetRoom);
}

function selectHero(role) {
  if (!heroes[role] || state.active === role) return;
  state.active = role;
  $('party').querySelectorAll('button[data-hero]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.hero === role)));
  refreshUi();
}

// ---------- keyboard ----------
const KEYDIR = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
};
addEventListener('keydown', ev => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (KEYDIR[ev.key]) { ev.preventDefault(); held.add(KEYDIR[ev.key]); wakeAudio(); return; }
  if (ev.key === '1') { ev.preventDefault(); selectHero('root'); return; }
  if (ev.key === '2') { ev.preventDefault(); selectHero('third'); return; }
  if (ev.key === '3') { ev.preventDefault(); selectHero('fifth'); return; }
  if (ev.key === 'Tab') {
    ev.preventDefault();
    const i = ROLES.indexOf(state.active);
    selectHero(ROLES[(i + (ev.shiftKey ? -1 : 1) + ROLES.length) % ROLES.length]);
  }
});
addEventListener('keyup', ev => { if (KEYDIR[ev.key]) held.delete(KEYDIR[ev.key]); });
addEventListener('blur', () => { held.clear(); $('pad')?.querySelectorAll('button[data-dir]').forEach(b => b.setAttribute('aria-pressed', 'false')); });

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

// ---------- collision and stone matching ----------
function blocked(x, y) {
  if (x < MIN_X || x > MAX_X || y < MIN_Y || y > MAX_Y) return true;
  for (const o of OBSTACLES) {
    if (x + HERO_R > o.x && x - HERO_R < o.x + o.w && y - 6 > o.y && y + 4 < o.y + o.h) return true;
  }
  return false;
}
function onStone(role) {
  const h = heroes[role], s = STONES.find(st => st.role === role);
  return Math.abs(h.x - s.x) <= STONE_RX && Math.abs(h.y - s.y) <= STONE_RY;
}
function standingStone(role) {
  const h = heroes[role];
  return STONES.find(s => Math.abs(h.x - s.x) <= STONE_RX && Math.abs(h.y - s.y) <= STONE_RY) || null;
}

// ---------- update ----------
function update(dt) {
  const h = heroes[state.active];
  let dx = 0, dy = 0;
  if (held.has('left')) dx -= 1;
  if (held.has('right')) dx += 1;
  if (held.has('up')) dy -= 1;
  if (held.has('down')) dy += 1;
  if (dx || dy) {
    const len = Math.hypot(dx, dy);
    dx /= len; dy /= len;
    if (Math.abs(dx) > Math.abs(dy)) h.facing = dx > 0 ? 'right' : 'left';
    else h.facing = dy > 0 ? 'down' : 'up';
    const step = SPEED * dt;
    const nx = h.x + dx * step;
    if (!blocked(nx, h.y)) h.x = nx;
    const ny = h.y + dy * step;
    if (!blocked(h.x, ny)) h.y = ny;
    h.moving = true;
    h.phase += dt * 11;
  } else {
    h.moving = false;
    h.phase = 0;
    // Let go on your own stone: settle onto its centre so the chord reads cleanly.
    const s = STONES.find(st => st.role === h.role);
    if (Math.abs(h.x - s.x) <= STONE_RX && Math.abs(h.y - s.y) <= STONE_RY) {
      const k = Math.min(1, dt * 12);
      h.x += (s.x - h.x) * k;
      h.y += (s.y - h.y) * k;
    }
  }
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
    h.x = h.home.x; h.y = h.home.y; h.facing = 'down'; h.moving = false; h.phase = 0;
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
  const cx = s.x, cy = s.y + 6;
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
  // Role caption under the stone
  ctx.font = '7px "Press Start 2P", monospace';
  ctx.fillStyle = lit ? P.gold4 : P.st4;
  ctx.fillText(s.role.toUpperCase(), cx, s.y + 32);
  ctx.restore();
}

function drawHero(h) {
  const spr = h.facing === 'up' ? h.back : h.sprite;
  const sw = h.spriteW, sh = h.spriteH;
  const bob = h.moving && !reducedMotion && (Math.floor(h.phase / Math.PI) & 1) ? -1 : 0;
  const dx = Math.round(h.x), dy = Math.round(h.y + bob);
  // shadow
  ctx.fillStyle = 'rgba(5,4,15,.5)';
  ctx.beginPath(); ctx.ellipse(dx, Math.round(h.y) + 1, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
  // selection ring under the active hero
  if (h.role === state.active) {
    ctx.strokeStyle = ROLE_META[h.role].ramp[3];
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(dx, Math.round(h.y) + 1, 14, 6, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (h.facing === 'left') {
    ctx.translate(dx, 0); ctx.scale(-1, 1);
    ctx.drawImage(spr, -Math.round(sw / 2), dy - sh);
  } else {
    ctx.drawImage(spr, dx - Math.round(sw / 2), dy - sh);
  }
  ctx.restore();
  // A small facing tick on the floor, so up/down reads as clearly as left/right.
  const [fx, fy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[h.facing];
  ctx.fillStyle = ROLE_META[h.role].ramp[3];
  const tx = dx + fx * 18, ty = Math.round(h.y) + 4 + fy * 12;
  ctx.beginPath();
  if (fx) { ctx.moveTo(tx + fx * 5, ty); ctx.lineTo(tx, ty - 4); ctx.lineTo(tx, ty + 4); }
  else { ctx.moveTo(tx, ty + fy * 5); ctx.lineTo(tx - 4, ty); ctx.lineTo(tx + 4, ty); }
  ctx.closePath(); ctx.fill();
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
  for (const h of order) drawHero(h);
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
      active: state.active, united: state.united, chordPlays: state.chordPlays,
      lastChord: state.lastChord.slice(), audio: state.audio,
      notation: !!document.querySelector('#staff svg'),
      chordSymbol: CHORD.sym,
      heroes: Object.fromEntries(ROLES.map(r => [r, {
        x: Math.round(heroes[r].x), y: Math.round(heroes[r].y),
        facing: heroes[r].facing, onStone: onStone(r),
      }])),
    };
  },
  selectHero, playChord, reset: resetRoom,
  notes: NOTES.map(n => ({ role: n.role, label: n.label, freq: Math.round(n.freq * 100) / 100, hero: n.hero })),
};
})();
