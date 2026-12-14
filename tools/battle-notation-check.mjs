// Browser check and screenshots for the staff notation panel on the boss-battle play screen (public/index.html).
//   node tools/battle-notation-check.mjs
// Drives a real headless Chrome through tools/cdp.mjs: the panel is on Play and nowhere else, the staff is abcjs SVG
// served from vendor/abcjs.js, the current chord symbol and the three note names match what the game is playing on
// every sample of a run, at least two different chords go by, sharps/flats/minor spell right, the tiers that hide
// the chord hide the notes, and nothing overlaps the highway, boss or controls at 1440x900 and 390x844.
// Saves docs/shots/battle-notation-*.png and docs/shots/battle-notation-check.txt.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { launch } from './cdp.mjs';

const OUT = new URL('../docs/shots/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const lines = [];
const log = s => { lines.push(s); console.log(s); };
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

// What each chord must read as, written out here by hand (not taken from the game), octave 4 root position.
const WANT = {
  C: 'C4 E4 G4', G: 'G4 B4 D5', Am: 'A4 C5 E5', F: 'F4 A4 C5',
  'F#m': 'F#4 A4 C#5', Bb: 'Bb4 D5 F5', Eb7: 'Eb4 G4 Bb4', Gb7b5: 'Gb4 Bb4 C5', B: 'B4 D#5 F#5', Fmaj7: 'F4 A4 C5',
};

const srv = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT: '0', LOGS_DIR: `${OUT}../battle-notation-logs` }, stdio: ['ignore', 'pipe', 'inherit'] });
const PORT = await new Promise((ok, bad) => { srv.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) ok(m[1]); }); setTimeout(() => bad(new Error('no server')), 8000); });
const BASE = `http://127.0.0.1:${PORT}/`;
log(`server ${BASE}  viewports 1440x900 and 390x844  chrome headless  ${new Date().toISOString()}`);
const page = await launch({ port: 9355 });
const shot = async (name, vp, o) => { const f = `battle-notation-${name}-${vp[0]}x${vp[1]}${o?.full ? '-full' : ''}.png`; await page.shot(OUT + f, o); log(`shot  docs/shots/${f}`); };

// One snapshot of the panel and of the game's own big "Now" text, taken in a single evaluate so they are the same frame.
const SNAP = `(() => {
  const w = document.getElementById('notewin'), svg = document.querySelector('#bstaff svg');
  const plain = s => String(s).replace(/♯/g, '#').replace(/♭/g, 'b').trim();
  const nm = h => { const m = /^([_^=]?)([A-Ga-g])$/.exec(h.getAttribute('data-name') || ''); return m ? m[2].toUpperCase() + (m[1] === '^' ? '#' : m[1] === '_' ? 'b' : '') + (m[2] === m[2].toUpperCase() ? 4 : 5) : '?' + h.getAttribute('data-name'); };
  const heads = svg ? [...svg.querySelectorAll('.abcjs-note.abcjs-mm0 path.abcjs-notehead')].sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top) : [];
  return {
    mode: w.dataset.mode, chord: w.dataset.chord, svg: !!svg,
    sym: svg ? plain([...svg.querySelectorAll('text.abcjs-chord.abcjs-mm0')].map(t => t.textContent).join('')) : '',
    ann: svg ? [...svg.querySelectorAll('text.abcjs-annotation.abcjs-mm0')].map(t => t.textContent).join('') : '',
    next: svg ? plain([...svg.querySelectorAll('text.abcjs-chord.abcjs-mm1')].map(t => t.textContent).join('')) : '',
    names: heads.map(nm), roles: heads.map(h => h.dataset.role),
    chips: [...document.querySelectorAll('#bchips .bchip')].map(c => c.dataset.name + ':' + c.dataset.role + (c.classList.contains('me') ? '*' : '')),
    nowc: plain(document.getElementById('nowc').textContent), nowl: document.getElementById('nowl').textContent, tag: document.getElementById('btag').textContent,
    cap: document.getElementById('bcap').textContent,
  };
})()`;
const snap = () => page.eval(SNAP);
const startRun = async ({ bpm, bpc, chords, listen }) => page.eval(`(() => {
  const $ = id => document.getElementById(id), set = (id, v) => { $(id).value = v; $(id).dispatchEvent(new Event('change')); };
  ${chords ? `set('chords', ${JSON.stringify(chords)}); set('key', 'C');` : ''}
  set('bpm', ${bpm}); set('bpc', ${bpc}); $('listen').checked = ${!!listen}; $('listen').dispatchEvent(new Event('change'));
  CC.game.start(); return CC.game.isOn(); })()`);
// Sample for up to maxMs; return the list of distinct snapshots (mode+chord) and per-sample mismatch count against the game's big text.
async function watch(maxMs, until, onNew) {
  const seen = new Map(); let samples = 0, mismatch = [], t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const s = await snap(); samples++;
    const key = s.mode + '|' + s.chord;
    if (s.svg && s.chord && s.sym !== s.nowc) mismatch.push(`${key}: staff ${s.sym} vs game ${s.nowc}`);
    if (s.chord && !seen.has(key)) { seen.set(key, s); if (onNew) await onNew(s, seen); }
    if (until(seen)) break;
    await page.sleep(60);
  }
  return { seen, samples, mismatch };
}
const rects = () => page.eval(`(() => {
  const r = id => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  const out = { vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, panel: r('notewin'), staff: r('bstaff'), chips: r('bchips'), cap: r('bcap') };
  const svg = document.querySelector('#bstaff svg'); if (svg) { const b = svg.getBoundingClientRect(); out.svg = { l: b.left, t: b.top, r: b.right, b: b.bottom }; }
  const now = document.querySelector('#bstaff .bs-now'); out.hl = now ? (b => ({ l: b.left, t: b.top, r: b.right, b: b.bottom }))(now.getBoundingClientRect()) : null;
  const heads = [...document.querySelectorAll('#bstaff .abcjs-note path.abcjs-notehead')].map(h => { const b = h.getBoundingClientRect(); return { m: h.closest('.abcjs-note').classList.contains('abcjs-mm0') ? 0 : 1, cx: (b.left + b.right) / 2, cy: (b.top + b.bottom) / 2 }; });
  out.heads = heads;
  out.others = Object.fromEntries(['hw', 'scn', 'kb', 'go', 'boss', 'nowc', 'nextc', 'form', 'hpb'].map(k => [k, r(k)]));
  out.chipsOverflow = document.getElementById('bchips').scrollWidth > document.getElementById('bchips').clientWidth + 1;
  out.mm1Opacity = (e => e ? getComputedStyle(e).opacity : null)(document.querySelector('#bstaff .abcjs-mm1'));
  return out; })()`);
const overlap = (a, b) => a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

try {
  // ---------- the panel lives on Play only ----------
  await page.viewport(1440, 900);
  await page.goto(BASE);
  const abcRes = await page.eval(`performance.getEntriesByType('resource').filter(r => /abcjs/.test(r.name)).map(r => r.name)`);
  check('engine: abcjs is loaded from this site (vendor/abcjs.js), not a CDN', abcRes.length === 1 && abcRes[0] === BASE + 'vendor/abcjs.js', abcRes.join(','));
  check('engine: abcjs 6.4.4 basic', /6\.4\.4/.test(await page.eval('ABCJS.signature')), await page.eval('ABCJS.signature'));
  check('map: the notation panel is not shown on the map', await page.eval(`document.getElementById('notewin').offsetParent === null`));
  await page.click('.tabs button[data-view="teams"]'); await page.sleep(200);
  check('teams: the notation panel is not shown on Teams', await page.eval(`document.getElementById('notewin').offsetParent === null`));

  // ---------- idle on floor 1: the first chord, C ----------
  await page.eval(`CC.game.pick(0, 0); CC.ui.show('play'); 1`);
  await page.waitFor(`document.querySelector('#bstaff svg') !== null`, 8000);
  await page.sleep(300);
  let s = await snap();
  check('idle: staff is an abcjs SVG (clef, five staff lines, noteheads, a ledger line for C4)',
    await page.eval(`(() => { const v = document.querySelector('#bstaff svg'); return !!v && !!v.querySelector('.abcjs-staff') && !!v.querySelector('.abcjs-clef') && v.querySelectorAll('.abcjs-note path.abcjs-notehead').length === 6 && !!v.querySelector('.abcjs-ledger') && v.querySelectorAll('.abcjs-staff').length >= 1 && /^1|G/.test(v.querySelector('.abcjs-clef path').getAttribute('data-name') || 'G'); })()`));
  check('idle: current chord symbol is C and the three heads read C4 E4 G4 (root, third, fifth)',
    s.sym === 'C' && s.names.join(' ') === 'C4 E4 G4' && s.roles.join(' ') === 'root third fifth', JSON.stringify({ sym: s.sym, names: s.names, roles: s.roles }));
  check('idle: name chips and caption say C4 root, E4 third, G4 fifth', s.chips.join(' ') === 'C4:root* E4:third G4:fifth' && /C4 – E4 – G4/.test(s.cap), s.chips.join(' ') + ' | ' + s.cap);
  check('idle: the next chord, G, is in the window and the game says C is first', s.next === 'G' && s.nowc === 'C' && s.mode === 'idle', `next=${s.next} nowc=${s.nowc} mode=${s.mode}`);
  await shot('idle', [1440, 900]);

  // ---------- a run on floor 1 at 1440x900: boss plays the loop (listen), then the party plays ----------
  check('run: started (floor 1 Novice, 200 bpm so chords change every 1.2 s)', await startRun({ bpm: 200, bpc: 4, listen: true }));
  let shotNow = false;
  const run1 = await watch(26000, seen => [...seen.keys()].some(k => k.startsWith('now|')) && [...seen.values()].filter(v => v.mode === 'now').length >= 3 && [...seen.values()].filter(v => v.mode === 'listen').length >= 3, async (st, seen) => {
    if (st.mode === 'now' && !shotNow && st.chord === 'G') { shotNow = true; await page.sleep(150); await shot('run-now', [1440, 900]); }
  });
  const modes = [...run1.seen.values()].map(v => `${v.mode}:${v.chord}[${v.names.join(' ')}]`);
  log(`run: ${run1.samples} samples; panel states seen: ${modes.join(', ')}`);
  const distinct = new Set([...run1.seen.values()].map(v => v.chord));
  check('run: at least two different chords were shown as the current chord', distinct.size >= 2, [...distinct].join(', '));
  check('run: the first loop is shown as "Listen" and the party loop as "Now"', [...run1.seen.values()].some(v => v.mode === 'listen') && [...run1.seen.values()].some(v => v.mode === 'now'));
  check('run: the panel chord symbol matched the game\'s own big "Now" text on every sample', run1.mismatch.length === 0, `${run1.samples} samples, ${run1.mismatch.length} mismatches ${run1.mismatch.slice(0, 3).join(' ; ')}`);
  const bad1 = [...run1.seen.values()].filter(v => WANT[v.chord] && v.names.join(' ') !== WANT[v.chord]);
  const checked1 = [...run1.seen.values()].filter(v => WANT[v.chord]);
  check('run: every chord seen reads the hand-written spelling', checked1.length >= 2 && bad1.length === 0, checked1.map(v => `${v.chord}=${v.names.join(' ')}`).join(', '));
  check('run: the first chord of the window is always the current one (symbol in bar 1, next chord in bar 2)', [...run1.seen.values()].every(v => v.sym === v.chord && v.next && v.next !== ''));
  let rr = await rects();
  const cur0 = rr.heads.filter(h => h.m === 0), cur1 = rr.heads.filter(h => h.m === 1);
  check('run: current chord is unmistakable: gold highlight holds its 3 heads and none of the next chord\'s; next chord is faded',
    rr.hl && cur0.length === 3 && cur0.every(h => h.cx > rr.hl.l && h.cx < rr.hl.r && h.cy > rr.hl.t && h.cy < rr.hl.b) && cur1.length === 3 && cur1.every(h => h.cx > rr.hl.r) && +rr.mm1Opacity < 1, `opacity of next bar ${rr.mm1Opacity}`);
  await page.eval('CC.game.stop(); 1');

  // ---------- layout at 1440x900 ----------
  await page.eval(`CC.game.pick(0, 0); CC.ui.show('play'); 1`); await page.sleep(400); rr = await rects();
  const names = Object.keys(rr.others).filter(k => overlap(rr.panel, rr.others[k]));
  check('layout 1440x900: the panel overlaps nothing (highway, boss scene, keyboard, Start, Now/Next, form)', rr.panel && names.length === 0, `panel ${Math.round(rr.panel.l)},${Math.round(rr.panel.t)} ${Math.round(rr.panel.w)}x${Math.round(rr.panel.h)}; overlaps: ${names.join(',') || 'none'}`);
  check('layout 1440x900: no horizontal scroll, panel on screen, staff inside the panel, chips do not overflow', rr.sw <= rr.vw && rr.panel.l >= 0 && rr.panel.r <= rr.vw && rr.svg.l >= rr.staff.l - 1 && rr.svg.r <= rr.staff.r + 1 && !rr.chipsOverflow, `scrollWidth ${rr.sw}/${rr.vw}`);
  check('layout 1440x900: the panel is on the first screen (no scrolling) beside the boss and highway', rr.panel.b <= rr.vh && rr.panel.t >= 0, `top ${Math.round(rr.panel.t)} bottom ${Math.round(rr.panel.b)} of ${rr.vh}`);

  // ---------- sharps, flats, minor, a 7th with a flat five: a custom 6-chord chart ----------
  const CUSTOM = 'Am F#m Bb Eb7 Gb7b5 B';
  check('chart: custom chords started (Am F#m Bb Eb7 Gb7b5 B)', await startRun({ bpm: 220, bpc: 2, chords: CUSTOM, listen: false }));
  let flatShot = false, sharpShot = false;
  const run2 = await watch(20000, seen => CUSTOM.split(' ').every(c => [...seen.values()].some(v => v.chord === c)), async st => {
    if (st.chord === 'F#m' && !sharpShot) { sharpShot = true; await page.sleep(60); await shot('sharps', [1440, 900]); }
    if (st.chord === 'Gb7b5' && !flatShot) { flatShot = true; await page.sleep(60); await shot('flats', [1440, 900]); }
  });
  const got2 = CUSTOM.split(' ').map(c => { const v = [...run2.seen.values()].find(x => x.chord === c); return `${c}=${v ? v.names.join(' ') : 'not seen'}`; });
  log('chart: ' + got2.join(', '));
  check('chart: all six chords were shown, each reading the hand-written spelling', CUSTOM.split(' ').every(c => { const v = [...run2.seen.values()].find(x => x.chord === c); return v && v.names.join(' ') === WANT[c]; }));
  check('chart: sharps, flats, minor and the 7th-flat-5 chord match the game\'s big text on every sample', run2.mismatch.length === 0, `${run2.samples} samples, ${run2.mismatch.length} mismatches ${run2.mismatch.slice(0, 3).join(' ; ')}`);
  await page.eval('CC.game.stop(); 1');

  // ---------- 390x844: layout, then a run ----------
  await page.viewport(390, 844); await page.eval(`CC.game.pick(0, 0); CC.ui.show('play'); 1`); await page.sleep(500);
  rr = await rects();
  const names2 = Object.keys(rr.others).filter(k => overlap(rr.panel, rr.others[k]));
  check('layout 390x844: the panel overlaps nothing (highway, boss scene, keyboard, Start, Now/Next, form)', names2.length === 0, `panel ${Math.round(rr.panel.l)},${Math.round(rr.panel.t + (await page.eval('scrollY')))} ${Math.round(rr.panel.w)}x${Math.round(rr.panel.h)} (page coords); overlaps: ${names2.join(',') || 'none'}`);
  check('layout 390x844: no horizontal scroll, panel within the width, staff inside the panel, chips do not overflow', rr.sw <= 390 && rr.panel.l >= 0 && rr.panel.r <= 390 && rr.svg.l >= rr.staff.l - 1 && rr.svg.r <= rr.staff.r + 1 && !rr.chipsOverflow, `scrollWidth ${rr.sw}/390`);
  const sy = await page.eval('scrollY');
  const hwBottom = rr.others.hw.b + sy, panelTop = rr.panel.t + sy;
  check('layout 390x844: staff sits directly under the chord highway (reading order: boss, now, highway, staff, keyboard)', Math.abs(panelTop - hwBottom) < 40 && rr.others.kb.t > rr.panel.b - 1, `highway bottom ${Math.round(hwBottom)} staff top ${Math.round(panelTop)} keyboard top ${Math.round(rr.others.kb.t + sy)}`);
  await shot('idle', [390, 844]); await page.shot(`${OUT}battle-notation-idle-390x844-full.png`, { full: true }); log('shot  docs/shots/battle-notation-idle-390x844-full.png');
  check('run 390x844: started', await startRun({ bpm: 200, bpc: 4, listen: false }));
  let shot390 = false;
  const run3 = await watch(14000, seen => [...seen.values()].filter(v => v.mode === 'now').length >= 3, async st => {
    if (st.mode === 'now' && st.chord === 'G' && !shot390) { shot390 = true; await page.eval(`(() => { const h = document.getElementById('hw').getBoundingClientRect(); scrollTo(0, h.top + scrollY - 70); })()`); await page.sleep(120); await shot('run-now', [390, 844]); await page.shot(`${OUT}battle-notation-run-now-390x844-full.png`, { full: true }); log('shot  docs/shots/battle-notation-run-now-390x844-full.png'); }
  });
  const d3 = new Set([...run3.seen.values()].filter(v => v.mode === 'now').map(v => v.chord));
  check('run 390x844: at least two different chords shown as Now, symbol matching the game on every sample', d3.size >= 2 && run3.mismatch.length === 0, `${[...d3].join(', ')}; ${run3.samples} samples, ${run3.mismatch.length} mismatches`);
  const rr3 = await rects();
  check('run 390x844: still fits, highlight holds the current chord only', rr3.sw <= 390 && rr3.hl && rr3.heads.filter(h => h.m === 0).every(h => h.cx > rr3.hl.l && h.cx < rr3.hl.r) && rr3.heads.filter(h => h.m === 1).every(h => h.cx > rr3.hl.r));
  await page.eval('CC.game.stop(); 1');

  // ---------- tiers that hide the chord hide the notes ----------
  await page.viewport(1440, 900);
  await page.eval(`CC.game.pick(0, 2); CC.ui.show('play'); 1`); await page.sleep(400);
  s = await snap();
  check('Master tier (Roman numerals): staff shows the numeral I, no letter names, no chord symbol', s.svg && s.ann === 'I' && s.sym === '' && s.chips.every(c => c.startsWith(':')) && s.names.length === 3, JSON.stringify({ ann: s.ann, sym: s.sym, chips: s.chips }));
  await page.eval(`(() => { const d = document.getElementById('disp'); d.value = 'ear'; d.dispatchEvent(new Event('change')); })()`); await page.sleep(300);
  s = await snap();
  check('Play-from-memory (ear): the staff is hidden and says so', !s.svg && s.mode === 'hidden' && /memory/.test(s.cap), s.cap);
  await page.eval(`CC.game.pick(0, 0); 1`); await page.sleep(300);
  s = await snap();
  check('Novice again: the staff is back with C4 E4 G4', s.svg && s.names.join(' ') === 'C4 E4 G4');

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
fs.writeFileSync(`${OUT}battle-notation-check.txt`, lines.join('\n') + '\n');
process.exit(failed.length ? 1 : 0);
