// Chord Crew class sync probe: measure this device's link to the class server clock.
// Connects as a viewer (no team, no identity), syncs the clock every 5 s, grades it with
// clockQuality() from net.js, and listens for a shared start to show the 2 s lead it saw.
import { connect, clockQuality } from './net.js';

const $ = id => document.getElementById(id);
const gradeEl = $('grade'), statusEl = $('status'), msgEl = $('msg');
const rttEl = $('rtt'), jitterEl = $('jitter'), offsetEl = $('offset');
const startBtn = $('start'), startMsg = $('startmsg');

const WHAT = {
  good: 'GOOD link: the shared start should land within about 10 ms and a Harmony chord (30 ms spread) is realistic. Run the class server activity — shared start, shared boss and Harmony all make sense.',
  fair: 'FAIR link: the shared start can be off by up to RTT/2 (tens of ms). Shared start and shared boss still work; Harmony (30 ms spread) may miss sometimes. Judge each note on its own laptop — unaffected.',
  poor: 'POOR link: the shared start can be off by more than the Harmony window, so Harmony is unfair and unreliable. Shared boss and local judging still work. Fallback: start "on the clock" (next :00/:10/:20) or play local, no shared boss.',
};

const wsUrl = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
const net = connect(wsUrl, { viewer: true });

function render(best) {
  const q = clockQuality(best);
  gradeEl.textContent = q.grade.toUpperCase();
  gradeEl.className = q.grade;
  rttEl.textContent = Number.isFinite(best.rtt) ? Math.round(best.rtt) : '–';
  jitterEl.textContent = Number.isFinite(best.jitter) ? best.jitter.toFixed(1) : '–';
  offsetEl.textContent = Math.round(best.offset);
  statusEl.textContent = `Connected to ${location.host} — server clock (not Ableton Link)`;
  msgEl.textContent = (q.warn ? q.warn + ' ' : '') + WHAT[q.grade];
}

let syncing = false;
async function syncNow() {
  if (syncing || net.ws.readyState !== 1) return;
  syncing = true;
  try {
    const best = await net.syncClock(12);
    render(best);
  } catch (e) {
    statusEl.textContent = 'Clock sync failed: ' + (e && e.message ? e.message : e);
  } finally {
    syncing = false;
  }
}

net.on('open', () => {
  statusEl.textContent = 'Measuring round trip (12 pings)…';
  syncNow();
  setInterval(syncNow, 5000);
});

net.on('close', () => {
  gradeEl.textContent = 'OFFLINE';
  gradeEl.className = 'poor';
  statusEl.textContent = 'Disconnected from the class server. Local play is unaffected; reload when the server is back.';
  msgEl.textContent = 'No server clock: shared start and team Harmony are not available on this device.';
  startBtn.disabled = true;
});

net.on('start', m => {
  const received = net.serverNow();
  const remaining = Math.round(m.at - received);   // should be ≈2000 ms (the lead) minus one-way delay
  const late = remaining < 0;
  startMsg.textContent = late
    ? `Start time already passed ${-remaining} ms ago on this device's synced clock (offset/jitter problem or very slow link).`
    : `This device saw ${remaining} ms left before the shared start (expected ≈2000 ms). Compare with the other devices: the spread between them is roughly the shared-start unfairness.`;
});

startBtn.addEventListener('click', () => {
  startMsg.textContent = 'Sending test start…';
  net.send({ t: 'start', lead: 2000, bpm: 80, bpc: 4, label: 'probe' });
});
