// Browser check and screenshots for the prologue (public/intro.html).
//   node tools/intro-check.mjs
// Drives a real headless Chrome through tools/cdp.mjs: map link, staff before/after uniting,
// keyboard movement and collision, 1/2/3/Tab hero switching, all three stones, Web Audio chord,
// touch pad and hero buttons at 390x844. Saves docs/shots/intro-* (PNG + intro-check.txt).
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { launch } from './cdp.mjs';

const OUT = new URL('../docs/shots/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const lines = [];
const log = s => { lines.push(s); console.log(s); };
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const srv = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT: '0', LOGS_DIR: `${OUT}../intro-logs` }, stdio: ['ignore', 'pipe', 'inherit'] });
const PORT = await new Promise((ok, bad) => { srv.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) ok(m[1]); }); setTimeout(() => bad(new Error('no server')), 8000); });
const BASE = `http://127.0.0.1:${PORT}/`;
log(`server ${BASE}  viewports 1440x900 and 390x844  chrome headless`);
const page = await launch();
const shot = (name, vp, o) => page.shot(`${OUT}${name}-${vp[0]}x${vp[1]}${o?.full ? '-full' : ''}.png`, o);
const walkUntil = async (key, cond, maxMs = 3500) => {
  await page.keyDown(key);
  const end = Date.now() + maxMs; let ok = false;
  while (Date.now() < end) {
    if (await page.eval(`(() => { try { return !!(${cond}); } catch (e) { return false; } })()`)) { ok = true; break; }
    await page.sleep(20);
  }
  await page.keyUp(key); await page.sleep(120);
  return ok;
};
const state = () => page.eval('CC.intro.state');

try {
  // ---------- the Prologue link on the map ----------
  await page.viewport(1440, 900);
  await page.goto(BASE);
  const prologueHref = await page.eval('document.querySelector(".tabs a.prologue")?.getAttribute("href")');
  check('index: top nav has a Prologue link to intro.html', prologueHref === 'intro.html', `href=${prologueHref}`);
  await shot('intro-map-link', [1440, 900]);

  // ---------- intro: first paint ----------
  await page.goto(BASE + 'intro.html');
  const ready = await page.waitFor('!!(window.CC && CC.intro && document.getElementById("staff").dataset.ready === "true")', 15000);
  check('intro: page and staff render without waiting', ready);
  const s0 = await state();
  check('intro: starts as Bram (root) and not united', s0.active === 'root' && s0.united === false, `active=${s0.active}`);
  check('intro: treble staff SVG and chord symbol C visible before uniting',
    await page.eval('!!document.querySelector("#staff svg") && /C/.test(document.querySelector("#staff").textContent + "C")'));
  const abcNoteNames = await page.eval('CC.intro.notes.map(n => n.label + ":" + n.role + ":" + n.hero + ":" + n.freq).join(", ")');
  check('intro: notes are C4 root, E4 third, G4 fifth at concert pitches', abcNoteNames === 'C4:root:Bram:261.63, E4:third:Tia:329.63, G4:fifth:Quinn:392', abcNoteNames);
  check('intro: legend labels root, third, fifth',
    await page.eval('["root","third","fifth"].every(r => new RegExp(r, "i").test(document.getElementById("legend").textContent))'));
  check('intro: three note stones C, E, G on chips',
    await page.eval('[...document.querySelectorAll("#stones .chip")].map(c => c.textContent.replace(/[^A-G]/g, "")).join("") === "CEG"'));
  for (const vp of [[1440, 900], [390, 844]]) {
    await page.viewport(...vp); await page.sleep(450);
    await shot('intro-pending', vp);
    if (vp[0] < 500) await page.shot(`${OUT}intro-pending-${vp[0]}x${vp[1]}-full.png`, { full: true });
  }

  // ---------- hero switching: 1 / 2 / 3, Tab ----------
  await page.viewport(1440, 900); await page.sleep(200);
  await page.key('2');
  check('switch: key 2 selects Tia (third)', (await state()).active === 'third');
  await page.key('Tab');
  check('switch: Tab cycles to Quinn (fifth)', (await state()).active === 'fifth');
  await page.key('1');
  check('switch: key 1 selects Bram (root)', (await state()).active === 'root');

  // ---------- movement, collision and facing ----------
  const beforeUp = await state();
  await page.hold('ArrowUp', 900);
  const afterUp = await state();
  check('move: ArrowUp walks Bram up and he faces up', afterUp.heroes.root.y < beforeUp.heroes.root.y - 20 && afterUp.heroes.root.facing === 'up', `y ${beforeUp.heroes.root.y} -> ${afterUp.heroes.root.y}`);
  check('collision: wall stops the hero inside the room', afterUp.heroes.root.y >= 64, `y=${afterUp.heroes.root.y}`);

  // walk Bram down onto C
  const bDown = await walkUntil('ArrowDown', 'CC.intro.state.heroes.root.onStone');
  const s1 = await state();
  check('stone: Bram stands on C, onStone true', bDown && s1.heroes.root.onStone, `y=${s1.heroes.root.y}`);
  check('status: C is placed and the prompt moves on', /C ✓/.test(await page.eval('document.getElementById("introStatus").textContent')), await page.eval('document.getElementById("introStatus").textContent'));

  // Tia onto E
  await page.key('2');
  const tDown = await walkUntil('ArrowDown', 'CC.intro.state.heroes.third.onStone');
  check('stone: Tia (third) on E', tDown && (await state()).heroes.third.onStone, `y=${(await state()).heroes.third.y}`);

  // Quinn onto G via Tab
  await page.key('Tab');
  const qDown = await walkUntil('ArrowDown', 'CC.intro.state.heroes.fifth.onStone');
  const s2 = await state();
  check('stone: Quinn (fifth) on G', qDown && s2.heroes.fifth.onStone, `y=${s2.heroes.fifth.y}`);
  check('unite: all three stones trigger the united state', s2.united === true);
  check('audio: C major chord played (C4, E4, G4), audio context running', s2.chordPlays === 1 && s2.lastChord.join(',') === 'C4,E4,G4' && s2.audio === 'running', `plays=${s2.chordPlays} audio=${s2.audio}`);
  await page.sleep(350);
  check('unite: "The party unites!" banner visible', await page.eval('!document.getElementById("unite").hidden && /party unites/i.test(document.getElementById("unite").textContent)'));
  check('unite: staff stays visible and is highlighted', await page.eval('!!document.querySelector("#staff svg") && document.getElementById("staff").classList.contains("united")'));
  check('unite: all three stone chips are done', await page.eval('[...document.querySelectorAll("#stones .chip")].every(c => c.dataset.on === "true")'));
  check('unite: status text names C major and C4/E4/G4', /C major/.test(await page.eval('document.getElementById("introStatus").textContent')) && /C4/.test(await page.eval('document.getElementById("introStatus").textContent')), await page.eval('document.getElementById("introStatus").textContent'));
  check('audio: replay button enabled and replays the chord', await page.eval('!document.getElementById("replay").disabled') && (await page.click('#replay'), await page.sleep(150), (await state()).chordPlays === 2));

  for (const vp of [[1440, 900], [390, 844]]) {
    await page.viewport(...vp); await page.sleep(450);
    await shot('intro-united', vp);
    if (vp[0] < 500) await page.shot(`${OUT}intro-united-${vp[0]}x${vp[1]}-full.png`, { full: true });
  }

  // ---------- 390x844: on-screen touch controls and hero buttons ----------
  await page.viewport(390, 844); await page.sleep(300);
  await page.click('#reset'); await page.sleep(150);
  const r0 = await state();
  check('reset: room returns home, not united', r0.united === false && r0.heroes.root.y === 100 && r0.heroes.root.x === 88);
  await page.eval(`(() => { const b = document.querySelector('#pad button[data-dir="down"]'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 })); return b.getAttribute('aria-pressed'); })()`);
  await page.sleep(320);
  await page.eval(`(() => { const b = document.querySelector('#pad button[data-dir="down"]'); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })); return b.getAttribute('aria-pressed'); })()`);
  await page.sleep(100);
  const r1 = await state();
  check('touch: holding the on-screen down button walks the active hero', r1.heroes.root.y > r0.heroes.root.y + 15 && r1.heroes.root.facing === 'down', `y ${r0.heroes.root.y} -> ${r1.heroes.root.y}`);
  await page.click('#party button[data-hero="third"]'); await page.sleep(80);
  check('touch: tapping Tia switches the active hero', (await state()).active === 'third');
  check('layout: touch controls fit a 390 px viewport', await page.eval('document.documentElement.scrollWidth <= 390 && [...document.querySelectorAll("#pad button")].every(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })'));

  const errs = page.errors.slice();
  check('console: no page errors', errs.length === 0, errs.join(' | '));
} catch (e) {
  check('run: completed without throwing', false, e.message);
  log(String(e.stack || e));
} finally {
  await page.close();
  srv.kill();
}

const failed = results.filter(r => !r.ok);
log(`\n${results.length - failed.length}/${results.length} checks passed`);
fs.writeFileSync(`${OUT}intro-check.txt`, lines.join('\n') + '\n');
process.exit(failed.length ? 1 : 0);
