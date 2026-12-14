// The battle scene: parallax stage, the party, a boss with one head per chord, and the hits between them.
// Draws 320 x 144 logical pixels; CSS scales the canvas by a whole-number-friendly ratio with image-rendering: pixelated.
(() => {
const { PAL: P, HERO, ROLE, bossArt, link, note, dimmed } = globalThis.CC.art, { W, H, LW, build } = globalThis.CC.stages;
const ROLES = ['root', 'third', 'fifth'];
const FEET = 124, HX = { root: 6, third: 44, fifth: 84 };

class Scene {
  constructor(cv) {
    this.cv = cv; cv.width = W; cv.height = H; this.g = cv.getContext('2d'); this.g.imageSmoothingEnabled = false;
    this.hero = Object.fromEntries(ROLES.map(r => [r, HERO[r]()])); this.dim = Object.fromEntries(ROLES.map(r => [r, dimmed(this.hero[r])]));
    this.me = ROLES; this.cache = {}; this.cur = -1; this.dead = false; this.fx = []; this.state = {}; this.heads = [];
  }
  // stage: stage id; boss: boss art id; labels: one string per head
  setup(stage, boss, labels) {
    this.stage = this.cache['s' + stage] ||= build(stage); this.art = this.cache['b' + boss] ||= bossArt(boss); this.link = this.art.neck ? link(P[this.art.neck]) : null;
    this.bx = W - this.art.w - 4; this.by = FEET + 4 - this.art.h; this.fx = []; this.dead = false; this.cur = -1; this.state = {};
    const n = Math.max(1, labels.length), sp = n > 1 ? Math.min(32, 142 / (n - 1)) : 0, x0 = Math.round(W - 28 - sp * (n - 1));
    this.heads = labels.map((label, i) => ({ label, x: Math.round(x0 + i * sp), y: n > 3 ? 18 + (i % 2) * 15 : 22 + Math.round(Math.abs(i / Math.max(1, n - 1) - .5) * 16) }));
  }
  setMe(roles) { this.me = roles; }
  setCurrent(i) { this.cur = i; }
  setDead(d) { this.dead = d; this.deadAt = d ? performance.now() : 0; }
  hop(r) { this.state['h' + r] = performance.now(); }
  hurt(r) { this.state['x' + r] = performance.now(); }
  bite(i) { this.state['b' + i] = performance.now(); }
  ow(i) { this.state['o' + i] = performance.now(); }
  // a note flies from a hero to a head, then calls back
  fire(r, i, done) {
    const h = this.heads[i] || { x: 250, y: 30 }, t0 = performance.now();
    this.fx.push({ k: 'note', r, from: [HX[r] + 26, FEET - 28], to: [h.x + 8, h.y + 8], t0, dur: 340, done, spr: note(ROLE[r]) });
  }
  pop(i, text, color) { const h = this.heads[i] || { x: 250, y: 30 }; this.fx.push({ k: 'pop', x: h.x + 12, y: h.y - 4, text, color, t0: performance.now(), dur: 800 }); }

  draw(t, reduced) {
    const g = this.g, now = performance.now(), L = this.stage.L, sway = reduced ? 0 : Math.sin(t * .35);
    const off = { back: Math.round(sway * 3) - 32, mid: Math.round(sway * 7) - 32, floor: Math.round(sway * 12) - 32 };
    g.drawImage(L.back.c, off.back, 0); g.drawImage(L.mid.c, off.mid, 0); g.drawImage(L.floor.c, off.floor, 0);
    this.stage.anim(g, reduced ? 0 : t, { back: off.back, mid: off.mid, floor: off.floor });
    const bob = reduced ? 0 : Math.round(Math.sin(t * 2.2)), stage = (k) => now - (this.state[k] || -1e9);
    // shadows
    g.fillStyle = P.ink[0]; for (const r of ROLES) g.fillRect(HX[r] + 4, FEET, 26, 2); g.fillRect(this.bx + 10, FEET + 3, this.art.w - 20, 2);
    // boss
    const dying = this.dead ? now - this.deadAt : 0, gone = this.dead && dying > 1400;
    if (!gone && !(this.dead && Math.floor(dying / 90) & 1)) {
      g.drawImage(this.art.body.c, this.bx, this.by + (this.dead ? Math.min(8, dying / 150 | 0) : bob));
      if (this.link) for (const h of this.heads) { const ax = this.bx + this.art.w * .45, ay = this.by + 24, bx = h.x + 12, by = h.y + 14, n = Math.max(3, Math.round(Math.hypot(bx - ax, by - ay) / 6)); for (let k = 0; k <= n; k++) { const u = k / n, e = u * u * (3 - 2 * u); g.drawImage(this.link.c, Math.round(ax + (bx - ax) * u - 5), Math.round(ay + (by - ay) * e - 5 + Math.sin(u * 3.1) * 4)); } }
      this.heads.forEach((h, i) => {
        const bit = stage('b' + i) < 400 ? -8 * Math.sin(stage('b' + i) / 400 * 3.14) : 0, ow = stage('o' + i) < 420 && Math.floor(stage('o' + i) / 70) & 1;
        if (ow) return;
        g.drawImage(this.art.head.c, h.x + Math.round(bit), h.y + (this.cur === i ? -3 : bob));
        const lab = h.label; if (!lab) return; g.font = '8px "Press Start 2P", monospace'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        const tx = Math.round(h.x + 12 + bit), ty = h.y - (this.cur === i ? 6 : 3);
        g.fillStyle = P.ink[0]; for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) g.fillText(lab, tx + dx, ty + dy);
        g.fillStyle = this.cur === i ? P.gold[4] : P.white; g.fillText(lab, tx, ty);
      });
    }
    // party
    ROLES.forEach(r => {
      const me = this.me.includes(r), spr = me ? this.hero[r] : this.dim[r], hp = stage('h' + r), hop = hp < 300 ? [-3, -6, -4, -1][Math.floor(hp / 76)] : 0;
      if (stage('x' + r) < 450 && Math.floor(stage('x' + r) / 75) & 1) return;
      const x = HX[r], y = FEET - spr.h + 2 + hop + (me ? bob : 0); g.drawImage(spr.c, x, y);
      if (me) { const ax = x + (spr.w >> 1) - 3, ay = y - 8 - (Math.floor(t * 3) & 1); g.fillStyle = P.ink[0]; g.fillRect(ax - 1, ay - 1, 9, 5); g.fillRect(ax + 1, ay + 4, 5, 3); g.fillStyle = ROLE[r]; g.fillRect(ax, ay, 7, 3); g.fillRect(ax + 2, ay + 3, 3, 3); }
    });
    // flying notes and numbers
    this.fx = this.fx.filter(f => {
      const u = (now - f.t0) / f.dur; if (u >= 1) { if (f.k === 'note' && f.done) f.done(); return false; }
      if (f.k === 'note') { const x = f.from[0] + (f.to[0] - f.from[0]) * u, y = f.from[1] + (f.to[1] - f.from[1]) * u - Math.sin(u * 3.14) * 14; g.drawImage(f.spr.c, Math.round(x), Math.round(y)); }
      else { g.font = '8px "Press Start 2P", monospace'; g.textAlign = 'center'; const y = Math.round(f.y - u * 12); g.fillStyle = P.ink[0]; for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.fillText(f.text, Math.round(f.x) + dx, y + dy); g.fillStyle = f.color; g.fillText(f.text, Math.round(f.x), y); }
      return true;
    });
  }
  // How many distinct colours are on screen right now: the palette check made visible.
  colours() { const d = this.g.getImageData(0, 0, W, H).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]); return s.size; }
}
globalThis.CC.Scene = Scene;
})();
