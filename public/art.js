// 16-bit-era pixel art, drawn in code: no image files, no antialiasing, one fixed palette.
// Every pixel is written straight into a Uint32 buffer, shaded from a 5-tone ramp (dark → light) with ordered
// dither, so the picture stays crisp when the canvas is scaled up by whole numbers (CSS image-rendering: pixelated).
// Palette: 12 ramps x 5 tones + white + black = 62 colours.
(() => {
const PAL = {
  ink:    ['#05040f', '#0d0b24', '#1a1740', '#2a2760', '#403c86'],
  stone:  ['#1f1d2b', '#3a3750', '#5a5673', '#8a86a0', '#c2bfd4'],
  wood:   ['#2a1308', '#4f2a12', '#7a4420', '#a8662f', '#d9954f'],
  moss:   ['#0c2a1a', '#14513a', '#1f7a4a', '#3fb25c', '#9be37a'],
  teal:   ['#062a33', '#0c4f5c', '#16808a', '#2cb8b4', '#8ae8d6'],
  blue:   ['#0a1840', '#14307a', '#2457b8', '#4a8ae8', '#a6d4ff'],
  violet: ['#1d0c3a', '#3d1a72', '#6a2fb0', '#9a5ae0', '#d0a8ff'],
  rose:   ['#3a0a30', '#701552', '#b02a74', '#e85a9a', '#ffb0cc'],
  red:    ['#3a0810', '#701018', '#b0202a', '#e85040', '#ff9a80'],
  orange: ['#40180a', '#7a3010', '#c05818', '#f08a28', '#ffc068'],
  gold:   ['#4a3408', '#876010', '#c89a18', '#f0cc38', '#fff2a0'],
  skin:   ['#4a2418', '#8a4a30', '#c07a50', '#e8a878', '#ffd8b0'],
  white: '#ffffff', black: '#000000' };
const ALL = [...new Set(Object.values(PAL).flat())];
const ROLE = { root: PAL.red[3], third: PAL.blue[3], fifth: PAL.gold[3], all: PAL.stone[4] };

// ---------- engine ----------
const cache = {};
const col = c => typeof c === 'number' ? c : cache[c] ??= (() => { const n = parseInt(c.slice(1), 16); return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; })();   // ABGR for little-endian ImageData
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - .47);       // 4x4 ordered-dither threshold
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

class Buf {
  constructor(w, h) { this.w = w; this.h = h; this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h; this.x = this.c.getContext('2d'); this.img = this.x.createImageData(w, h); this.u = new Uint32Array(this.img.data.buffer); }
  flush() { this.x.putImageData(this.img, 0, 0); return this; }
  px(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.u[y * this.w + x] = col(c); }
  get(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.u[y * this.w + x] : 0; }
  rect(x, y, w, h, c) { const k = col(c); for (let j = Math.max(0, y | 0); j < Math.min(this.h, (y + h) | 0); j++) for (let i = Math.max(0, x | 0); i < Math.min(this.w, (x + w) | 0); i++) this.u[j * this.w + i] = k; }
  line(x0, y0, x1, y1, c, t = 1) { x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0; const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (;;) { this.rect(x0 - (t >> 1), y0 - (t >> 1), t, t, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } }
  disc(cx, cy, r, c) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * .8) this.px(cx + x, cy + y, c); }
  // A lit ellipse: light from the top left, shaded across the ramp with ordered dither. o.b shifts the tone, o.d is dither strength.
  ell(cx, cy, rx, ry, ramp, o = {}) {
    const b = o.b || 0, d = o.d ?? .9, lx = o.lx ?? -.55, ly = o.ly ?? -.65, lz = .5;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + .5 - cx) / rx, ny = (y + .5 - cy) / ry, q = nx * nx + ny * ny; if (q > 1) continue;
      const lum = nx * lx + ny * ly + Math.sqrt(1 - q) * lz;                              // about -0.9 .. 0.9
      const v = clamp((lum * .5 + .5) * 4.6 + b + B4[(y & 3) * 4 + (x & 3)] * d, 0, 4.99);
      if (o.skip && o.skip(x, y)) continue; this.px(x, y, ramp[Math.floor(v)]);
    }
  }
  // A lit box: light edge on the left and top, dark on the right and bottom; tex: 'brick' | 'plank' | 'book'
  box(x, y, w, h, ramp, o = {}) {
    this.rect(x, y, w, h, ramp[o.t ?? 2]); this.rect(x, y, w, 1, ramp[3]); this.rect(x, y, 1, h, ramp[3]);
    this.rect(x + w - 1, y, 1, h, ramp[1]); this.rect(x, y + h - 1, w, 1, ramp[1]);
    if (o.tex === 'brick') for (let j = 5; j < h - 1; j += 6) { this.rect(x + 1, y + j, w - 2, 1, ramp[1]); for (let i = (j / 6 & 1) * 5 + 3; i < w - 1; i += 10) this.rect(x + i, y + j - 5, 1, 5, ramp[1]); }
    if (o.tex === 'plank') for (let i = 6; i < w - 1; i += 7) this.rect(x + i, y + 1, 1, h - 2, ramp[1]);
    if (o.tex === 'hplank') for (let j = 4; j < h - 1; j += 5) this.rect(x + 1, y + j, w - 2, 1, ramp[1]);
    if (o.tex === 'rivet') for (let i = 3; i < w - 2; i += 8) { this.px(x + i, y + 2, ramp[4]); this.px(x + i, y + h - 3, ramp[0]); }
  }
  // A filled polygon, lit from the left: tone falls from ramp[hi] on the left edge to ramp[lo] on the right.
  poly(pts, ramp, o = {}) {
    const ys = pts.map(p => p[1]), xs = pts.map(p => p[0]), y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys)), x0 = Math.min(...xs), x1 = Math.max(...xs), hi = o.hi ?? 3.6, lo = o.lo ?? 1.4;
    for (let y = y0; y <= y1; y++) {
      const hits = []; for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; if ((ay <= y + .5 && by > y + .5) || (by <= y + .5 && ay > y + .5)) hits.push(ax + (y + .5 - ay) / (by - ay) * (bx - ax)); }
      hits.sort((a, b) => a - b);
      for (let k = 0; k + 1 < hits.length; k += 2) for (let x = Math.round(hits[k]); x < Math.round(hits[k + 1]); x++) {
        const t = x1 > x0 ? (x - x0) / (x1 - x0) : 0, v = clamp(hi + (lo - hi) * t + B4[(y & 3) * 4 + (x & 3)] * (o.d ?? .8), 0, 4.99); this.px(x, y, ramp[Math.floor(v)]);
      }
    }
  }
  // A vertical sky: ramp tones from `a` down to `b`, blended with dither so there are no hard bands
  grad(x, y, w, h, ramp, a, b) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, ramp[Math.floor(clamp(a + (b - a) * j / (h - 1) + B4[((y + j) & 3) * 4 + ((x + i) & 3)] * .95, 0, 4.99))]); }
  stipple(x, y, w, h, c, dens, over) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (B4[((y + j) & 3) * 4 + ((x + i) & 3)] + .47 < dens && (!over || this.get(x + i, y + j) >>> 24)) this.px(x + i, y + j, c); }
  check(x, y, w, h, c1, c2, s) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, ((i / s | 0) + (j / s | 0)) & 1 ? c2 : c1); }
  outline(c) { const k = col(c), src = this.u.slice(); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { if (src[y * this.w + x] >>> 24) continue;
    if ((x > 0 && src[y * this.w + x - 1] >>> 24) || (x < this.w - 1 && src[y * this.w + x + 1] >>> 24) || (y > 0 && src[(y - 1) * this.w + x] >>> 24) || (y < this.h - 1 && src[(y + 1) * this.w + x] >>> 24)) this.u[y * this.w + x] = k; } return this; }
  symm() { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w >> 1; x++) { const v = this.u[y * this.w + x]; if (v >>> 24) this.u[y * this.w + this.w - 1 - x] = v; } return this; }
  mirror() { const m = new Buf(this.w, this.h); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) m.u[y * this.w + x] = this.u[y * this.w + this.w - 1 - x]; return m.flush(); }
}
const done = (b, ol = PAL.ink[0]) => b.outline(ol).flush();
const sprite = (w, h, fn) => { const b = new Buf(w, h); fn(b); return done(b); };

// ---------- the party: a dwarf fighter, an elf wizard, a halfling cleric ----------
function bram() {            // root: red armour, horned helm, lute
  return sprite(34, 40, b => {
    b.box(10, 32, 6, 6, PAL.wood); b.box(18, 32, 6, 6, PAL.wood); b.rect(9, 36, 8, 2, PAL.ink[1]); b.rect(17, 36, 8, 2, PAL.ink[1]);
    b.box(8, 22, 18, 11, PAL.red); b.ell(8, 24, 4, 4, PAL.red); b.ell(26, 24, 4, 4, PAL.red); b.rect(8, 29, 18, 2, PAL.gold[2]); b.rect(15, 29, 4, 2, PAL.gold[4]);
    b.poly([[6, 12], [1, 4], [4, 3], [10, 9]], PAL.stone, { hi: 4, lo: 2 }); b.poly([[28, 12], [33, 4], [30, 3], [24, 9]], PAL.stone, { hi: 3.2, lo: 1.4 });
    b.ell(17, 10, 8, 6, PAL.stone); b.ell(17, 14, 6.5, 6, PAL.skin); b.rect(9, 9, 16, 2, PAL.stone[1]);
    b.ell(17, 20, 7, 6, PAL.orange, { b: .3 }); b.ell(17, 14, 1.8, 1.8, PAL.skin, { b: .6 });
    b.rect(12, 13, 3, 2, PAL.white); b.rect(19, 13, 3, 2, PAL.white); b.px(13, 14, PAL.ink[0]); b.px(20, 14, PAL.ink[0]); b.rect(12, 12, 3, 1, PAL.orange[1]); b.rect(19, 12, 3, 1, PAL.orange[1]);
    b.ell(27, 29, 5, 6, PAL.wood); b.ell(27, 29, 1.6, 1.6, PAL.ink); b.line(29, 24, 33, 15, PAL.wood[1], 2); b.px(33, 14, PAL.gold[4]); b.line(25, 27, 29, 30, PAL.stone[4]);
  });
}
function tia() {             // third: blue robe, star hat, staff
  return sprite(34, 46, b => {
    b.poly([[10, 24], [24, 24], [30, 44], [4, 44]], PAL.blue, { hi: 3.8, lo: 1.2 }); b.rect(10, 31, 14, 2, PAL.gold[2]); b.rect(15, 31, 4, 2, PAL.gold[4]);
    b.ell(9, 28, 3.5, 4, PAL.blue); b.ell(25, 28, 3.5, 4, PAL.blue); b.ell(7, 31, 2, 2, PAL.skin);
    b.ell(17, 21, 8, 7, PAL.violet, { b: .2 }); b.poly([[10, 17], [3, 14], [10, 20]], PAL.skin, { hi: 3, lo: 2 }); b.poly([[24, 17], [31, 14], [24, 20]], PAL.skin, { hi: 3, lo: 2 });
    b.ell(17, 16, 6, 6, PAL.skin); b.rect(13, 15, 2, 3, PAL.ink[0]); b.rect(20, 15, 2, 3, PAL.ink[0]); b.px(13, 15, PAL.white); b.px(20, 15, PAL.white); b.rect(16, 20, 3, 1, PAL.red[3]);
    b.ell(17, 11, 9, 2.5, PAL.blue, { b: -.3 }); b.poly([[17, 0], [9, 11], [25, 11]], PAL.blue, { hi: 4, lo: 1.3 }); b.rect(10, 9, 14, 2, PAL.gold[2]); b.px(17, 5, PAL.gold[4]); b.px(16, 5, PAL.gold[3]); b.px(18, 5, PAL.gold[3]); b.px(17, 4, PAL.gold[3]); b.px(17, 6, PAL.gold[3]);
    b.line(31, 11, 31, 44, PAL.wood[2], 2); b.ell(31, 8, 3.5, 3.5, PAL.gold, { b: .6 }); b.px(30, 7, PAL.white);
  });
}
function quinn() {           // fifth: gold tunic, curly hair, brass horn
  return sprite(34, 38, b => {
    b.ell(13, 35, 4, 2.5, PAL.skin, { b: -.6 }); b.ell(22, 35, 4, 2.5, PAL.skin, { b: -.6 }); b.box(11, 30, 5, 5, PAL.skin, { t: 1 }); b.box(19, 30, 5, 5, PAL.skin, { t: 1 });
    b.box(9, 22, 17, 10, PAL.gold, { t: 1 }); b.rect(9, 22, 17, 2, PAL.white); b.rect(9, 29, 17, 2, PAL.wood[2]); b.ell(9, 26, 3, 4, PAL.gold, { b: -.4 }); b.ell(26, 26, 3, 4, PAL.gold, { b: -.4 });
    b.ell(17, 14, 8, 7, PAL.wood); for (const [x, y] of [[10, 11], [14, 8], [20, 8], [24, 11], [9, 15], [25, 15]]) b.ell(x, y, 3, 3, PAL.wood, { b: .2 });
    b.ell(17, 16, 6.5, 6, PAL.skin); b.ell(10, 17, 1.8, 2.4, PAL.skin); b.ell(24, 17, 1.8, 2.4, PAL.skin);
    b.rect(13, 15, 3, 3, PAL.white); b.rect(19, 15, 3, 3, PAL.white); b.px(14, 16, PAL.ink[0]); b.px(20, 16, PAL.ink[0]); b.rect(15, 20, 5, 1, PAL.red[2]); b.px(14, 19, PAL.red[2]); b.px(20, 19, PAL.red[2]);
    b.poly([[23, 27], [33, 22], [33, 33], [23, 30]], PAL.gold, { hi: 4.2, lo: 1.8 }); b.rect(20, 28, 5, 2, PAL.gold[1]); b.px(33, 24, PAL.white);
  });
}
const HERO = { root: bram, third: tia, fifth: quinn };

// ---------- bosses: a body, a head, and what joins them ----------
const BOSS = {
  hydra: { w: 100, h: 72, neck: 'moss', body: b => { b.ell(58, 52, 38, 20, PAL.moss); b.ell(54, 60, 26, 10, PAL.moss, { b: .9, d: .4 }); b.ell(94, 62, 7, 4, PAL.moss, { b: -.3 }); b.ell(22, 62, 7, 8, PAL.moss, { b: -.4 }); b.ell(78, 68, 8, 5, PAL.moss, { b: -.4 });
      for (let i = 0; i < 8; i++) b.poly([[28 + i * 8, 40 + Math.abs(i - 4)], [32 + i * 8, 31 + Math.abs(i - 4)], [36 + i * 8, 40 + Math.abs(i - 4)]], PAL.teal, { hi: 4, lo: 2 });
      for (let i = 0; i < 9; i++) b.rect(36 + i * 5, 60, 3, 1, PAL.moss[4]); },
    head: b => { b.ell(11, 10, 9, 6.5, PAL.moss); b.ell(18, 12, 6, 4, PAL.moss, { b: .3 }); b.rect(12, 14, 11, 2, PAL.red[2]); for (let i = 0; i < 4; i++) b.px(13 + i * 3, 13, PAL.white); b.disc(10, 7, 2, PAL.gold[3]); b.px(10, 7, PAL.ink[0]); b.poly([[6, 4], [3, -1], [9, 3]], PAL.gold, { hi: 4, lo: 2 }); } },
  wraith: { w: 84, h: 78, body: b => { b.ell(42, 34, 25, 32, PAL.stone, { b: .8, d: .8 });
      for (let x = 12; x < 74; x += 8) b.ell(x + 4, 66 + (x / 8 & 1) * 3, 5, 7, PAL.stone, { b: .4 });
      b.ell(30, 24, 6, 7, PAL.ink); b.ell(54, 24, 6, 7, PAL.ink); b.ell(30, 25, 2.5, 3, PAL.teal, { b: 2.4, d: 0 }); b.ell(54, 25, 2.5, 3, PAL.teal, { b: 2.4, d: 0 }); b.ell(42, 40, 6, 8, PAL.ink); b.ell(10, 46, 7, 4, PAL.stone, { b: .5 }); b.ell(74, 46, 7, 4, PAL.stone, { b: .5 }); b.stipple(0, 50, 84, 28, PAL.ink[0], .22, true); },
    head: b => { b.ell(10, 10, 8, 9, PAL.stone, { b: 1.1 }); b.ell(7, 8, 2.2, 3, PAL.ink); b.ell(14, 8, 2.2, 3, PAL.ink); b.px(7, 9, PAL.teal[4]); b.px(14, 9, PAL.teal[4]); b.rect(7, 15, 7, 2, PAL.ink[1]); for (let i = 0; i < 3; i++) b.px(8 + i * 2, 15, PAL.stone[4]); } },
  blues: { w: 96, h: 80, body: b => { b.box(22, 22, 52, 38, PAL.stone, { tex: 'brick' }); b.box(4, 26, 20, 12, PAL.stone, { tex: 'brick' }); b.box(0, 36, 14, 30, PAL.stone, { tex: 'brick' }); b.box(72, 26, 20, 12, PAL.stone, { tex: 'brick' }); b.box(82, 36, 14, 30, PAL.stone, { tex: 'brick' });
      b.box(26, 60, 18, 18, PAL.stone, { tex: 'brick' }); b.box(52, 60, 18, 18, PAL.stone, { tex: 'brick' }); b.box(32, 4, 32, 20, PAL.stone, { tex: 'brick' });
      b.rect(38, 11, 6, 4, PAL.orange[4]); b.rect(52, 11, 6, 4, PAL.orange[4]); b.rect(39, 12, 4, 2, PAL.orange[2]); b.rect(53, 12, 4, 2, PAL.orange[2]);
      b.ell(48, 40, 15, 15, PAL.gold, { b: .8 }); b.ell(48, 40, 12, 12, [PAL.white, PAL.white, PAL.stone[4], PAL.stone[4], PAL.white], { d: 0 }); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; b.px(48 + Math.round(Math.sin(a) * 10), 40 - Math.round(Math.cos(a) * 10), PAL.ink[1]); } b.line(48, 40, 48, 32, PAL.ink[0], 1); b.line(48, 40, 54, 43, PAL.ink[0], 1); b.px(48, 40, PAL.red[3]); },
    head: b => { b.ell(10, 10, 9, 9, PAL.gold); b.ell(10, 10, 6.5, 6.5, [PAL.white, PAL.white, PAL.stone[4], PAL.stone[4], PAL.white], { d: 0 }); b.line(10, 10, 10, 5, PAL.ink[0]); b.line(10, 10, 14, 12, PAL.ink[0]); b.px(10, 2, PAL.ink[1]); b.px(10, 18, PAL.ink[1]); b.px(1, 10, PAL.ink[1]); b.px(19, 10, PAL.ink[1]); } },
  canon: { w: 96, h: 80, body: b => { const r = rng(7); let y = 78;
      for (let k = 0; k < 8; k++) { let x = 6 + (k & 1) * 4; const wd = 84 - k * 7; while (x < 6 + wd) { const w = 7 + (r() * 6 | 0), c = [PAL.red, PAL.blue, PAL.violet, PAL.moss, PAL.gold, PAL.wood][r() * 6 | 0]; b.box(x, y - 9, w, 9, c); b.rect(x + 2, y - 6, w - 4, 1, PAL.gold[3]); x += w; } y -= 9; }
      b.box(26, 4, 44, 8, PAL.wood); b.rect(30, 6, 36, 1, PAL.gold[3]); b.rect(38, 14, 6, 4, PAL.gold[4]); b.rect(52, 14, 6, 4, PAL.gold[4]); },
    head: b => { b.poly([[1, 5], [10, 8], [10, 19], [1, 16]], PAL.stone, { hi: 4.6, lo: 3.6, d: .2 }); b.poly([[19, 5], [10, 8], [10, 19], [19, 16]], PAL.stone, { hi: 4, lo: 3.2, d: .2 }); b.rect(10, 8, 1, 11, PAL.wood[1]); for (let i = 0; i < 3; i++) { b.rect(3, 8 + i * 3, 5, 1, PAL.ink[2]); b.rect(12, 8 + i * 3, 5, 1, PAL.ink[2]); } b.rect(1, 17, 18, 2, PAL.red[2]); b.px(5, 4, PAL.gold[4]); b.px(14, 4, PAL.gold[4]); } },
  moth: { w: 100, h: 76, body: b => { b.ell(24, 26, 24, 18, PAL.violet); b.ell(30, 54, 16, 12, PAL.violet, { b: -.2 }); b.ell(14, 24, 5, 5, PAL.gold, { b: .4 }); b.disc(14, 24, 2, PAL.ink[0]); b.ell(36, 52, 4, 4, PAL.gold, { b: .4 }); b.disc(36, 52, 1, PAL.ink[0]);
      for (let i = 0; i < 2; i++) b.stipple(4 + i * 10, 14 + i * 4, 18 - i * 6, 8, PAL.violet[4], .35, true); b.symm();
      b.ell(50, 40, 7, 22, PAL.wood, { b: .2 }); for (let i = 0; i < 6; i++) b.rect(44, 24 + i * 6, 12, 1, PAL.wood[1]); b.line(46, 16, 40, 4, PAL.wood[3]); b.line(54, 16, 62, 4, PAL.wood[3]); b.px(40, 3, PAL.gold[4]); b.px(62, 3, PAL.gold[4]); },
    head: b => { b.ell(10, 11, 8, 7, PAL.violet, { b: .4 }); b.ell(6, 10, 3, 3.5, PAL.gold, { b: .6 }); b.ell(14, 10, 3, 3.5, PAL.gold, { b: .6 }); b.px(6, 11, PAL.ink[0]); b.px(14, 11, PAL.ink[0]); b.line(5, 5, 2, 0, PAL.wood[3]); b.line(15, 5, 18, 0, PAL.wood[3]); },
    wings: true },
  naga: { w: 100, h: 76, neck: 'red', body: b => { b.ell(92, 68, 8, 3, PAL.red, { b: -.4 }); b.ell(50, 64, 42, 10, PAL.red); b.ell(50, 52, 33, 10, PAL.red, { b: .2 }); b.ell(50, 41, 24, 9, PAL.red, { b: .4 });
      for (const [cy, rx] of [[64, 42], [52, 33], [41, 24]]) for (let x = 50 - rx + 5; x < 50 + rx - 4; x += 5) { b.rect(x, cy + 3, 3, 1, PAL.gold[3]); b.px(x + 1, cy - 4, PAL.rose[4]); } },
    head: b => { b.poly([[2, 14], [9, 0], [18, 14]], PAL.red, { hi: 4, lo: 1.6 }); b.ell(10, 13, 7, 6, PAL.red, { b: .3 }); b.disc(7, 11, 2, PAL.gold[3]); b.disc(13, 11, 2, PAL.gold[3]); b.px(7, 11, PAL.ink[0]); b.px(13, 11, PAL.ink[0]); b.px(10, 18, PAL.rose[4]); b.px(9, 19, PAL.rose[3]); b.px(11, 19, PAL.rose[3]); b.poly([[4, 6], [10, 2], [16, 6], [10, 9]], PAL.gold, { hi: 4, lo: 2.6, d: .3 }); } },
  giant: { w: 110, h: 80, neck: 'orange', body: b => { const wing = [[50, 40], [6, 6], [16, 22], [8, 36], [20, 42], [16, 52], [44, 48]]; b.poly(wing, PAL.violet, { hi: 3.4, lo: 1.4 }); b.poly(wing.map(([x, y]) => [112 - x, y]), PAL.violet, { hi: 2.6, lo: 1 }); for (const [x, y] of [[6, 6], [8, 36], [16, 52]]) { b.line(50, 40, x, y, PAL.violet[4]); b.line(62, 40, 112 - x, y, PAL.violet[3]); } b.ell(56, 54, 36, 20, PAL.orange); b.ell(54, 62, 24, 10, PAL.gold, { b: -.2, d: .4 }); b.ell(20, 70, 8, 8, PAL.orange, { b: -.3 }); b.ell(86, 70, 8, 8, PAL.orange, { b: -.3 }); b.ell(104, 60, 8, 4, PAL.orange, { b: -.4 }); b.ell(8, 70, 5, 2.5, PAL.gold, { b: .3 });
      for (let i = 0; i < 7; i++) b.poly([[30 + i * 8, 40], [34 + i * 8, 31], [38 + i * 8, 40]], PAL.gold, { hi: 4, lo: 2.4 }); },
    head: b => { b.ell(11, 10, 9, 7, PAL.orange); b.ell(18, 12, 6, 4, PAL.orange, { b: .3 }); b.rect(11, 14, 12, 2, PAL.red[1]); for (let i = 0; i < 4; i++) b.px(13 + i * 3, 13, PAL.white); b.disc(10, 7, 2, PAL.gold[4]); b.px(10, 7, PAL.red[1]); b.poly([[6, 4], [1, -2], [9, 2]], PAL.gold, { hi: 4.4, lo: 2 }); b.poly([[12, 3], [10, -3], [16, 3]], PAL.gold, { hi: 4.4, lo: 2 }); } },
  garota: { w: 110, h: 76, body: b => { b.ell(58, 22, 20, 20, [PAL.stone[3], PAL.stone[4], PAL.white, PAL.white, PAL.white], { d: .5 });
      for (let k = 0; k < 4; k++) { const m = [30, 16, 5, 0][k]; for (let x = m; x < 110 - m; x++) { const y = 40 + k * 9 + Math.round(Math.sin(x * .12 + k * 1.6) * 3.5) + (k < 2 ? Math.round((m - Math.min(x - m, 110 - m - x, m)) * .3) : 0); for (let j = y; j < y + 12 && j < 76; j++) b.px(x, j, [PAL.teal, PAL.blue, PAL.blue, PAL.ink][k][Math.min(4, Math.max(0, 3 - ((j - y) >> 2) + (k === 0 ? 0 : -1) + ((x + j) & 1 && j - y < 2 ? 1 : 0)))]); b.px(x, y, PAL.white); if (!(x & 3)) b.px(x, y + 1, PAL.white); } }
      for (let x = 6; x < 106; x += 11) b.rect(x, 50 + ((x / 11 | 0) & 1) * 9, 4, 1, PAL.white); },
    head: b => { b.rect(9, 0, 3, 3, PAL.ink[3]); b.ell(10, 11, 8, 8, PAL.gold, { b: .8, d: .4 }); b.ell(10, 11, 5, 5, [PAL.white, PAL.white, PAL.white, PAL.white, PAL.white], { d: 0 }); b.rect(3, 4, 14, 1, PAL.ink[2]); b.rect(3, 18, 14, 1, PAL.ink[2]); } },
  mimic: { w: 96, h: 70, body: b => { b.box(10, 34, 76, 34, PAL.wood, { tex: 'plank' }); b.rect(10, 44, 76, 3, PAL.gold[2]); b.rect(10, 58, 76, 3, PAL.gold[2]); b.box(40, 40, 16, 14, PAL.gold); b.px(48, 46, PAL.ink[0]);
      b.poly([[8, 34], [20, 6], [76, 6], [88, 34]], PAL.wood, { hi: 3.4, lo: 1.8 }); b.rect(24, 8, 48, 3, PAL.gold[3]); b.ell(48, 36, 36, 6, PAL.red, { b: -.2 }); for (let i = 0; i < 9; i++) { b.poly([[16 + i * 8, 32], [20 + i * 8, 42], [24 + i * 8, 32]], PAL.stone, { hi: 4.6, lo: 3.6, d: 0 }); } b.ell(48, 42, 10, 5, PAL.rose, { b: .3 }); },
    head: b => { b.ell(10, 11, 8, 6, PAL.rose); b.disc(7, 9, 2, PAL.white); b.disc(13, 9, 2, PAL.white); b.px(7, 9, PAL.ink[0]); b.px(13, 9, PAL.ink[0]); b.rect(6, 15, 9, 2, PAL.red[1]); } } };

const bossArt = id => {
  const k = BOSS[id] || BOSS.mimic, body = sprite(k.w, k.h, k.body), head = sprite(24, 24, b => { const t = new Buf(24, 24); k.head(t); for (let i = 0; i < t.u.length; i++) b.u[i] = t.u[i]; });
  return { body, head, neck: k.neck, wings: !!k.wings, w: k.w, h: k.h };
};
// A round, shaded link in a neck: blitted along a line from the body to a head.
const link = ramp => sprite(10, 10, b => b.ell(5, 5, 4.2, 4.2, ramp));
const note = c => sprite(7, 9, b => { b.rect(4, 0, 2, 7, c); b.ell(2.5, 6.5, 2.5, 2, [c, c, c, c, c], { d: 0 }); b.rect(5, 0, 2, 2, c); });

// A teammate who is not you: the same sprite with every other pixel pushed to ink, so it reads as "not selected" without blending colours.
const dimmed = b => { const d = new Buf(b.w, b.h); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const v = b.u[y * b.w + x]; d.u[y * b.w + x] = (v >>> 24) && ((x + y) & 1) ? col(PAL.ink[1]) : v; } return d.flush(); };

// ---------- small shared props ----------
const flame = (b, cx, base, h, ph) => { const hh = h + (ph & 1) * 1; b.ell(cx, base - hh * .5, 2.4, hh * .6, PAL.orange, { b: 1.2, d: .2 }); b.ell(cx, base - hh * .3, 1.4, hh * .35, PAL.gold, { b: 2, d: 0 }); };

const T = globalThis.CC ||= {};
T.art = { dimmed, PAL, ALL, ROLE, Buf, col, rng, B4, clamp, sprite, done, HERO, BOSS, bossArt, link, note, flame, hero: id => HERO[id]() };
})();
