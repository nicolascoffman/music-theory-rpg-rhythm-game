// Browser check for the audible click page (public/clicks.html): starts the server on a free
// port, opens two headless Chrome pages, enables sound on both, presses Start on one and
// checks that both devices schedule the same 4-beat count-in + 8-bar grid from one start time.
//   node tools/clicks-check.mjs
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { launch } from './cdp.mjs';

const OUT = new URL('../docs/shots/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const lines = [];
const log = s => { lines.push(s); console.log(s); };
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const srv = spawn(process.execPath, ['server/server.js'], {
  env: { ...process.env, PORT: '0', LOGS_DIR: `${OUT}../clicks-logs` },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const PORT = await new Promise((ok, bad) => {
  srv.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) ok(m[1]); });
  setTimeout(() => bad(new Error('no server')), 8000);
});
const BASE = `http://127.0.0.1:${PORT}/`;
log(`server ${BASE}  two headless Chrome pages`);

const a = await launch({ port: 9361 });
const b = await launch({ port: 9362 });
try {
  await a.viewport(1280, 900);
  await b.viewport(390, 844);
  await Promise.all([a.goto(BASE + 'clicks.html'), b.goto(BASE + 'clicks.html')]);

  check('clicks: both pages load and connect to the server clock', await Promise.all([
    a.waitFor(`/rtt/.test(document.getElementById("clock").textContent)`, 15000),
    b.waitFor(`/rtt/.test(document.getElementById("clock").textContent)`, 15000),
  ]).then(r => r.every(Boolean)));

  // enable sound on both (the gesture iPad Safari needs)
  await a.click('#enable'); await b.click('#enable');
  const enabled = await Promise.all([
    a.waitFor('window.__clicks && window.__clicks.unlocked && window.__clicks.audioState === "running"', 5000),
    b.waitFor('window.__clicks && window.__clicks.unlocked && window.__clicks.audioState === "running"', 5000),
  ]);
  check('clicks: Enable sound unlocks AudioContext on both pages', enabled.every(Boolean),
    await a.eval('window.__clicks.audioState') + '/' + await b.eval('window.__clicks.audioState'));
  check('clicks: Start is enabled after unlock', await a.eval('!document.getElementById("start").disabled') && await b.eval('!document.getElementById("start").disabled'));

  // press Start on device A only
  await a.click('#start');
  const both = await Promise.all([
    a.waitFor('!!(window.__clicks && window.__clicks.lastSchedule)', 8000),
    b.waitFor('!!(window.__clicks && window.__clicks.lastSchedule)', 8000),
  ]);
  check('clicks: one device Start schedules the grid on both devices', both.every(Boolean));
  const sa = JSON.parse(await a.eval('JSON.stringify(window.__clicks.lastSchedule)'));
  const sb = JSON.parse(await b.eval('JSON.stringify(window.__clicks.lastSchedule)'));
  log(`A ${JSON.stringify(sa)}`);
  log(`B ${JSON.stringify(sb)}`);
  check('clicks: both devices received the exact same server start time', sa.at === sb.at && sa.bpm === sb.bpm && sa.beatMs === sb.beatMs, `at=${sa.at} bpm=${sa.bpm}`);
  check('clicks: 4-beat count-in + 32 main beats = 36 clicks, none missed', sa.scheduled === 36 && sb.scheduled === 36 && sa.skipped === 0 && sb.skipped === 0, `${sa.scheduled}/${sb.scheduled}`);
  check('clicks: sender marks this device as owner, other device as another', sa.sender !== 'another device' && sb.sender === 'another device', `${sa.sender} / ${sb.sender}`);
  check('clicks: run covers count-in + 8 bars', sa.firstClickInMs > 0 && sa.runLengthMs > 20000 && Math.abs(sa.runLengthMs - sb.runLengthMs) <= 1, `${sa.firstClickInMs}..${sa.runLengthMs} ms`);

  // visual pulse during the count-in / run
  await a.sleep(3400);
  const vis = await a.eval('document.getElementById("big").textContent + "|" + document.getElementById("sub").textContent');
  check('clicks: big visual shows count-in or beat position', /\|(count-in|bar \d+ \/ 8)/.test(vis), vis);
  await a.shot(`${OUT}clicks-1280x900.png`);
  await b.shot(`${OUT}clicks-390x844.png`);

  await a.click('#stop');
  const stopped = await Promise.all([
    a.waitFor('!window.__clicks.run', 3000),
    b.waitFor('!window.__clicks.run', 3000),
  ]);
  check('clicks: Stop clears the run on both devices', stopped.every(Boolean));
  check('clicks: no browser errors', a.errors.length === 0 && b.errors.length === 0, [...a.errors, ...b.errors].join(' | '));
} finally {
  await a.close(); await b.close();
  srv.kill();
}
const passed = results.filter(r => r.ok).length;
log(`${passed}/${results.length} checks passed`);
fs.writeFileSync(`${OUT}clicks-check.txt`, lines.join('\n') + '\n');
process.exit(passed === results.length ? 0 : 1);
