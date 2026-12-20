// tactus clicks — audible metronome on the shared server clock.
//
// Every device connects to the Chord Crew server websocket as a viewer (same
// ping/pong clock as the class probe), syncs its clock to the server, and when
// any device presses Start the server broadcasts one shared `at` epoch-ms.
// Each device then schedules every click up front through Web Audio at
// AudioContext times converted from that same server grid. iPad Safari needs a
// real tap to unlock AudioContext, so Enable sound is always a button press.
import { connect, clockQuality } from './net.js';

const $ = (id) => document.getElementById(id);
const devEl = $('dev'), toneEl = $('tone'), bpmEl = $('bpm');
const stEl = $('st'), clockEl = $('clock');
const bigEl = $('big'), subEl = $('sub'), pulseEl = $('pulse');
const dots = [...$('dots').children];
const iddevEl = $('iddev'), idtoneEl = $('idtone');
const enableBtn = $('enable'), startBtn = $('start'), stopBtn = $('stop');

const COUNT_IN = 4;
const BARS = 8;                 // fixed on every device so the run length agrees
const FORWARD_MARGIN_MS = 2500; // time between Start press and the count-in
const STORE_KEY = 'tactus.clicks.settings';

const TONES = {
  click: { beat: 1000, accent: 1500, count: 1200, type: 'sine', decay: 0.055 },
  high:  { beat: 1400, accent: 2000, count: 1700, type: 'sine', decay: 0.045 },
  low:   { beat: 620,  accent: 930,  count: 760,  type: 'sine', decay: 0.070 },
  wood:  { beat: 760,  accent: 1140, count: 900,  type: 'triangle', decay: 0.035 },
};

function guessDevice() {
  const ua = navigator.userAgent;
  if (/iPad/i.test(ua)) return 'iPad';
  if (/iPhone|iPod/i.test(ua)) return 'iPhone';
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Macintosh/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'device';
}

function loadSettings() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch { return {}; }
}
function saveSettings() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      dev: devEl.value.trim(), tone: toneEl.value, bpm: bpmEl.value,
    }));
  } catch { /* private mode */ }
}

const saved = loadSettings();
devEl.value = saved.dev || guessDevice();
if (TONES[saved.tone]) toneEl.value = saved.tone;
if (['80', '90', '100'].includes(saved.bpm)) bpmEl.value = saved.bpm;

function renderIdentity() {
  iddevEl.textContent = devEl.value.trim() || guessDevice();
  idtoneEl.textContent = toneEl.value;
}
devEl.addEventListener('input', () => { renderIdentity(); saveSettings(); });
toneEl.addEventListener('change', () => { renderIdentity(); saveSettings(); });
bpmEl.addEventListener('change', saveSettings);
renderIdentity();

// ---- shared clock connection ---------------------------------------------

const wsUrl = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
const net = connect(wsUrl, { viewer: true });
let unlocked = false;
let ac = null;
let synced = false;
let syncing = false;
let visualRun = null;     // { at, beatMs, bars, totalBeats, countIn, offset, startedHere }
let lastSchedule = null;
let pendingStartAt = 0;
const liveSources = new Set();

function setStatus(html) { stEl.innerHTML = html; }

function renderClock(best) {
  const q = clockQuality(best);
  synced = true;
  clockEl.innerHTML = `server clock: rtt <b>${Number.isFinite(best.rtt) ? best.rtt.toFixed(1) : '—'} ms</b>`
    + ` · jitter <b>${Number.isFinite(best.jitter) ? best.jitter.toFixed(1) : '—'} ms</b>`
    + ` · offset <b>${best.offset >= 0 ? '+' : ''}${best.offset.toFixed(1)} ms</b>`
    + ` · <b>${q.grade}</b>`;
  if (!visualRun) setStatus(`connected — ready on <b>${location.host}</b> (${q.grade} link)`);
}

async function syncNow() {
  if (syncing || net.ws.readyState !== 1) return;
  syncing = true;
  try {
    const best = await net.syncClock(12);
    renderClock(best);
  } catch (e) {
    clockEl.textContent = 'clock sync failed: ' + (e && e.message ? e.message : e);
  } finally {
    syncing = false;
  }
}

net.on('open', () => {
  setStatus('connected — measuring the server clock…');
  syncNow();
  // Keep the offset fresh between runs, but never move the clock during a run:
  // the audio is already scheduled against the offset captured at start.
  setInterval(() => { if (!visualRun && !syncing) syncNow(); }, 5000);
});

net.on('close', () => {
  setStatus('disconnected from the server — reopen when it is back');
  startBtn.disabled = true;
  stopBtn.disabled = true;
  clockEl.textContent = '';
});

// ---- AudioContext: must be unlocked by a user gesture on iPad Safari -----

function makeContext() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) throw new Error('Web Audio is not available in this browser');
  if (!ac) ac = new AC({ latencyHint: 'interactive' });
  return ac;
}

function clickAt(tAudio, freq, gain, decay, type) {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, tAudio);
  g.gain.setValueAtTime(0.0001, tAudio);
  g.gain.linearRampToValueAtTime(gain, tAudio + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, tAudio + decay);
  osc.connect(g).connect(ac.destination);
  osc.start(tAudio);
  osc.stop(tAudio + decay + 0.02);
  liveSources.add(osc);
  osc.onended = () => liveSources.delete(osc);
}

async function enableSound() {
  try {
    makeContext();
    if (ac.state !== 'running') await ac.resume();
    if (ac.state !== 'running') {
      setStatus('audio is still suspended — tap Enable sound once more');
      return;
    }
    unlocked = true;
    // a quiet confirmation tick so the user knows the speaker works
    const t = ac.currentTime + 0.04;
    const tone = TONES[toneEl.value] || TONES.click;
    clickAt(t, tone.beat, 0.35, tone.decay, tone.type);
    enableBtn.textContent = 'Sound enabled — tap to test again';
    startBtn.disabled = net.ws.readyState !== 1;
    setStatus(`sound enabled on <b>${iddevEl.textContent}</b> · tone <b>${idtoneEl.textContent}</b> — press Start on any device`);
  } catch (e) {
    setStatus('could not enable sound: ' + (e && e.message ? e.message : e));
  }
}
enableBtn.addEventListener('click', enableSound);

// ---- scheduling ----------------------------------------------------------

function stopAudio() {
  for (const osc of liveSources) {
    try { osc.stop(); } catch { /* already stopped */ }
  }
  liveSources.clear();
}

function stopLocal() {
  stopAudio();
  visualRun = null;
  lastSchedule = null;
  if (window.__clicks) { window.__clicks.run = null; window.__clicks.lastSchedule = null; }
  pulseEl.classList.remove('count-in', 'beat-on');
  bigEl.textContent = '—';
  subEl.textContent = 'ready';
  pulseEl.style.transform = 'scale(1)';
  pulseEl.style.boxShadow = '0 0 0 rgba(105,212,124,0)';
  dots.forEach((d) => d.classList.remove('on'));
  if (net.ws && net.ws.readyState === 1 && synced) {
    startBtn.disabled = !unlocked;
    setStatus('stopped — press Start on any device');
  }
}

function scheduleRun(m, startedHere) {
  if (!unlocked || !ac) {
    setStatus('a start arrived — tap <b>Enable sound</b> first, then Start again');
    bigEl.textContent = 'TAP';
    subEl.textContent = 'enable sound';
    return;
  }
  if (ac.state !== 'running') {
    // No gesture is available in a websocket callback; ask for the tap.
    setStatus('audio is suspended — tap <b>Enable sound</b>, then Start again');
    return;
  }

  const bpm = Math.max(20, Math.min(400, Number(m.bpm) || Number(bpmEl.value) || 90));
  const beatMs = 60000 / bpm;
  const totalBeats = BARS * 4;
  const at = Number(m.at);            // server epoch ms of the first downbeat
  if (!Number.isFinite(at)) return;

  stopAudio();
  const offset = net.offset;           // freeze the clock estimate for this run
  const tone = TONES[toneEl.value] || TONES.click;
  // Anchor server time to AudioContext time once, using a single now() pair.
  const serverBase = Date.now() + offset;
  const audioBase = ac.currentTime;
  const toAudio = (tServer) => audioBase + (tServer - serverBase) / 1000;

  let scheduled = 0, skipped = 0, firstAudio = Infinity, lastAudio = -Infinity;

  // 4-beat count-in, then 8 bars of main beats.
  for (let i = 0; i < COUNT_IN; i++) {
    const tServer = at - (COUNT_IN - i) * beatMs;
    const tA = toAudio(tServer);
    if (tA < audioBase - 0.01) { skipped++; continue; }
    clickAt(tA, tone.count, 0.30, tone.decay, tone.type);
    scheduled++;
    firstAudio = Math.min(firstAudio, tA);
    lastAudio = Math.max(lastAudio, tA);
  }
  for (let k = 0; k < totalBeats; k++) {
    const tServer = at + k * beatMs;
    const tA = toAudio(tServer);
    if (tA < audioBase - 0.01) { skipped++; continue; }
    const accent = k % 4 === 0;
    clickAt(tA, accent ? tone.accent : tone.beat, accent ? 0.55 : 0.38, tone.decay, tone.type);
    scheduled++;
    firstAudio = Math.min(firstAudio, tA);
    lastAudio = Math.max(lastAudio, tA);
  }

  visualRun = { at, beatMs, bars: BARS, totalBeats, countIn: COUNT_IN, offset, bpm, startedHere };
  lastSchedule = {
    at, bpm, beatMs, bars: BARS, scheduled, skipped,
    countIn: COUNT_IN, totalBeats,
    firstClickInMs: Math.round((firstAudio - audioBase) * 1000),
    runLengthMs: Math.round((lastAudio - audioBase) * 1000),
    offset, sender: startedHere ? iddevEl.textContent : 'another device',
    scheduledAt: Date.now(),
  };
  window.__clicks.lastSchedule = lastSchedule;
  window.__clicks.run = visualRun;

  startBtn.disabled = true;
  stopBtn.disabled = false;
  setStatus(`clicks scheduled on <b>${iddevEl.textContent}</b> — ${bpm} bpm · ${BARS} bars · `
    + `count-in in <b>${(firstAudio - audioBase).toFixed(2)} s</b>`
    + (skipped ? ` · ${skipped} missed` : ''));
}

function sendStart() {
  if (!unlocked || !synced) {
    setStatus(unlocked ? 'waiting for clock sync…' : 'tap Enable sound first');
    return;
  }
  if (net.ws.readyState !== 1) { setStatus('not connected'); return; }
  const bpm = Number(bpmEl.value) || 90;
  const beatMs = 60000 / bpm;
  const lead = Math.round(COUNT_IN * beatMs + FORWARD_MARGIN_MS);
  pendingStartAt = Date.now();
  setStatus('start sent — waiting for the server broadcast…');
  net.send({ t: 'start', lead, bpm, bpc: 4, label: 'clicks' });
}
startBtn.addEventListener('click', sendStart);
stopBtn.addEventListener('click', () => {
  if (net.ws.readyState === 1) net.send({ t: 'end' });
  stopLocal();
});

net.on('start', (m) => {
  const startedHere = !!pendingStartAt && Math.abs(Date.now() - pendingStartAt) < 5000;
  pendingStartAt = 0;
  scheduleRun(m, startedHere);
});
net.on('end', () => stopLocal());

// ---- big visual pulse, driven by the same server grid ---------------------

function setDots(activeIndex) {
  dots.forEach((d, i) => d.classList.toggle('on', activeIndex != null && i === activeIndex));
}

function frame() {
  requestAnimationFrame(frame);
  if (!visualRun) return;
  const run = visualRun;
  const now = Date.now() + run.offset; // same frozen server clock as the audio
  const countStart = run.at - run.countIn * run.beatMs;
  const runEnd = run.at + run.totalBeats * run.beatMs;

  if (now < countStart) {
    pulseEl.classList.remove('count-in', 'beat-on');
    const secs = Math.max(0, Math.ceil((countStart - now) / 1000));
    bigEl.textContent = secs > 0 ? `${secs}s` : 'GO';
    subEl.textContent = 'get ready';
    pulseEl.style.transform = 'scale(1)';
    pulseEl.style.boxShadow = '0 0 0 rgba(240,204,56,0)';
    setDots(null);
    return;
  }
  if (now < run.at) {
    const ci = Math.floor((now - countStart) / run.beatMs);
    const phase = ((now - countStart) % run.beatMs) / run.beatMs;
    const left = Math.max(1, run.countIn - ci);
    const env = Math.exp(-phase * 5);
    pulseEl.classList.add('count-in');
    pulseEl.classList.remove('beat-on');
    bigEl.textContent = String(left);
    subEl.textContent = 'count-in';
    pulseEl.style.transform = `scale(${(1 + 0.16 * env).toFixed(3)})`;
    pulseEl.style.boxShadow = `0 0 ${Math.round(10 + 55 * env)}px rgba(240,160,56,${(0.25 + 0.6 * env).toFixed(2)})`;
    setDots(ci % 4);
    return;
  }
  if (now < runEnd) {
    const k = Math.floor((now - run.at) / run.beatMs);
    const phase = ((now - run.at) % run.beatMs) / run.beatMs;
    const env = Math.exp(-phase * 5);
    const inBar = k % 4;
    pulseEl.classList.remove('count-in');
    pulseEl.classList.add('beat-on');
    bigEl.textContent = String(inBar + 1);
    subEl.textContent = `bar ${Math.floor(k / 4) + 1} / ${run.bars}`;
    pulseEl.style.transform = `scale(${(1 + 0.16 * env).toFixed(3)})`;
    const rgb = inBar === 0 ? '240,204,56' : '105,212,124';
    pulseEl.style.boxShadow = `0 0 ${Math.round(10 + 55 * env)}px rgba(${rgb},${(0.25 + 0.6 * env).toFixed(2)})`;
    setDots(inBar);
    return;
  }
  // finished
  pulseEl.classList.remove('count-in', 'beat-on');
  bigEl.textContent = 'DONE';
  subEl.textContent = 'press Start again';
  pulseEl.style.transform = 'scale(1)';
  pulseEl.style.boxShadow = '0 0 0 rgba(105,212,124,0)';
  setDots(null);
  startBtn.disabled = !unlocked || net.ws.readyState !== 1;
  stopBtn.disabled = true;
  visualRun = null;
  window.__clicks.run = null;
  setStatus('run finished — press Start on any device');
}
requestAnimationFrame(frame);

window.__clicks = {
  run: null,
  lastSchedule: null,
  get offset() { return net.offset; },
  get rtt() { return net.rtt; },
  get unlocked() { return unlocked; },
  get audioState() { return ac ? ac.state : 'none'; },
};
