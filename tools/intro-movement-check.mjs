// Movement review for the prologue (public/intro.html): real keys and real touch events in headless Chrome.
//   node tools/intro-movement-check.mjs
// Covers what tools/intro-check.mjs does not: one speed in all 8 directions, 8-way facing from real key combos,
// flush stops against pillars and walls (no clipping), the footstep cycle, switch feedback, tap-to-select,
// and CDP touch events on the 3x3 pad at 390x844 (hold, slide, two fingers, lift, drag off the pad, a full
// touch-only route to C, E and G). Saves docs/shots/intro-movement-* (PNG + intro-movement-check.txt).
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { launch } from './cdp.mjs';

const OUT = new URL('../docs/shots/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const lines = [], results = [];
const log = s => { lines.push(s); console.log(s); };
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const srv = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT: '0', LOGS_DIR: `${OUT}../intro-logs` }, stdio: ['ignore', 'pipe', 'inherit'] });
const PORT = await new Promise((ok, bad) => { srv.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) ok(m[1]); }); setTimeout(() => bad(new Error('no server')), 8000); });
const BASE = `http://127.0.0.1:${PORT}/`;
log(`server ${BASE}  chrome headless  1440x900 keyboard, 390x844 touch`);
const page = await launch();
const st = () => page.eval('CC.intro.state');
const shot = (name, vp) => page.shot(`${OUT}intro-movement-${name}-${vp[0]}x${vp[1]}.png`);
const hold = async (keys, ms) => { for (const k of keys) await page.keyDown(k); await page.sleep(ms); for (const k of [...keys].reverse()) await page.keyUp(k); await page.sleep(60); };
const fresh = async role => { await page.eval(`CC.intro.reset(); ${role ? `CC.intro.selectHero('${role}')` : ''}`); await page.sleep(40); };
const near = (a, b, eps) => Math.abs(a - b) <= eps;
const overlaps = `Object.values(CC.intro.state.heroes).some(p => CC.walk.blocked(p.fx, p.fy))`;

// CDP touch helpers: coordinates come from the page, events come from Chrome's touch pipeline.
const centre = sel => page.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const touch = (type, pts) => page.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i + 1 })) });
const dirBtn = d => centre(`#pad button[data-dir="${d}"]`);

try {
  await page.viewport(1440, 900);
  await page.goto(BASE + 'intro.html');
  check('page: ready', await page.waitFor('!!(window.CC && CC.intro && CC.walk && document.getElementById("staff").dataset.ready === "true")', 15000));
  await page.sleep(300);

  // ---------- 1. one speed, all eight directions (the same simulate() the animation loop runs) ----------
  {
    const dirs = ['up', 'up-right', 'right', 'down-right', 'down', 'down-left', 'left', 'up-left'], rows = [];
    for (const d of dirs) {
      await fresh('third');
      // one atomic eval: the animation loop also advances the sim clock while idle, so measure inside a single task
      const v = await page.eval(`(() => { const a = CC.intro.state; CC.intro.advance(0.25, ['${d}']); const b = CC.intro.state; return (b.heroes.third.odo - a.heroes.third.odo) / (b.time - a.time); })()`);
      rows.push(`${d} ${v.toFixed(2)}`);
    }
    const speeds = rows.map(r => +r.split(' ')[1]);
    check('speed: 110 px/s in all 8 directions, diagonals included', speeds.every(v => near(v, 110, 0.6)), rows.join(' | '));
  }

  // ---------- 2. real key combos -> 8 facings ----------
  {
    const combos = [[['ArrowUp'], 'up', 0, -1], [['ArrowUp', 'ArrowRight'], 'up-right', 1, -1], [['ArrowRight'], 'right', 1, 0], [['ArrowDown', 'ArrowRight'], 'down-right', 1, 1],
      [['ArrowDown'], 'down', 0, 1], [['ArrowDown', 'ArrowLeft'], 'down-left', -1, 1], [['ArrowLeft'], 'left', -1, 0], [['ArrowUp', 'ArrowLeft'], 'up-left', -1, -1],
      [['w', 'd'], 'up-right', 1, -1], [['s', 'a'], 'down-left', -1, 1]];
    const got = [], bad = [];
    for (const [keys, want, sx, sy] of combos) {
      await fresh('third');
      const a = await st(); await hold(keys, 130); const b = await st();
      const f = b.heroes.third.facing, dx = b.heroes.third.fx - a.heroes.third.fx, dy = b.heroes.third.fy - a.heroes.third.fy;
      got.push(`${keys.join('+')}=${f}`);
      if (f !== want || Math.sign(Math.round(dx)) !== sx || Math.sign(Math.round(dy)) !== sy) bad.push(`${keys.join('+')}: facing ${f} dx ${dx.toFixed(1)} dy ${dy.toFixed(1)}`);
    }
    check('facing: arrows and WASD combos give 8 distinct facings and move that way', bad.length === 0, bad.length ? bad.join(' | ') : got.join(' '));

    await fresh('third');
    await page.keyDown('ArrowRight'); await page.keyDown('w'); await page.sleep(60);
    await page.keyUp('ArrowRight'); await page.sleep(120);
    const s1 = await st();
    await page.keyUp('w'); await page.sleep(60);
    check('keys: releasing one key of a diagonal leaves the other walking (up)', s1.heroes.third.facing === 'up' && s1.padHeld.join() === 'up', `facing=${s1.heroes.third.facing} held=${s1.padHeld}`);

    await fresh('third');
    await page.keyDown('w'); await page.keyDown('ArrowUp'); await page.sleep(60); await page.keyUp('w'); await page.sleep(40);
    const s2 = await st(); await page.keyUp('ArrowUp'); await page.sleep(60);
    check('keys: w and ArrowUp held together, releasing w keeps walking', s2.padHeld.join() === 'up', `held=${s2.padHeld}`);

    await fresh('third');
    await page.keyDown('ArrowDown'); await page.keyDown('ArrowRight'); await page.sleep(100);
    const a = await st(); await page.sleep(300); const b = await st();           // both samples taken while the keys are held
    await page.keyUp('ArrowRight'); await page.keyUp('ArrowDown'); await page.sleep(40);
    const dx = b.heroes.third.fx - a.heroes.third.fx, dy = b.heroes.third.fy - a.heroes.third.fy;
    check('diagonal: real keys down+right walk equal x and y (45 degrees)', dx > 20 && near(dx, dy, 0.6), `dx ${dx.toFixed(2)} dy ${dy.toFixed(2)}`);
    check('diagonal: real keys cover the same ground per second as straight (distance / sim time, keys held)', near((b.heroes.third.odo - a.heroes.third.odo) / (b.time - a.time), 110, 0.6), `${((b.heroes.third.odo - a.heroes.third.odo) / (b.time - a.time)).toFixed(2)} px/s`);
    check('facing: a diagonal released key by key (ms apart) still reads as the diagonal', (await st()).heroes.third.facing === 'down-right', `facing=${(await st()).heroes.third.facing}`);
  }

  // ---------- 3. no clipping: flush stops against pillars and walls ----------
  {
    await fresh('root'); await page.eval(`CC.intro.advance(0.47, ['down'])`);        // Bram beside the left pillar, y ~ 152
    await hold(['ArrowRight'], 1300);
    let s = await st();
    check('pillar: Bram walking right stops flush at the left pillar face (x = 132 - 11 = 121)', near(s.heroes.root.fx, 121, 0.05), `x=${s.heroes.root.fx}`);
    await shot('pillar', [1440, 900]);
    const y0 = s.heroes.root.fy; await hold(['ArrowDown', 'ArrowRight'], 150); s = await st();
    check('pillar: pushing diagonally into the face slides along it and does not enter', near(s.heroes.root.fx, 121, 0.05) && s.heroes.root.fy > y0 + 8 && !(await page.eval(overlaps)), `x=${s.heroes.root.fx} y ${y0} -> ${s.heroes.root.fy}`);

    await fresh('third'); await page.eval(`CC.intro.advance(0.47, ['down'])`); await hold(['ArrowRight'], 1000);
    const r = (await st()).heroes.third.fx; await hold(['ArrowLeft'], 2000);
    const l = (await st()).heroes.third.fx;
    check('pillar: Tia walks between the pillars and stops flush on each side (229 and 171)', near(r, 229, 0.05) && near(l, 171, 0.05), `right ${r}, left ${l}`);

    await fresh('root'); await page.eval(`CC.intro.advance(0.53, ['right'])`); await hold(['ArrowDown'], 800);
    s = await st();
    check('pillar: from above, Bram stops flush on the pillar top (feet y = 138 - 3 = 135)', near(s.heroes.root.fy, 135, 0.05), `y=${s.heroes.root.fy} x=${s.heroes.root.fx}`);

    await fresh('root');
    await page.keyDown('ArrowLeft'); await page.sleep(1000);
    const against = await st(); await page.keyUp('ArrowLeft'); await page.sleep(60);
    check('wall: Bram stops flush at the left wall (x = 30) and does not walk in place', near(against.heroes.root.fx, 30, 0.05) && against.heroes.root.moving === false && against.heroes.root.facing === 'left', `x=${against.heroes.root.fx} moving=${against.heroes.root.moving} facing=${against.heroes.root.facing}`);
    await hold(['ArrowUp'], 1200);
    check('wall: and flush at the top (y = 64)', near((await st()).heroes.root.fy, 64, 0.05));
    await fresh('fifth');
    await hold(['ArrowRight'], 2200); const xr = (await st()).heroes.fifth.fx;
    await hold(['ArrowDown'], 2200); const yb = (await st()).heroes.fifth.fy;
    check('wall: Quinn flush at the right wall and bottom (x = 370, y = 236)', near(xr, 370, 0.05) && near(yb, 236, 0.05), `x=${xr} y=${yb}`);
    check('collision: no hero overlaps a solid after all of the above', !(await page.eval(overlaps)));
  }

  // ---------- 4. walk cycle and pose ----------
  {
    await fresh('third');
    const odo0 = (await st()).heroes.third.odo;
    let toggles = 0, prev = null;
    for (let i = 0; i < 180; i++) {            // 1.8 s: right, then back left (stays inside the room)
      const dir = i < 90 ? 'right' : 'left';
      const p = await page.eval(`(CC.intro.advance(0.01, ['${dir}']), CC.intro.pose('third'))`);
      if (prev !== null && p.footUp !== prev) toggles++;
      prev = p.footUp;
    }
    const walked = (await st()).heroes.third.odo - odo0;
    check('walk cycle: one footstep every 14 px walked (bob toggles on that cadence)', Math.abs(toggles - Math.floor(walked / 14)) <= 2 && toggles > 8, `${toggles} toggles over ${walked.toFixed(1)} px (expect ~${(walked / 14).toFixed(1)})`);
    await page.eval(`CC.intro.advance(0.05, [])`);
    const still = await page.eval(`CC.intro.pose('third')`);
    check('walk cycle: standing still has both feet down', still.footUp === false);
    const sheet = [];
    for (const [f, back, flip] of [['up', true, false], ['up-right', true, false], ['right', false, false], ['down-right', false, false], ['down', false, false], ['down-left', false, true], ['left', false, true], ['up-left', true, true]]) {
      await fresh('third'); await page.eval(`CC.intro.advance(0.01, ['${f}'])`);
      const p = await page.eval(`CC.intro.pose('third')`);
      sheet.push(p.back === back && p.flip === flip);
    }
    check('pose: up-facings use the back view, left-facings are mirrored, all 8 map correctly', sheet.every(Boolean), sheet.map(Number).join(''));
  }

  // ---------- 5. switch feedback, tap to select ----------
  {
    await fresh('root'); await page.sleep(700);
    const before = (await st()).switches;
    await page.key('2');
    await page.sleep(110);
    // the floor around Tia's feet, as canvas pixels: during the pulse versus once it has faded (nothing else moves there)
    const feet = `(() => { const c = document.getElementById('room'), h = CC.intro.state.heroes.third; return Array.from(c.getContext('2d').getImageData(Math.round(h.fx) - 45, Math.round(h.fy) - 6, 90, 22).data); })()`;
    const during = await page.eval(feet);
    await shot('switch', [1440, 900]);
    await page.sleep(800);
    const calm = await page.eval(feet);
    let changed = 0; for (let i = 0; i < during.length; i += 4) if (during[i] !== calm[i] || during[i + 1] !== calm[i + 1] || during[i + 2] !== calm[i + 2]) changed++;
    const after = await st();
    check('switch: key 2 counts one switch, the ring pulse draws then fades', after.switches === before + 1 && after.active === 'third' && changed > 20, `${changed} floor pixels differ between 0.11 s and 0.9 s after the switch`);
    const tap = (lx, ly) => page.eval(`(() => { const c = document.getElementById('room'), r = c.getBoundingClientRect(); c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 11, clientX: r.left + ${lx} * r.width / 400, clientY: r.top + ${ly} * r.height / 260 })); return CC.intro.state.active; })()`);
    const onQuinn = await tap(312, 85);
    check('switch: tapping Quinn on the canvas selects the fifth', onQuinn === 'fifth', `active=${onQuinn}`);
    const onFloor = await tap(250, 40);
    check('switch: tapping empty floor leaves the active hero alone', onFloor === 'fifth');
    const same = (await st()).switches; await page.key('3');
    check('switch: re-selecting the active hero does not count or pulse again', (await st()).switches === same);
  }

  // ---------- 6. facings contact sheet, diagonal in motion ----------
  {
    const crops = [];
    const names = [['ArrowUp'], ['ArrowUp', 'ArrowRight'], ['ArrowRight'], ['ArrowDown', 'ArrowRight'], ['ArrowDown'], ['ArrowDown', 'ArrowLeft'], ['ArrowLeft'], ['ArrowUp', 'ArrowLeft']];
    for (const keys of names) {
      await fresh('third'); await page.eval(`CC.intro.advance(0.2, ['down'])`); await hold(keys, 40); await page.sleep(700);
      const clip = await page.eval(`(() => { const c = document.getElementById('room'), r = c.getBoundingClientRect(), h = CC.intro.state.heroes.third, k = r.width / 400; return { x: r.left + (h.fx - 40) * k, y: r.top + (h.fy - 68) * k, width: 80 * k, height: 92 * k, scale: 1 }; })()`);
      crops.push((await page.send('Page.captureScreenshot', { format: 'png', clip })).data);
    }
    const labels = names.map(k => k.join('+').replace(/Arrow/g, ''));
    const sheet = await page.eval(`(async () => {
      const imgs = await Promise.all(${JSON.stringify(crops)}.map(b => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/png;base64,' + b; })));
      const w = imgs[0].width, h = imgs[0].height, c = document.createElement('canvas'); c.width = w * 4; c.height = h * 2; const x = c.getContext('2d');
      x.fillStyle = '#05040f'; x.fillRect(0, 0, c.width, c.height);
      const L = ${JSON.stringify(labels)};
      imgs.forEach((i, n) => { x.drawImage(i, (n % 4) * w, Math.floor(n / 4) * h); x.fillStyle = '#fff'; x.font = '12px monospace'; x.fillText(L[n], (n % 4) * w + 4, Math.floor(n / 4) * h + 12); });
      return c.toDataURL('image/png').split(',')[1]; })()`);
    fs.writeFileSync(`${OUT}intro-movement-facings-1440x900.png`, Buffer.from(sheet, 'base64'));
    check('shots: 8-facing contact sheet saved (Tia, each arrow and diagonal)', fs.statSync(`${OUT}intro-movement-facings-1440x900.png`).size > 3000);

    await fresh('fifth'); await page.keyDown('ArrowUp'); await page.keyDown('ArrowLeft'); await page.sleep(330);
    await shot('diagonal', [1440, 900]);
    const mid = await st(); await page.keyUp('ArrowLeft'); await page.keyUp('ArrowUp');
    check('diagonal: Quinn mid-walk up-left is moving, facing up-left', mid.heroes.fifth.moving && mid.heroes.fifth.facing === 'up-left', `facing=${mid.heroes.fifth.facing}`);
  }

  // ---------- 7. touch at 390x844 ----------
  await page.viewport(390, 844);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await page.goto(BASE + 'intro.html');
  await page.waitFor('!!(window.CC && CC.intro && document.getElementById("staff").dataset.ready === "true")', 15000);
  await page.sleep(500);
  {
    check('touch layout: eight pad buttons, each at least 44 px, whole pad and hero buttons inside 390x844 with no sideways scroll',
      await page.eval(`(() => { const b = [...document.querySelectorAll('#pad button[data-dir]')], p = [...document.querySelectorAll('#party button')];
        return b.length === 8 && b.every(e => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.right <= 390 && r.bottom <= 844; }) && p.every(e => e.getBoundingClientRect().bottom <= 844) && document.documentElement.scrollWidth <= 390; })()`));
    check('touch layout: the room canvas does not trap page scrolling (touch-action auto), the pad does (none)',
      await page.eval(`getComputedStyle(document.getElementById('room')).touchAction === 'auto' && getComputedStyle(document.getElementById('pad')).touchAction === 'none'`));

    await fresh('root'); await page.sleep(60);
    let a = await st(), p = await dirBtn('down');
    await touch('touchStart', [p]); await page.sleep(350);
    let s = await st();
    check('touch: holding the down button walks and lights the button', s.heroes.root.odo > a.heroes.root.odo + 15 && s.heroes.root.facing === 'down' && s.padHeld.join() === 'down' && await page.eval(`document.querySelector('#pad button[data-dir="down"]').getAttribute('aria-pressed') === 'true'`), `odo ${a.heroes.root.odo} -> ${s.heroes.root.odo}`);
    const q = await dirBtn('down-right'), mids = [{ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, q];
    for (const m of mids) { await touch('touchMove', [m]); await page.sleep(60); }
    await page.sleep(200); s = await st();
    check('touch: sliding the same finger onto down-right turns the hero to down-right', s.heroes.root.facing === 'down-right' && s.padHeld.join() === 'down-right', `facing=${s.heroes.root.facing} held=${s.padHeld}`);
    await shot('touch-slide', [390, 844]);
    await touch('touchEnd', []); await page.sleep(120);
    const rest1 = await st(); await page.sleep(200); const rest2 = await st();
    check('touch: lifting the finger stops the hero and clears the pad', rest1.padHeld.length === 0 && rest2.heroes.root.odo === rest1.heroes.root.odo && rest2.heroes.root.moving === false);

    await fresh('third'); a = await st();
    const dn = await dirBtn('down'), rt = await dirBtn('right');
    await touch('touchStart', [dn, rt]); await page.sleep(300); s = await st();
    check('touch: two fingers (down + right) make a diagonal', s.heroes.third.facing === 'down-right' && s.padHeld.length === 2 && near(s.heroes.third.fx - a.heroes.third.fx, s.heroes.third.fy - a.heroes.third.fy, 1.5), `facing=${s.heroes.third.facing} dx ${s.heroes.third.fx - a.heroes.third.fx} dy ${s.heroes.third.fy - a.heroes.third.fy}`);
    await touch('touchEnd', [{ ...rt, id: 2 }]); await page.sleep(150); s = await st();   // lift the right finger only
    check('touch: lifting one of the two fingers keeps the other direction (down)', s.padHeld.join() === 'down' && s.heroes.third.facing === 'down', `held=${s.padHeld}`);
    await touch('touchEnd', []); await page.sleep(100);

    await fresh('root');
    await touch('touchStart', [dn]); await page.sleep(120);
    await touch('touchMove', [{ x: 380, y: 300 }]); await page.sleep(80);
    s = await st(); const o1 = s.heroes.root.odo; await page.sleep(200);
    check('touch: dragging the finger off the pad stops the hero (no runaway walk)', s.padHeld.length === 0 && (await st()).heroes.root.odo === o1);
    await touch('touchEnd', []); await page.sleep(60);

    await fresh('root');
    const hb = await centre('#party button[data-hero="third"]');
    await touch('touchStart', [hb]); await touch('touchEnd', []); await page.sleep(150);
    check('touch: tapping the Tia button switches the active hero', (await st()).active === 'third');
    const cv = await page.eval(`(() => { const r = document.getElementById('room').getBoundingClientRect(), h = CC.intro.state.heroes.fifth; return { x: r.left + h.fx * r.width / 400, y: r.top + (h.fy - 18) * r.height / 260 }; })()`);
    await touch('touchStart', [cv]); await touch('touchEnd', []); await page.sleep(150);
    check('touch: tapping Quinn on the canvas switches to Quinn', (await st()).active === 'fifth');

    // a full route, touch only: tap the hero, hold down until it is on its stone, lift
    await fresh('root');
    let routeOk = true; const route = [];
    for (const role of ['root', 'third', 'fifth']) {
      const b = await centre(`#party button[data-hero="${role}"]`);
      await touch('touchStart', [b]); await touch('touchEnd', []); await page.sleep(100);
      const d = await dirBtn('down'); await touch('touchStart', [d]);
      const ok = await page.waitFor(`CC.intro.state.heroes.${role}.onStone`, 4000);
      if (role === 'fifth') await shot('touch-walking', [390, 844]);
      await touch('touchEnd', []); await page.sleep(150);
      route.push(`${role}:${ok}`); routeOk &&= ok;
    }
    s = await st();
    check('touch: a touch-only route puts Bram on C, Tia on E, Quinn on G and unites the party with the C major chord', routeOk && s.united && s.chordPlays === 1 && s.lastChord.join() === 'C4,E4,G4', route.join(' '));
    await page.sleep(400); await shot('touch-united', [390, 844]);
  }

  check('console: no page errors', page.errors.length === 0, page.errors.join(' | '));
} catch (e) {
  check('run: completed without throwing', false, e.message);
  log(String(e.stack || e));
} finally {
  await page.close();
  srv.kill();
}

const failed = results.filter(r => !r.ok);
log(`\n${results.length - failed.length}/${results.length} checks passed`);
fs.writeFileSync(`${OUT}intro-movement-check.txt`, lines.join('\n') + '\n');
process.exit(failed.length ? 1 : 0);
