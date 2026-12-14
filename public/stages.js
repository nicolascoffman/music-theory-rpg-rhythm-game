// Nine stages, each its own place: a back wall, a midground and a floor, painted in code from the art.js palette.
// The three layers are wider than the screen (LW) so the game can slide them by different amounts: parallax.
// Each painter returns anim(ctx, t, off) for the moving bits (flames, water, stars); off.{back,mid,floor} are the layers' x offsets.
(() => {
const { PAL: P, Buf, rng } = globalThis.CC.art;
const W = 320, H = 144, LW = 384, FY = 100;                // screen size, layer width, where the floor starts

const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
const flameAt = (g, x, y, t, k = 0) => { const f = Math.floor(t * 9 + k) & 3; R(g, x - 1, y - 6 - (f & 1), 3, 6 + (f & 1), P.orange[3]); R(g, x, y - 8 - f % 3, 1, 3, P.orange[4]); R(g, x, y - 4, 1, 3, P.gold[4]); R(g, x - 1, y - 3, 3, 3, P.gold[3]); };
const stars = (b, r, n, y1, c = P.white) => { for (let i = 0; i < n; i++) b.px(r() * LW | 0, r() * y1 | 0, r() < .3 ? c : P.stone[4]); };
const twinkle = (g, seed, n, y1, t, off) => { const r = rng(seed); for (let i = 0; i < n; i++) { const x = r() * LW | 0, y = r() * y1 | 0, ph = r() * 6; if (Math.sin(t * 2.2 + ph) > .35) R(g, x + off, y, 1, 1, P.white); } };

// A floor in perspective: rows get taller and tiles wider toward the viewer.
function floorTiles(b, y0, c1, c2, o = {}) {
  const vy = y0 - (o.depth ?? 46), vx = LW / 2, tile = o.tile ?? 16;
  for (let y = y0; y < H; y++) {
    const s = (y - vy) / (y0 - vy), v = Math.floor(Math.log(s) / Math.log(o.grow ?? 1.2)), tw = tile * s;
    for (let x = 0; x < LW; x++) { const u = Math.floor((x - vx) / tw), edge = Math.log(s) / Math.log(o.grow ?? 1.2) - v < .12 || ((x - vx) / tw - u) * tw < 1;
      b.px(x, y, edge && o.line ? o.line : ((u + v) & 1 ? c1 : c2)); }
  }
  b.stipple(0, y0, LW, 22, P.ink[0], .3); b.stipple(0, y0, LW, 8, P.ink[0], .3);
}
const arch = (b, x, y, w, h, fill, rim) => { b.ell(x + w / 2, y + w / 2, w / 2 + 2, w / 2 + 2, rim); b.rect(x - 2, y + w / 2, w + 4, h - w / 2, rim[2]); b.ell(x + w / 2, y + w / 2, w / 2, w / 2, [fill, fill, fill, fill, fill], { d: 0 }); b.rect(x, y + w / 2, w, h - w / 2, fill); };
const column = (b, x, y, w, h, ramp) => { b.box(x, y, w, h, ramp); b.box(x - 3, y, w + 6, 5, ramp, { t: 3 }); b.box(x - 3, y + h - 5, w + 6, 5, ramp, { t: 2 }); for (let i = 3; i < w - 2; i += 4) b.rect(x + i, y + 6, 1, h - 12, ramp[1]); };
const lamp = (b, x, y, c) => { b.rect(x, 0, 1, y, P.ink[0]); b.poly([[x - 6, y + 7], [x - 3, y], [x + 4, y], [x + 7, y + 7]], c, { hi: 4, lo: 2 }); b.rect(x - 2, y + 7, 5, 2, P.gold[4]); };

const STAGE = {
  hydra(L, r) {                                              // Hydra cavern: wet stone, glowing fungus, torchlit columns
    L.back.grad(0, 0, LW, FY, P.teal, 0, 1.8); L.back.stipple(0, 0, LW, FY, P.ink[1], .5);
    for (let i = 0; i < 26; i++) { const x = i * 15 + (r() * 8 | 0), w = 8 + (r() * 10 | 0), h = 10 + (r() * 36 | 0); L.back.poly([[x, 0], [x + w, 0], [x + w / 2, h]], P.stone, { hi: 2.4, lo: .6 }); }
    for (const x of [90, 190, 290]) { L.back.ell(x, 70, 22, 24, [P.ink[0], P.ink[0], P.ink[0], P.ink[0], P.ink[0]], { d: 0 }); L.back.stipple(x - 20, 58, 40, 24, P.teal[3], .1); }
    for (let i = 0; i < 18; i++) { const x = r() * LW | 0, y = 84 + (r() * 12 | 0); L.back.ell(x, y, 3, 2, P.teal, { b: 1.4 }); L.back.rect(x, y, 1, 6, P.stone[2]); }
    for (const [x, w] of [[30, 20], [330, 22]]) { L.mid.box(x, 12, w, FY - 8, P.stone, { tex: 'brick' }); L.mid.box(x - 4, FY - 8, w + 8, 10, P.stone); L.mid.stipple(x, 40, w, 50, P.moss[2], .18); L.mid.box(x + w / 2 - 2, 38, 4, 6, P.wood); }
    for (let i = 0; i < 9; i++) { const x = 10 + i * 42 + (r() * 14 | 0); L.mid.line(x, 0, x + (r() * 6 | 0) - 3, 14 + (r() * 22 | 0), P.moss[2]); }
    L.floor.grad(0, FY - 2, LW, H - FY + 2, P.stone, .5, 2.2); L.floor.stipple(0, FY, LW, 20, P.teal[1], .25);
    for (let i = 0; i < 40; i++) L.floor.ell(r() * LW, FY + 4 + r() * 38, 4 + r() * 6, 1.5 + r() * 2, P.stone, { b: -.3 });
    L.floor.ell(110, 126, 30, 6, P.blue, { b: -.2 }); L.floor.ell(104, 124, 14, 2, P.blue, { b: 1.6 }); L.floor.ell(300, 118, 22, 4, P.blue, { b: -.2 });
    return (g, t, o) => { flameAt(g, 30 + 10 + o.mid, 36, t); flameAt(g, 330 + 11 + o.mid, 36, t, 2); const f = Math.floor(t * 3) % 5; R(g, 150 + o.back, 30 + f * 12, 1, 2, P.teal[4]); R(g, 241 + o.back, 18 + (f * 12 + 7) % 60, 1, 2, P.teal[4]); };
  },
  wraith(L, r) {                                             // Ballroom: moonlit windows, velvet, a chandelier, marble
    L.back.grad(0, 0, LW, FY, P.violet, 0.4, 1.7); L.back.stipple(0, 0, LW, FY, P.rose[0], .3);
    for (let y = 0; y < FY; y += 12) L.back.rect(0, y, LW, 1, P.violet[0]);
    for (const x of [70, 176, 282]) { arch(L.back, x, 8, 32, 74, P.blue[0], P.gold); L.back.grad(x, 22, 32, 60, P.blue, 0.3, 2.3); stars(L.back, rng(x), 0, 1); for (let i = 0; i < 6; i++) L.back.px(x + 3 + (r() * 26 | 0), 16 + (r() * 40 | 0), P.white);
      L.back.rect(x + 15, 12, 2, 70, P.gold[2]); L.back.rect(x, 44, 32, 2, P.gold[2]); L.back.rect(x - 4, 82, 40, 4, P.gold[3]); L.back.rect(x - 4, 86, 40, 1, P.gold[1]);
      L.mid.stipple(x - 8, 86, 50, 14, P.blue[4], .18); L.mid.stipple(x - 2, 90, 38, 12, P.blue[4], .16); }
    for (const [x, d] of [[16, 1], [40, 1], [334, -1], [356, -1]]) { L.mid.poly([[x, 0], [x + 14 * d, 0], [x + 12 * d, 80], [x + 2 * d, 98], [x, 98]], P.red, { hi: d > 0 ? 3.6 : 2.6, lo: d > 0 ? 1.6 : .8 }); for (let k = 3; k < 12; k += 4) L.mid.line(x + k * d, 0, x + (k - 1) * d, 92, P.red[0]); }
    for (const x of [8, 360]) column(L.mid, x - 6, 0, 12, FY, P.stone);
    L.mid.rect(190, 0, 1, 20, P.gold[1]); L.mid.ell(190, 24, 16, 4, P.gold); L.mid.ell(190, 24, 10, 2, P.gold, { b: -.6 }); for (const dx of [-12, -4, 4, 12]) L.mid.rect(190 + dx - 1, 17, 3, 6, P.white); L.mid.ell(190, 30, 4, 5, P.blue, { b: 1.5 });
    floorTiles(L.floor, FY, P.rose[4], P.violet[2], { tile: 18, line: P.gold[2] });
    return (g, t, o) => { for (const dx of [-12, -4, 4, 12]) flameAt(g, 190 + dx + o.mid, 18, t, dx); const r2 = rng(5); for (let i = 0; i < 14; i++) { const x = r2() * W, y = (r2() * 90 + t * (3 + i % 3) * (i & 1 ? -1 : 1)) % 90; R(g, x + Math.sin(t + i) * 3, (y + 90) % 90 + 6, 1, 1, P.rose[4]); } };
  },
  blues(L, r) {                                              // Clockwork hall: riveted plate, a great clock face, gears, pendulum
    L.back.grad(0, 0, LW, FY, P.wood, 0, 1.4); for (let y = 0; y < FY; y += 17) { L.back.rect(0, y, LW, 1, P.wood[0]); for (let x = (y / 17 & 1) * 12; x < LW; x += 24) L.back.rect(x, y, 1, 17, P.wood[0]); }
    L.back.stipple(0, 0, LW, FY, P.ink[0], .22); L.back.rect(0, 14, LW, 5, P.stone[1]); L.back.rect(0, 15, LW, 1, P.stone[3]);
    const cx = 120, cy = 46; L.back.ell(cx, cy, 38, 38, P.gold); L.back.ell(cx, cy, 33, 33, P.stone, { b: 1.2, d: .3 }); L.back.ell(cx, cy, 30, 30, [P.white, P.white, P.stone[4], P.stone[4], P.white], { d: .2, b: 1 });
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, c = Math.sin(a), s = -Math.cos(a); L.back.line(cx + c * 25, cy + s * 25, cx + c * 29, cy + s * 29, P.ink[0], i % 3 ? 1 : 3); }
    for (const [x, y, rr] of [[250, 36, 20], [330, 70, 14], [30, 30, 12]]) { L.back.disc(x, y, rr, P.wood[1]); L.back.disc(x, y, rr - 4, P.wood[0]); L.back.disc(x, y, 3, P.gold[2]); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; L.back.rect(x + Math.cos(a) * (rr + 2) - 2, y + Math.sin(a) * (rr + 2) - 2, 4, 4, P.wood[1]); } }
    for (const x of [12, 372]) L.mid.box(x - 7, 0, 14, FY, P.orange, { tex: 'rivet' });
    L.mid.box(0, 4, LW, 7, P.orange, { tex: 'rivet' }); L.mid.line(60, 11, 60, 28, P.stone[2]); L.mid.line(300, 11, 300, 36, P.stone[2]); for (const [x, y] of [[60, 28], [300, 36]]) L.mid.ell(x, y, 3, 3, P.stone);
    L.floor.grad(0, FY - 2, LW, H - FY + 2, P.stone, .2, 1.8); for (let y = FY + 6; y < H; y += 9 + ((y - FY) >> 3)) L.floor.rect(0, y, LW, 1, P.ink[1]); for (let x = 0; x < LW; x += 28) L.floor.rect(x, FY - 2, 1, H, P.ink[1]);
    for (let x = 14; x < LW; x += 28) for (let y = FY + 4; y < H; y += 12) L.floor.px(x, y, P.stone[4]); L.floor.box(180, 120, 26, 8, P.stone, { tex: 'hplank' });
    return (g, t, o) => { const a = Math.sin(t * 1.6) * .5, px = 60 + o.mid + Math.sin(a) * 30, py = 28 + Math.cos(a) * 30; for (let i = 0; i <= 10; i++) R(g, 60 + o.mid + (px - 60 - o.mid) * i / 10, 28 + (py - 28) * i / 10, 1, 1, P.stone[3]);
      R(g, px - 3, py, 7, 7, P.gold[2]); R(g, px - 2, py + 1, 3, 3, P.gold[4]);
      const m = t * .5; for (const [len, th, c] of [[18, 3, P.ink[0]], [25, 1, P.red[3]]]) for (let i = 0; i < len; i++) R(g, 120 + o.back + Math.sin(m * (len > 20 ? 8 : 1)) * i, 46 - Math.cos(m * (len > 20 ? 8 : 1)) * i, th > 1 ? 2 : 1, th > 1 ? 2 : 1, c);
      const q = Math.floor(t * 2) % 4; for (const [x, y] of [[250, 36], [330, 70]]) for (let k = 0; k < 4; k++) { const a2 = (k * 2 + (q & 1)) * Math.PI / 4; R(g, x + o.back + Math.cos(a2) * 17 - 1, y + Math.sin(a2) * 17 - 1, 3, 3, P.gold[1]); }
      for (let i = 0; i < 4; i++) { const k = (t * .8 + i * .25) % 1; R(g, 190 + o.floor + i * 2 - 2, 124 - k * 30, 4 - k * 3 | 0 || 1, 3, P.stone[4 - (k * 3 | 0)]); } };
  },
  canon(L, r) {                                              // Canon library: shelves of books, a round window, lamps, a rug
    L.back.grad(0, 0, LW, FY, P.wood, 0, 1.2);
    const cols = [P.red, P.blue, P.violet, P.moss, P.gold, P.rose, P.teal, P.orange];
    for (let row = 0; row < 4; row++) { const y = 6 + row * 24; let x = 0; while (x < LW) { const w = 4 + (r() * 4 | 0), h = 14 + (r() * 6 | 0), c = cols[r() * 8 | 0]; L.back.box(x, y + 20 - h, w, h, c, { t: 1 + (r() * 2 | 0) }); L.back.rect(x + 1, y + 20 - h + 3, w - 2, 1, P.gold[3]); x += w; } L.back.rect(0, y + 20, LW, 4, P.wood[3]); L.back.rect(0, y + 24, LW, 1, P.wood[0]); }
    L.back.disc(190, 40, 26, P.wood[2]); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; for (let rr = 0; rr < 22; rr++) for (let s = -1; s <= 1; s++) L.back.px(190 + Math.cos(a + s * .12) * rr, 40 + Math.sin(a + s * .12) * rr, [P.violet[3], P.gold[3], P.blue[3], P.rose[3]][k & 3]); } L.back.disc(190, 40, 4, P.gold[4]); for (let a = 0; a < 40; a++) { const q = a / 40 * 6.283; L.back.px(190 + Math.cos(q) * 22, 40 + Math.sin(q) * 22, P.gold[2]); L.back.px(190 + Math.cos(q) * 23, 40 + Math.sin(q) * 23, P.wood[0]); }
    L.mid.line(62, 14, 76, FY, P.wood[3], 2); L.mid.line(70, 14, 84, FY, P.wood[3], 2); for (let y = 24; y < FY; y += 10) L.mid.line(63 + (y - 14) * .16, y, 71 + (y - 14) * .16, y, P.wood[4]);
    lamp(L.mid, 130, 16, P.moss); lamp(L.mid, 262, 16, P.moss); L.mid.box(310, 78, 26, 4, P.wood); L.mid.box(318, 82, 10, 18, P.wood); L.mid.poly([[308, 78], [338, 78], [334, 70], [312, 70]], P.bone || P.stone, { hi: 4.4, lo: 3.2 });
    L.floor.grad(0, FY - 2, LW, H - FY + 2, P.wood, 1, 2.6); for (let y = FY + 6; y < H; y += 5 + ((y - FY) >> 3)) L.floor.rect(0, y, LW, 1, P.wood[1]); L.floor.stipple(0, FY, LW, 30, P.ink[0], .22);
    L.floor.poly([[110, 108], [270, 108], [296, 138], [84, 138]], P.gold, { hi: 3, lo: 2.4, d: .2 }); L.floor.poly([[116, 111], [264, 111], [288, 135], [92, 135]], P.violet, { hi: 3, lo: 2, d: .3 }); for (let i = 0; i < 9; i++) L.floor.poly([[190 - 70 + i * 17, 123], [190 - 62 + i * 17, 118], [190 - 54 + i * 17, 123], [190 - 62 + i * 17, 128]], P.rose, { hi: 3.4, lo: 2.6, d: 0 });
    return (g, t, o) => { for (const x of [130, 262]) { const f = Math.sin(t * 6 + x) > .3 ? 1 : 0; R(g, x - 5 + o.mid, 26, 11, 4, P.gold[4 - f]); }
      for (let i = 0; i < 6; i++) { const k = (t * .12 + i / 6) % 1, x = 40 + k * 240 + Math.sin(t + i) * 10, y = 90 - k * 70 + Math.sin(t * 2 + i) * 4; R(g, x, y, 4, 3, P.stone[4]); R(g, x, y + (i & 1), 4, 1, P.stone[3]); R(g, x + 1, y + 1, 2, 1, P.ink[2]); } };
  },
  moth(L, r) {                                               // Moonlit grove: a huge moon, old trees, fireflies
    L.back.grad(0, 0, LW, FY, P.blue, .3, 2.2); L.back.stipple(0, 0, LW, 40, P.violet[1], .2); stars(L.back, r, 60, 70);
    L.back.ell(86, 30, 22, 22, P.stone, { b: 1.9, d: .35 }); L.back.ell(80, 24, 4, 3, P.stone, { b: 1.5, d: .2 }); L.back.ell(94, 38, 5, 4, P.stone, { b: 1.5, d: .2 }); L.back.stipple(60, 8, 54, 44, P.white, .06);
    for (let i = 0; i < 20; i++) { const x = i * 20 + (r() * 10 | 0); L.back.rect(x, 62, 3, 40, P.ink[1]); L.back.ell(x + 1, 58 + (r() * 8 | 0), 12 + (r() * 6 | 0), 14, P.ink, { b: -.4, d: .5 }); }
    for (const [x, w] of [[14, 22], [352, 26]]) { L.mid.poly([[x - 6, FY], [x, 30], [x + w, 30], [x + w + 8, FY]], P.wood, { hi: x < 100 ? 3.4 : 2.6, lo: x < 100 ? 1.4 : .8 }); for (let k = 3; k < w; k += 5) L.mid.line(x + k, 34, x + k - 2, FY - 6, P.wood[0]); }
    for (const [x, y, rx, ry] of [[24, 14, 54, 30], [150, 6, 40, 12], [358, 16, 52, 30], [260, 4, 40, 10]]) { L.mid.ell(x, y, rx, ry, P.moss, { b: -.6, d: .8 }); L.mid.stipple(x - rx, y, rx * 2, ry, P.moss[3], .08); }
    for (let i = 0; i < 4; i++) L.mid.stipple(70 + i * 30, 0, 24, FY, P.blue[4], .09);
    for (let i = 0; i < 14; i++) { const x = 40 + r() * 310, y = FY - 2; L.mid.rect(x, y - 4, 1, 5, P.moss[3]); L.mid.rect(x - 2, y - 7, 5, 3, [P.rose, P.violet, P.white][i % 3] ? (i % 3 === 2 ? P.white : [P.rose, P.violet][i % 2][3]) : P.white); }
    L.floor.grad(0, FY - 2, LW, H - FY + 2, P.moss, .2, 1.8); for (let i = 0; i < 160; i++) { const x = r() * LW | 0, y = FY + (r() * 42 | 0); L.floor.rect(x, y, 1, 2 + (y - FY >> 4), P.moss[3]); } L.floor.stipple(0, FY, LW, 40, P.blue[1], .18);
    for (const [x, y] of [[150, 118], [270, 130]]) L.floor.ell(x, y, 12, 5, P.stone, { b: -.2 });
    return (g, t, o) => { twinkle(g, 3, 40, 70, t, o.back); for (let i = 0; i < 9; i++) { const x = (i * 37 + Math.sin(t * .7 + i) * 18 + 20) % W, y = 50 + (i * 17) % 60 + Math.cos(t * .9 + i * 2) * 6; if (Math.sin(t * 3 + i * 1.7) > -.3) { R(g, x, y, 2, 2, P.gold[4]); R(g, x - 1, y, 4, 1, P.gold[2]); } } };
  },
  naga(L, r) {                                               // Andalusian courtyard: whitewash, horseshoe arches, a fountain, tiles
    L.back.grad(0, 0, LW, 30, P.blue, 2.4, 3.6); L.back.rect(0, 22, LW, 6, P.orange[2]); for (let x = 0; x < LW; x += 6) { L.back.rect(x, 22, 5, 3, P.orange[3]); L.back.rect(x, 25, 5, 3, P.orange[1]); }
    L.back.box(0, 28, LW, FY - 28, P.stone, { t: 4 }); L.back.stipple(0, 28, LW, FY - 28, P.stone[3], .18); L.back.rect(0, 28, LW, 2, P.white);
    for (const x of [44, 140, 236, 332]) { arch(L.back, x, 40, 30, 60, P.orange[0], P.white); L.back.stipple(x + 2, 56, 26, 40, P.orange[2], .25); for (let k = 0; k < 4; k++) L.back.rect(x + 2, 66 + k * 8, 26, 1, P.blue[2]); for (let k = 0; k < 3; k++) { L.back.rect(x + 7 + k * 7, 60, 1, 40, P.blue[3]); } }
    for (let x = 6; x < LW; x += 10) { L.back.rect(x, 30, 4, 3, P.blue[2]); L.back.rect(x + 1, 31, 2, 1, P.white); }
    for (const x of [8, 188, 376]) column(L.mid, x - 5, 30, 10, FY - 30, P.stone);
    for (const x of [100, 284]) { L.mid.rect(x, 22, 1, 12, P.ink[0]); L.mid.box(x - 3, 34, 7, 10, P.red); L.mid.rect(x - 1, 37, 3, 4, P.gold[4]); }
    L.mid.ell(60, 102, 11, 9, P.orange, { b: -.3 }); L.mid.ell(60, 88, 14, 14, P.moss); for (const [dx, dy] of [[-6, -4], [4, -8], [7, 2], [-3, 4]]) L.mid.disc(60 + dx, 88 + dy, 2, P.orange[3]); L.mid.box(54, 98, 13, 10, P.orange, { tex: 'brick' });
    L.mid.ell(120, 100, 26, 6, P.stone, { b: 1 }); L.mid.ell(120, 98, 22, 4, P.blue, { b: 1.2 }); L.mid.box(116, 70, 8, 28, P.stone); L.mid.ell(120, 70, 9, 3, P.stone, { b: 1 });
    floorTiles(L.floor, FY, P.orange[3], P.orange[2], { tile: 14, line: P.orange[1] });
    L.floor.rect(0, FY, LW, 3, P.blue[2]); for (let x = 0; x < LW; x += 6) L.floor.rect(x, FY + 1, 3, 1, P.white);
    return (g, t, o) => { for (let i = 0; i < 5; i++) { const k = (t * .9 + i / 5) % 1; R(g, 120 + o.mid + (i - 2) * 5 * k, 66 + 30 * k * k - 10 * (1 - k) * Math.sin(k * 3), 1, 2, P.blue[4]); } if (Math.floor(t * 4) & 1) R(g, 112 + o.mid, 98, 3, 1, P.white); for (const x of [100, 284]) R(g, x + o.mid - 1, 38 + (Math.floor(t * 5) & 1), 3, 1, P.gold[3]); };
  },
  giant(L, r) {                                              // Giant Steps portal: three gateways in a triangle, floating stairs, a crystal floor
    L.back.grad(0, 0, LW, FY, P.violet, 0, 1.4); stars(L.back, r, 90, 96); L.back.stipple(0, 0, LW, FY, P.ink[0], .2);
    for (const [x, y, c] of [[192, 26, P.gold], [118, 66, P.teal], [266, 66, P.rose]]) { L.back.ell(x, y, 24, 24, c, { b: .4, d: .4 }); L.back.ell(x, y, 17, 17, P.violet, { b: -1.4, d: .7 }); L.back.stipple(x - 17, y - 17, 34, 34, c[3], .1); }
    for (const [a, b2] of [[[192, 26], [118, 66]], [[118, 66], [266, 66]], [[266, 66], [192, 26]]]) for (let i = 0; i <= 20; i++) { const x = a[0] + (b2[0] - a[0]) * i / 20, y = a[1] + (b2[1] - a[1]) * i / 20; if (i % 2) L.back.px(x, y, P.violet[4]); }
    for (let i = 0; i < 8; i++) { const x = 20 + i * 22, y = 92 - i * 8; L.mid.box(x, y, 30, 8, P.stone, { t: 3 }); L.mid.rect(x, y + 8, 30, 3, P.violet[1]); L.mid.stipple(x, y + 8, 30, 3, P.ink[0], .5); }
    for (const [x, y, c] of [[330, 40, P.teal], [352, 62, P.rose], [300, 24, P.gold]]) { L.mid.poly([[x, y - 9], [x + 6, y], [x, y + 9], [x - 6, y]], c, { hi: 4.2, lo: 1.4, d: .4 }); L.mid.px(x - 2, y - 3, P.white); }
    floorTiles(L.floor, FY, P.violet[2], P.ink[2], { tile: 18, line: P.violet[4], depth: 40 });
    L.floor.stipple(0, FY, LW, 40, P.rose[3], .06);
    return (g, t, o) => { twinkle(g, 11, 60, 90, t, o.back); for (const [x, y, c] of [[192, 26, P.gold], [118, 66, P.teal], [266, 66, P.rose]]) for (let k = 0; k < 8; k++) { const a = t * 1.3 + k * Math.PI / 4; for (let rr = 4; rr < 16; rr += 2) R(g, x + o.back + Math.cos(a + rr * .09) * rr, y + Math.sin(a + rr * .09) * rr, 2, 2, c[k & 1 ? 4 : 3]); }
      for (let i = 0; i < 6; i++) { const k = (t * .25 + i / 6) % 1; R(g, 40 + i * 48 + Math.sin(t + i) * 5, 118 - k * 90, 1, 2, P.gold[4]); } };
  },
  garota(L, r) {                                             // Ipanema night street: the sea, a moon path, palms, lamps, wave pavement
    L.back.grad(0, 0, LW, 74, P.blue, .1, 2.6); L.back.stipple(0, 40, LW, 34, P.rose[2], .12); stars(L.back, r, 50, 40);
    L.back.ell(250, 26, 12, 12, [P.gold[3], P.gold[4], P.white, P.white, P.white], { d: .3 }); L.back.stipple(232, 8, 40, 36, P.gold[4], .05);
    L.back.poly([[0, 74], [20, 56], [34, 52], [48, 62], [60, 40], [74, 36], [92, 56], [110, 74]], P.ink, { hi: 2.2, lo: .8, d: .3 }); L.back.poly([[300, 74], [330, 58], [352, 50], [384, 62], [384, 74]], P.ink, { hi: 2, lo: .6, d: .3 });
    L.back.grad(0, 74, LW, 28, P.blue, 1.9, .4); for (let i = 0; i < 22; i++) L.back.rect(230 + (r() * 40 | 0), 76 + i, 2 + (i >> 1), 1, P.gold[3 + (i & 1) - (i > 12 ? 1 : 0)]);
    for (let i = 0; i < 9; i++) { const x = 100 + i * 26, h = 22 + (r() * 24 | 0); L.back.box(x, 74 - h, 20, h, P.ink, { t: 1 }); for (let wy = 74 - h + 4; wy < 70; wy += 6) for (let wx = x + 3; wx < x + 18; wx += 6) if (r() < .5) L.back.rect(wx, wy, 2, 3, P.gold[3]); }
    for (const [x, d] of [[40, 1], [336, -1]]) { L.mid.line(x, FY, x + 4 * d, 36, P.ink[1], 3); L.mid.line(x + 4 * d, 36, x + 10 * d, 22, P.ink[1], 2);
      for (let k = 0; k < 7; k++) { const a = -2.6 + k * .75, ex = x + 10 * d + Math.cos(a) * 28 * d, ey = 22 + Math.sin(a) * 18; L.mid.line(x + 10 * d, 22, ex, ey + 8, P.ink[1], 2); L.mid.line(x + 10 * d, 22, ex, ey + 8, P.moss[0]); L.mid.rect(ex - 1, ey + 8, 3, 3, P.ink[1]); } }
    for (const x of [110, 232]) { L.mid.rect(x, 34, 3, FY - 34, P.ink[1]); L.mid.rect(x - 1, 34, 5, 2, P.stone[2]); L.mid.box(x - 4, 28, 11, 7, P.gold, { t: 4 }); L.mid.stipple(x - 18, 18, 40, 34, P.orange[3], .14); L.mid.stipple(x - 10, 22, 24, 22, P.gold[4], .12); }
    L.mid.rect(0, 92, LW, 3, P.stone[2]); for (let x = 0; x < LW; x += 14) L.mid.rect(x, 86, 3, 8, P.stone[1]); L.mid.rect(0, 86, LW, 2, P.stone[3]);
    // Calçadão: the wave-pattern pavement, squashed into perspective
    for (let y = FY; y < H; y++) { const s = (y - 54) / 46; for (let x = 0; x < LW; x++) { const u = (x - 192) / s, band = Math.floor((y * 1.25 / s + Math.sin(u * .09) * 7) / 7.5); L.floor.px(x, y, band & 1 ? P.stone[3] : P.stone[1]); } }
    L.floor.stipple(0, FY, LW, 18, P.ink[0], .22); L.floor.rect(0, FY - 1, LW, 1, P.stone[1]);
    return (g, t, o) => { for (let i = 0; i < 14; i++) { const k = Math.sin(t * 2.3 + i * 1.9); if (k > .5) R(g, 232 + o.back + (i * 7) % 40 - 8, 76 + (i * 5) % 22, 2, 1, P.white); } twinkle(g, 21, 26, 40, t, o.back);
      for (const x of [110, 232]) if (Math.sin(t * 5 + x) > .94) R(g, x + o.mid - 3, 30, 9, 4, P.gold[4]); };
  },
  mimic(L, r) {                                              // Treasure room: brick vault, gold, torches
    L.back.box(0, 0, LW, FY, P.stone, { tex: 'brick', t: 1 }); L.back.stipple(0, 0, LW, FY, P.ink[0], .35);
    for (const x of [60, 190, 320]) { arch(L.back, x - 16, 30, 32, 70, P.ink[0], P.stone); L.back.stipple(x - 14, 50, 28, 50, P.stone[2], .06); }
    for (const x of [20, 364]) { L.mid.box(x - 9, 0, 18, FY, P.stone, { tex: 'brick' }); L.mid.box(x - 3, 42, 6, 8, P.wood); }
    for (const [x, d] of [[70, 1], [320, -1]]) for (let i = 0; i < 20; i++) L.mid.ell(x + (r() * 40 - 20) * d, 94 + (r() * 8 | 0), 6, 3, P.gold, { b: i % 3 - .5 });
    floorTiles(L.floor, FY, P.stone[2], P.stone[1], { tile: 16, line: P.ink[1] });
    for (let i = 0; i < 24; i++) { const x = r() * LW | 0, y = FY + 6 + (r() * 36 | 0); L.floor.ell(x, y, 3, 1.5, P.gold, { b: 0 }); }
    return (g, t, o) => { flameAt(g, 20 + o.mid, 42, t); flameAt(g, 364 + o.mid, 42, t, 2); for (let i = 0; i < 5; i++) if (Math.sin(t * 3 + i * 2.4) > .96) R(g, 60 + i * 60 + o.mid, 94 + (i & 1) * 4, 2, 2, P.white); };
  } };

// Build the three layers once per stage. Layers are LW wide; the game draws each at (offset − 32).
function build(id) {
  const L = { back: new Buf(LW, H), mid: new Buf(LW, H), floor: new Buf(LW, H) }, r = rng([...id].reduce((s, c) => s * 31 + c.charCodeAt(0), 7));
  const anim = (STAGE[id] || STAGE.mimic)(L, r);
  for (const k in L) L[k].flush();
  return { L, anim };
}

// ---------- the world map: an island of twelve keys, 240 x 240 pixels ----------
function worldMap(locs) {
  const b = new Buf(240, 240), r = rng(99), C = 120, near = (x, y, d) => locs.some(l => Math.hypot(l.x - x, l.y - y) < d);
  b.grad(0, 0, 240, 240, P.blue, 1.2, 2.2); for (let y = 3; y < 240; y += 7) for (let x = (y * 13) % 17; x < 240; x += 17) { b.rect(x, y, 4, 1, P.blue[3]); b.rect(x + 1, y - 1, 2, 1, P.blue[4]); }
  b.ell(C, C, 113, 113, P.gold, { b: 1.2, d: .5 }); b.ell(C, C, 109, 109, P.moss, { d: .7, b: .6, lx: 0, ly: -.2 });
  b.ell(C, C, 72, 72, P.moss, { b: -.8, d: .6, lx: 0, ly: -.1 }); b.stipple(48, 48, 144, 144, P.teal[1], .12);
  b.ell(C, C, 40, 40, P.moss, { b: .2, d: .5, lx: 0, ly: 0 }); b.ell(C, C, 27, 27, P.violet, { b: .8, d: .6, lx: 0, ly: 0 });
  for (const [R, c, th] of [[92, P.wood[3], 4], [58, P.wood[2], 3]]) for (let a = 0; a < 720; a++) { const q = a / 720 * 6.2832, x = C + Math.cos(q) * R, y = C + Math.sin(q) * R; b.rect(x - th / 2, y - th / 2, th, th, a & 4 ? c : P.gold[2]); }
  // the portal's three spokes: B, G and Eb are a major third apart
  for (const id of ['B', 'G', 'Eb']) { const l = locs.find(q => q.id === id); for (let i = 5; i <= 34; i += 2) b.rect(C + (l.x - C) * i / 34 - 1, C + (l.y - C) * i / 34 - 1, 2, 2, P.violet[4]); }
  for (let i = 0; i < 160; i++) { const a = r() * 6.28, d = r() < .5 ? 60 + r() * 40 : 30 + r() * 80, x = C + Math.cos(a) * d | 0, y = C + Math.sin(a) * d | 0; if (near(x, y, 13) || d > 106 || Math.abs(d - 92) < 5 || Math.abs(d - 58) < 4 || d < 30) continue;
    if (d < 74) { b.ell(x, y, 5, 4, P.stone, { b: .2 }); b.ell(x - 1, y - 2, 2, 1.5, P.stone, { b: 1.8 }); } else { b.rect(x, y + 3, 2, 3, P.wood[2]); b.ell(x + 1, y, 4, 4, P.moss, { b: -.2 }); } }
  const roofs = [P.red, P.orange, P.gold, P.moss, P.teal, P.blue, P.violet, P.rose];
  for (const l of locs) {
    if (l.kind === 'town') { const x = l.x | 0, y = l.y | 0, rf = roofs[l.i % 8]; b.rect(x - 8, y + 6, 16, 2, P.ink[0]); b.box(x - 6, y - 2, 12, 9, P.stone, { t: 4 }); b.poly([[x - 8, y - 1], [x, y - 8], [x + 8, y - 1]], rf, { hi: 3.8, lo: 1.8 }); b.rect(x - 1, y + 2, 3, 5, P.wood[1]); b.px(x + 3, y + 1, P.gold[4]); b.px(x - 4, y + 1, P.gold[4]); b.rect(x + 4, y - 11, 1, 5, P.ink[0]); b.rect(x + 5, y - 11, 3, 2, rf[3]); }
    else if (l.kind === 'dungeon') { const x = l.x | 0, y = l.y | 0; b.ell(x, y + 2, 9, 7, P.stone); b.ell(x, y + 4, 4, 4, [P.ink[0], P.ink[0], P.ink[0], P.ink[0], P.ink[0]], { d: 0 }); b.rect(x - 4, y + 4, 9, 4, P.ink[0]); b.px(x - 3, y + 1, P.stone[4]); b.px(x + 3, y + 1, P.stone[4]); }
    else { for (let k = 0; k < 3; k++) b.ell(C, C, 22 - k * 5, 22 - k * 5, [P.violet, P.rose, P.gold][k], { b: .4 - k * .4, d: .4, lx: 0, ly: 0 }); for (let k = 0; k < 7; k++) { const a = k * .9; b.rect(C + Math.cos(a) * 9 - 1, C + Math.sin(a) * 9 - 1, 3, 3, P.white); } b.ell(C, C, 5, 5, [P.ink[0], P.ink[1], P.ink[2], P.violet[2], P.violet[3]], { d: 0, lx: 0, ly: 0 }); }
  }
  return b.flush();
}
// A door for the gate: stone arch, plank door with iron bands. open = swung back, light inside.
const doorArt = open => { const b = new Buf(72, 88); b.box(2, 18, 68, 70, P.stone, { tex: 'brick' }); b.ell(36, 22, 34, 22, P.stone, { b: .2 }); b.rect(2, 22, 68, 66, P.stone[2]); b.box(2, 30, 68, 58, P.stone, { tex: 'brick' });
  b.ell(36, 28, 24, 20, [P.ink[0], P.ink[0], P.ink[0], P.ink[0], P.ink[0]], { d: 0 }); b.rect(12, 28, 48, 58, P.ink[0]);
  if (open) { b.grad(12, 24, 48, 62, P.gold, 4, 2.4); b.ell(36, 28, 24, 20, [P.gold[4], P.gold[4], P.gold[3], P.gold[3], P.gold[4]], { d: 0 }); b.poly([[12, 30], [24, 34], [24, 86], [12, 86]], P.wood, { hi: 3, lo: 1.4 }); for (let i = 0; i < 4; i++) b.rect(13, 44 + i * 10, 11, 2, P.ink[1]); }
  else { b.ell(36, 28, 24, 20, P.wood, { b: .3 }); b.rect(12, 28, 48, 58, P.wood[2]); b.rect(12, 28, 48, 1, P.wood[3]); for (let i = 0; i < 6; i++) { b.rect(12 + i * 8, 20, 1, 66, P.wood[1]); b.rect(13 + i * 8, 20, 1, 66, P.wood[3]); } for (const y of [34, 62]) { b.rect(12, y, 48, 5, P.stone[1]); b.rect(12, y, 48, 1, P.stone[3]); for (let x = 16; x < 60; x += 10) b.px(x, y + 2, P.stone[4]); } b.ell(36, 52, 4, 4, P.gold); b.disc(36, 52, 1, P.gold[0]); b.rect(35, 56, 3, 7, P.gold[1]); }
  return done0(b); };
const done0 = b => b.outline(P.ink[0]).flush();
const partyToken = () => { const b = new Buf(26, 16); [[2, P.red], [10, P.blue], [18, P.gold]].forEach(([x, c], i) => { b.box(x, 8, 6, 6, c); b.ell(x + 3, 5, 3, 3, P.skin); b.rect(x + 1, 3, 5, 1, [P.stone, P.violet, P.wood][i][3]); b.px(x + 1, 5, P.ink[0]); b.px(x + 4, 5, P.ink[0]); }); return done0(b); };
globalThis.CC.stages = { W, H, LW, FY, ids: Object.keys(STAGE), build, worldMap, doorArt, partyToken };
})();
