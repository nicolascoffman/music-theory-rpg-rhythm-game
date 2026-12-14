// A tiny Chrome DevTools driver (Node 22+, no dependencies): launch headless Chrome, load a page, run script in it,
// press keys, take screenshots. Used by tools/shots.mjs; nothing in the game depends on it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const CHROME = process.env.CHROME || ['/usr/sbin/google-chrome-stable', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/sbin/chromium'].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const VK = {
  ArrowUp: { code: 'ArrowUp', vk: 38 }, ArrowDown: { code: 'ArrowDown', vk: 40 },
  ArrowLeft: { code: 'ArrowLeft', vk: 37 }, ArrowRight: { code: 'ArrowRight', vk: 39 },
  Tab: { code: 'Tab', vk: 9 }, '1': { code: 'Digit1', vk: 49 }, '2': { code: 'Digit2', vk: 50 }, '3': { code: 'Digit3', vk: 51 },
};

export async function launch({ port = 9333 } = {}) {
  const dir = fs.mkdtempSync('/tmp/cc-chrome-');
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  let list; for (let i = 0; i < 50 && !list; i++) { await sleep(150); try { list = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); } catch (e) { /* not up yet */ } }
  if (!list) throw new Error('Chrome did not start');
  const ws = new WebSocket(list.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  let id = 0; const wait = new Map(), errors = [];
  ws.addEventListener('message', m => {
    const d = JSON.parse(m.data);
    if (d.id && wait.has(d.id)) { const [ok, bad] = wait.get(d.id); wait.delete(d.id); d.error ? bad(new Error(d.error.message)) : ok(d.result); return; }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map(a => a.value ?? a.description).join(' '));
  });
  const send = (method, params = {}) => new Promise((ok, bad) => { const i = ++id; wait.set(i, [ok, bad]); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.enable'); await send('Runtime.enable');
  const page = {
    errors,
    async viewport(width, height) { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 }); },
    async goto(url) { await send('Page.navigate', { url }); await sleep(400); for (let i = 0; i < 60; i++) { if (await page.eval('document.readyState') === 'complete') break; await sleep(100); } await page.eval('document.fonts.ready.then(()=>1)'); await sleep(300); },
    async eval(expr) { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; },
    async click(sel) { const ok = await page.eval(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.dispatchEvent(new MouseEvent('click',{bubbles:true}));return true})()`); if (!ok) throw new Error('no element ' + sel); },
    async key(key) { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, text: type === 'keyDown' && key.length === 1 ? key : undefined }); },
    async keyDown(key) { const code = VK[key]?.code || key, vk = VK[key]?.vk; await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, text: key.length === 1 ? key : undefined }); },
    async keyUp(key) { const code = VK[key]?.code || key, vk = VK[key]?.vk; await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); },
    async hold(key, ms) { await page.keyDown(key); await sleep(ms); await page.keyUp(key); },
    async shot(file, { full = false } = {}) { const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); return file; },
    async waitFor(expr, ms = 30000) { const end = Date.now() + ms; while (Date.now() < end) { if (await page.eval(expr)) return true; await sleep(250); } return false; },
    send,
    sleep,
    async close() { try { await send('Browser.close'); } catch (e) { /* gone */ } ws.close(); proc.kill(); },
  };
  return page;
}
