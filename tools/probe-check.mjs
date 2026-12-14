// Browser check for the class sync probe (public/probe.html): starts the server on a free port,
// measures the clock in headless Chrome, presses the test-start button and checks the lead it saw.
//   node tools/probe-check.mjs
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { launch } from './cdp.mjs';

const OUT = new URL('../docs/shots/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const lines = [];
const log = s => { lines.push(s); console.log(s); };
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const srv = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT: '0', LOGS_DIR: `${OUT}../probe-logs` }, stdio: ['ignore', 'pipe', 'inherit'] });
const PORT = await new Promise((ok, bad) => { srv.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) ok(m[1]); }); setTimeout(() => bad(new Error('no server')), 8000); });
const BASE = `http://127.0.0.1:${PORT}/`;
log(`server ${BASE}  chrome headless`);
const page = await launch({ port: 9335 });
try {
  await page.viewport(1440, 900);
  await page.goto(BASE + 'probe.html');
  const graded = await page.waitFor(`["GOOD","FAIR","POOR"].includes(document.getElementById("grade").textContent)`, 15000);
  check('probe: grades the link after 12 pings', graded);
  const grade = await page.eval('document.getElementById("grade").textContent');
  const rtt = await page.eval('document.getElementById("rtt").textContent');
  const jitter = await page.eval('document.getElementById("jitter").textContent');
  const offset = await page.eval('document.getElementById("offset").textContent');
  check('probe: localhost grades GOOD with numbers shown', grade === 'GOOD' && /^\d+$/.test(rtt) && /^\d/.test(jitter) && /^-?\d+$/.test(offset), `grade=${grade} rtt=${rtt} jitter=${jitter} offset=${offset}`);
  check('probe: message explains what the grade allows in class', await page.eval('/Harmony/.test(document.getElementById("msg").textContent)'));
  await page.shot(`${OUT}probe-1440x900.png`);

  await page.viewport(390, 844);
  await page.sleep(300);
  await page.shot(`${OUT}probe-390x844.png`);
  await page.click('#start');
  const gotLead = await page.waitFor('/ms left before the shared start/.test(document.getElementById("startmsg").textContent)', 5000);
  const startmsg = await page.eval('document.getElementById("startmsg").textContent');
  const m = /(\d+) ms left/.exec(startmsg);
  const lead = m ? +m[1] : NaN;
  check('probe: test start shows the lead received near 2000 ms', gotLead && lead > 1500 && lead <= 2000, `lead=${lead} ms  "${startmsg}"`);
  await page.sleep(300);
  await page.shot(`${OUT}probe-390x844-start.png`);
  check('probe: no browser errors', page.errors.length === 0, page.errors.join(' | '));
} finally {
  await page.close();
  srv.kill();
}
const passed = results.filter(r => r.ok).length;
log(`${passed}/${results.length} checks passed`);
fs.writeFileSync(`${OUT}probe-check.txt`, lines.join('\n') + '\n');
process.exit(passed === results.length ? 0 : 1);
