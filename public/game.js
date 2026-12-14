// The game: settings, chiptune audio, judging, the chord highway, the scene, riddle doors and the end screen.
// Judging is local to this laptop. The map, teams and grading live in ui.js; the rules they share are in worldmap.js,
// teams.js and assessment.js. Exposes globalThis.CC.game for ui.js.
(() => {
const CC = globalThis.CC, $ = id => document.getElementById(id);
const { chord, roman, PCN } = CC.theory;
const { PRE, TIERS, FLOORS, STAGES, QUIZ, REFL, FORM, floorOf, norm } = CC.content;
const WM = CC.worldmap, AS = CC.assessment, TM = CC.teams, ART = CC.art, P = ART.PAL;
const KEYS = 'awsedftgyhujk';
const ROLES = { root: { n: 'root', c: ART.ROLE.root, i: 0 }, third: { n: 'third', c: ART.ROLE.third, i: 1 }, fifth: { n: 'fifth', c: ART.ROLE.fifth, i: 2 }, all: { n: 'whole chord', c: ART.ROLE.all } };
const WIN = { wide: .15, normal: .11, tight: .07 };
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const hooks = CC.hooks = { press: null, keys: null };

// ---------- settings and the team database ----------
const S = { riddles: true, tier: 0, unlock: false, preset: 0, key: 'C', chords: 'C G Am F', bpm: 80, bpc: 4, loops: 4, disp: 'notes', win: 'normal', sync: 'now', listen: true, bots: false, drums: true, calib: 0, role: 'root', crt: true, seat: 0 };
try { Object.assign(S, JSON.parse(localStorage.getItem('chordcrew.v1') || '{}')); } catch (e) { /* first run */ }
if (!ROLES[S.role]) S.role = 'root'; if (!PRE[S.preset]) S.preset = 0;
const save = () => { try { localStorage.setItem('chordcrew.v1', JSON.stringify(S)); } catch (e) { /* private mode */ } };
const db = TM.load(localStorage), team = () => TM.current(db), saveDb = () => TM.save(localStorage, db);
const wctx = () => ({ ...team().state, unlock: !!S.unlock });
const curFloor = () => floorOf(S.chords, S.key);
const stageId = () => { const f = curFloor(); if (f >= 0) return PRE[FLOORS[f].p].id; const i = PRE.findIndex(p => p.c && norm(p.c) === norm(S.chords) && p.k === S.key.trim()); return i >= 0 ? PRE[i].id : 'mimic'; };
const roleNow = () => S.role;

$('preset').innerHTML = PRE.map((p, i) => `<option value="${i}">${esc(p.n)}</option>`).join('');
const F = ['preset', 'key', 'chords', 'bpm', 'bpc', 'loops', 'disp', 'win', 'sync', 'calib'], C = ['listen', 'bots', 'drums', 'unlock', 'riddles', 'crt'];
function toUI() { F.forEach(f => $(f).value = S[f]); C.forEach(f => $(f).checked = S[f]); $('role-' + S.role).checked = true; paint(); }
function fromUI() {
  F.forEach(f => S[f] = $(f).value); C.forEach(f => S[f] = $(f).checked);
  S.bpm = Math.min(220, Math.max(40, +S.bpm || 80)); S.bpc = +S.bpc; S.loops = Math.min(12, Math.max(1, +S.loops || 4)); S.calib = +S.calib || 0; S.preset = +S.preset;
  save(); paint(); prev = null; scBeat(); if (!G.on && !$('end').classList.contains('show')) scIdle(); if (CC.ui) CC.ui.refresh();
}
function paint() { document.documentElement.style.setProperty('--rc', ROLES[S.role].c); document.body.classList.toggle('nocrt', !S.crt); drawKeys(); scRole(); }
$('preset').addEventListener('change', () => { const p = PRE[+$('preset').value]; if (p.c) { $('chords').value = p.c; $('key').value = p.k; } fromUI(); });
F.filter(f => f !== 'preset').forEach(f => $(f).addEventListener('change', fromUI));
C.forEach(f => $(f).addEventListener('change', fromUI));
function setRole(r) { S.role = r; save(); $('role-' + r).checked = true; paint(); prev = null; powerUI(); }
document.querySelectorAll('input[name=role]').forEach(r => r.addEventListener('change', () => setRole(r.value)));
const GIANT = { centers: ['B', 'G', 'Eb'], keyOf: { B: 0, 'F#': 0, 'C#m': 0, G: 1, D: 1, Am: 1, Eb: 2, Bb: 2, Fm: 2 } };
function parsed() {
  const syms = S.chords.trim().split(/[\s,|]+/).filter(Boolean), out = [], bad = [];
  syms.forEach(s => { const c = chord(s); c ? out.push(c) : bad.push(s); });
  if (!chord(S.key || 'C')) bad.push('key ' + S.key);
  $('err').textContent = bad.length ? 'Not understood: ' + bad.join(', ') : (!out.length ? 'Type at least one chord.' : '');
  const g = stageId() === 'giant';
  out.forEach(c => { const ci = g && GIANT.keyOf[c.sym]; c.rom = g && ci != null ? GIANT.centers[ci] + ':' + roman(c, GIANT.centers[ci]) : roman(c, S.key); });
  return bad.length || !out.length ? null : out;
}

// ---------- chiptune audio ----------
let ac, master, nb;
function audio() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    const comp = ac.createDynamicsCompressor(); master = ac.createGain(); master.gain.value = .7; master.connect(comp); comp.connect(ac.destination);
    nb = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
const mtof = m => 440 * 2 ** ((m - 69) / 12);
function tone(m, t, dur, vol) {
  const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
  o.type = m < 57 ? 'triangle' : 'square'; o.frequency.value = mtof(m); f.type = 'lowpass'; f.frequency.value = m < 57 ? 6000 : 3400;
  o.connect(f); f.connect(g); g.connect(master);
  const v = m < 57 ? vol * 1.6 : vol * .5, hold = Math.max(.2, dur - .04);
  g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v * .7, t + .06); g.gain.setValueAtTime(v * .7, t + hold); g.gain.linearRampToValueAtTime(0, t + hold + .04);
  o.start(t); o.stop(t + hold + .06);
}
function osc(t, f0, f1, dur, vol, type = 'square') { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur * .5); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .02); }
function noise(t, dur, type, fr, vol) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; f.type = type; f.frequency.value = fr; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + .02); }
const kick = t => osc(t, 180, 40, .2, .9, 'triangle'), snare = t => noise(t, .14, 'highpass', 1200, .5), hat = (t, v) => noise(t, .03, 'highpass', 8000, v), click = (t, hi) => osc(t, hi ? 1760 : 880, 0, .05, .25);
const voice = (p, i) => (i === 0 ? 48 : 60) + p.pc;

// ---------- the scene ----------
const scene = new CC.Scene($('scn'));
const SC = { groove: 0, swell: 0, cresc: 0, pow: 0, power: false, pre: 0, hp: 100, dmg: 10, dead: false, cur: null, line: 0, typing: 0, hits: 0, id: 'hydra' };
const SECS = FORM.rows.flatMap(([s, n]) => Array(n).fill(s));
// One head per chord (up to six). Giant Steps has one per key centre; Garota one per section, A and B.
function headsFor(chs) {
  const id = stageId(), syms = [...new Set((chs || []).map(c => c.sym))];
  if (id === 'giant') return { labels: GIANT.centers, of: e => GIANT.keyOf[e.c.sym] ?? 0 };
  if (id === 'garota') return { labels: ['A', 'B'], of: e => SECS[e.i] === 'B' ? 1 : 0 };
  const n = Math.max(1, Math.min(6, syms.length)), idx = Object.fromEntries(syms.map((s, k) => [s, k < n ? k : k % n]));
  return { labels: syms.slice(0, n).map(s => S.disp === 'ear' ? '' : S.disp === 'roman' ? chs.find(c => c.sym === s).rom : s), of: e => idx[e.c.sym] ?? 0 };
}
let HEAD = { labels: [], of: () => 0 };
function buildBoss() {
  const chs = parsed(); HEAD = headsFor(chs); SC.id = stageId();
  scene.setup(SC.id, SC.id, HEAD.labels); scene.setMe(S.role === 'all' ? ['root', 'third', 'fifth'] : [S.role]);
  $('bn').textContent = STAGES[SC.id].n; $('scn').setAttribute('aria-label', `The party faces ${STAGES[SC.id].n} in ${STAGES[SC.id].place}`);
  document.documentElement.style.setProperty('--bc', P.gold[3]); SC.cur = null; setHP(SC.hp);
  drawForm(chs);
}
const setHP = v => { SC.hp = Math.max(0, v); $('hpb').style.width = SC.hp + '%'; };
let bT = {};
function bark(who, t, ms = 1700) { const el = $(who === 'boss' ? 'bb' : 'hb'); el.textContent = t; el.classList.add('show'); clearTimeout(bT[who]); bT[who] = setTimeout(() => el.classList.remove('show'), ms); }
function attack(role, e) { scene.hop(role); const h = e.h; if (RM.matches || SC.dead) { scene.ow(h); return; } scene.fire(role, h, () => scene.ow(h)); }
function damage(e, amt, crit) {
  if (SC.dead) return; const before = SC.hp; setHP(SC.hp - amt); SC.hits++;
  setTimeout(() => scene.pop(e.h, (crit ? 'CRIT -' : '-') + Math.round(amt), crit ? P.gold[4] : '#ffffff'), 120);
  if (SC.hp <= 0) { SC.dead = true; scene.setDead(true); bark('boss', 'NOOO… the harmony… it is too strong…', 2600); return; }
  if (before > 50 && SC.hp <= 50) bark('boss', 'Impossible! Half my health, gone!');
  else if (SC.hits % 4 === 0) bark('boss', ['ARGH!', 'That chord stings!', 'Stop harmonizing!', 'Grrr…'][SC.hits / 4 % 4]);
}
function scMiss(e, missing) {
  scene.bite(e.h); (S.role === 'all' ? ['root', 'third', 'fifth'] : [S.role]).forEach(r => scene.hurt(r));
  if (!SC.dead && missing.length) bark('boss', Math.random() < .5 ? `No ${missing.join(' or ')}? Your ${e.c.sym} is hollow!` : `HA! You missed the ${missing.length > 1 ? 'notes' : S.role}!`);
}
function scCur(e) { const k = e ? e.k : -1; if (k === SC.cur) return; SC.cur = k; scene.setCurrent(e ? e.h : -1); formCur(e); if (e && e.listen && e === G.ev[0]) bark('boss', 'Listen to my song first… then try to play it back!', 2600); }
function scRole() { scene.setMe(S.role === 'all' ? ['root', 'third', 'fifth'] : [S.role]); }
function scBeat() { document.documentElement.style.setProperty('--beat', (60 / S.bpm).toFixed(3) + 's'); }
function dlgLines() { const st = STAGES[SC.id], cf = curFloor(), fl = cf >= 0 ? `Floor ${cf + 1}, ${TIERS[S.tier || 0].n}. ` : ''; return [['Dungeon Master', st.l[0]], [st.n, st.l[1]], [st.n, st.l[2]], ['Dungeon Master', `${fl}Make 65% of your notes on time to win. Tight hits are crits and deal extra damage. Press FIGHT when your party is ready.`]]; }
function say(i) {
  const L = dlgLines(); SC.line = Math.min(i, L.length - 1); const [who, t] = L[SC.line], el = $('dt');
  $('dn').textContent = who.toUpperCase(); $('dn').style.color = who === 'Dungeon Master' ? P.gold[3] : P.rose[3];
  $('dnext').textContent = SC.line === L.length - 1 ? 'Fight!' : 'Next';
  clearInterval(SC.typing); SC.typing = 0;
  if (RM.matches) { el.textContent = t; return; }
  let k = 0; el.textContent = ''; SC.typing = setInterval(() => { el.textContent = t.slice(0, ++k); if (k >= t.length) { clearInterval(SC.typing); SC.typing = 0; } }, 22);
}
$('dnext').onclick = () => { const L = dlgLines(); if (SC.typing) { clearInterval(SC.typing); SC.typing = 0; $('dt').textContent = L[SC.line][1]; return; } if (SC.line >= L.length - 1) showRiddles(); else say(SC.line + 1); };
function scIdle() { $('dlg').hidden = false; buildBoss(); setHP(100); SC.dead = false; scene.setDead(false); say(0); }
function sizeScene() { const box = $('scene').parentElement, cs = getComputedStyle(box), w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 12; if (w < 100) return; const r = w / 320, s = r < 2 ? Math.max(1, r) : Math.floor(r * 2) / 2; $('scn').style.width = 320 * s + 'px'; $('scn').style.height = 144 * s + 'px'; $('scene').style.width = 320 * s + 6 + 'px'; }
addEventListener('resize', sizeScene);

// ---------- the form strip: every bar of the chart, with section and ii–V colour ----------
let FORMC = { cells: [], len: 0 };
function drawForm(chs) {
  const el = $('form'); if (!chs) { el.innerHTML = ''; return; }
  const n = chs.length, cols = n > 16 ? 8 : 4, tags = CC.theory.analyze(chs.map(c => c.sym)), id = SC.id, sec = id === 'garota';
  el.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
  const lab = c => S.disp === 'ear' ? '·' : S.disp === 'roman' ? c.rom : c.sym;
  el.innerHTML = chs.map((c, i) => `<div class="cell${c.sym.length > 5 ? ' l6' : c.sym.length > 4 ? ' l5' : ''}${sec ? ' s' + SECS[i] : ''}${tags[i] ? ' t-' + tags[i] : ''}" data-i="${i}" title="Bar ${i + 1}: ${esc(c.sym)}${tags[i] ? ' (' + { ii: 'ii', V: 'V', I: 'resolves home' }[tags[i]] + ')' : ''}"><small>${i + 1}</small>${esc(lab(c))}</div>`).join('');
  FORMC = { cells: [...el.children], len: n };
  $('formh').textContent = sec ? `${FORM.title}: A A B A, ${n} bars` : n === 12 ? 'The twelve bars' : `The form: ${n} chords`;
  const hasT = tags.some(Boolean);
  $('formleg').innerHTML = (sec ? '<span><i style="background:var(--teal3)"></i>A section</span><span><i style="background:var(--rose3)"></i>B section (bridge)</span>' : '') + (hasT ? '<span><i style="background:#14307a"></i>ii</span><span><i style="background:#7a3010"></i>V</span><span><i style="background:#14513a"></i>resolves home</span>' : '');
}
function formCur(e) { FORMC.cells.forEach((c, i) => c.classList.toggle('cur', !!e && i === e.i)); if (e && e.i === 0 && !e.listen) FORMC.cells.forEach(c => c.classList.remove('hit', 'part', 'miss')); }
function formMark(e) { const c = FORMC.cells[e.i]; if (c) c.classList.add(e.res === 'miss' ? 'miss' : e.res === 'part' ? 'part' : 'hit'); }

// ---------- class powers ----------
const HOLD = {};
function swellVoice(m, t, dur) {
  const o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
  o.type = 'sawtooth'; o2.type = 'sawtooth'; o.frequency.value = mtof(m); o2.frequency.value = mtof(m) * 1.006;
  f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2600, t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.09, t + dur);
  o.connect(f); o2.connect(f); f.connect(g); g.connect(master); o.start(t); o2.start(t); o.stop(t + dur + .05); o2.stop(t + dur + .05);
  return { stop(at) { try { g.gain.cancelScheduledValues(at); g.gain.setValueAtTime(g.gain.value, at); g.gain.linearRampToValueAtTime(0, at + .05); o.stop(at + .06); o2.stop(at + .06); } catch (e) { /* already stopped */ } } };
}
function release(pc) { const h = HOLD[pc]; if (!h) return; delete HOLD[pc]; h.v.stop(ac.currentTime); h.e.holdEnd = ac.currentTime - lat(); if (G.on && !h.e.swelled) fb('Swell broke: hold the third longer', ROLES.third.c); }
function powerUI() {
  const segs = (n, m) => Array.from({ length: m }, (_, k) => `<i class="seg${k < n ? ' on' : ''}"></i>`).join('');
  const r = S.role; let l, h;
  if (r === 'root') { l = 'Groove shield: play the fifth halfway through each chord'; h = segs(SC.groove, 4) + (SC.groove >= 4 ? '<em>SHIELD UP</em>' : ''); }
  else if (r === 'third') { l = 'Swell: hold the third through each chord'; h = segs(SC.swell, 3) + (SC.cresc > 0 ? `<em>CRESCENDO x1.5 (${SC.cresc})</em>` : ''); }
  else if (r === 'fifth') { l = 'Power chord: 4 crits in a row'; h = segs(SC.pow, 4) + (SC.power ? '<em>NEXT CHORD x2</em>' : ''); }
  else { l = 'Powers: pick root, third or fifth'; h = ''; }
  $('pwl').textContent = l; $('pw').innerHTML = h;
}

// ---------- the game ----------
let G = { on: false }, prev = null;
function build(chs, listen, t0, dur) {
  const ev = [], hd = headsFor(chs); let k = 0; const loops = (listen ? 1 : 0) + S.loops;
  for (let l = 0; l < loops; l++) chs.forEach((c, i) => {
    const e = { t: t0 + k * dur, dur, c, i, k, listen: listen && l === 0, hit: {}, wrong: 0, res: null }; e.h = hd.of(e);
    if (!e.listen && S.role === 'root' && S.bpc >= 2) e.pat = { t: e.t + dur / 2, res: null };
    ev.push(e); k++;
  });
  return ev;
}
function start(opt = {}) {
  if (CC.ui && CC.ui.view() !== 'play') CC.ui.show('play');
  fromUI(); const chs = parsed(); if (!chs) { $('setbox').open = true; return; }
  audio(); stop(true); clearInterval(SC.typing); SC.typing = 0;
  const bs = 60 / S.bpm, dur = S.bpc * bs, listen = S.listen || S.disp === 'ear';
  let delay = .4;
  if (opt.at != null && NET.on) { delay = Math.max(.4, (opt.at - NET.n.serverNow()) / 1000); fb('Shared start', '#ffffff', 1200); }
  else if (S.sync === 'clock') { const n = Date.now(), tg = Math.ceil((n + 1500) / 10000) * 10000; delay = (tg - n) / 1000; fb('Begins at :' + String(new Date(tg).getSeconds()).padStart(2, '0'), '#ffffff', delay * 1000); }
  const st = ac.currentTime + delay, t0 = st + 4 * bs, ev = build(chs, listen, t0, dur);
  G = { on: true, chs, bs, dur, st, t0, ev, nb: 0, floor: curFloor(), tier: S.tier || 0, role: S.role, stats: { made: 0, part: 0, total: 0, tight: 0, errs: [], streak: 0, best: 0, harm: 0, srvHarm: 0, miss: {} } };
  $('dlg').hidden = true; $('end').classList.remove('show'); buildBoss(); scene.setDead(false); setHP(100 - (SC.pre || 0)); SC.pre = 0; SC.dead = false; SC.hits = 0; SC.groove = 0; SC.swell = 0; SC.cresc = 0; SC.pow = 0; SC.power = false; Object.keys(HOLD).forEach(k => delete HOLD[k]); powerUI(); scBeat();
  G.judged = ev.filter(e => !e.listen).length; SC.dmg = 100 / (.65 * Math.max(1, G.judged));
  G.totalBeats = 4 + ev.length * S.bpc; G.end = ev[ev.length - 1].t + dur;
  G.timer = setInterval(sched, 25); sched(); $('go').textContent = 'Stop'; stats();
}
function stop(quiet, record) {
  if (G.on && record && G.stats && G.stats.total > 0) recordAttempt(false);
  if (G.timer) clearInterval(G.timer); G.on = false; G.timer = null; $('go').textContent = 'Start';
  if (!quiet) { fb('Retreat!', P.stone[4]); scIdle(); }
}
function sched() {
  while (G.nb < G.totalBeats && G.st + G.nb * G.bs < ac.currentTime + .15) {
    const t = G.st + G.nb * G.bs, b = G.nb - 4;
    if (b < 0) click(t, G.nb === 0);
    else {
      if (S.drums) { hat(t, .14); hat(t + G.bs / 2, .07); (b % 4 === 0 || b % 4 === 2) ? kick(t) : snare(t); }
      if (b % S.bpc === 0) {
        const e = G.ev[b / S.bpc], vs = e.c.seventh ? [...e.c.parts, e.c.seventh] : e.c.parts;
        vs.forEach((p, i) => {
          if (e.listen) tone(voice(p, i), t, e.dur - .05, .16);
          else if (S.bots && S.role !== 'all' && i !== ROLES[S.role].i && i < 3) { tone(voice(p, i), t, e.dur - .05, .13); const rl = ['root', 'third', 'fifth'][i]; setTimeout(() => scene.hop(rl), Math.max(0, (t - ac.currentTime) * 1000)); }
        });
        if (!e.listen && e.c.seventh && S.bots) tone(voice(e.c.seventh, 3), t, e.dur - .05, .09);
      }
    }
    G.nb++;
  }
}
const lat = () => S.calib / 1000;
function press(pc, midi) {
  audio(); flash(pc); const now = ac.currentTime;
  if (hooks.press && hooks.press(pc, midi, now)) { tone(midi, now, .35, .2); return; }
  if (CAL.on) { CAL.taps.push(now); tone(midi, now, .15, .12); return; }
  if (!G.on) { tone(midi, now, .35, .2); return; }
  const pt = now - lat(), w = WIN[S.win]; let best = null, bd = 1e9;
  for (const e of G.ev) { if (e.listen || e.res) continue; const d = Math.abs(pt - e.t); if (d <= w && d < bd) { bd = d; best = e; } }
  if (S.role === 'root') { const pe = G.ev.find(e => e.pat && !e.pat.res && Math.abs(pt - e.pat.t) <= w);
    if (pe && pc === pe.c.parts[2].pc && (!best || Math.abs(pt - pe.pat.t) < Math.abs(pt - best.t))) { pe.pat.res = 'hit'; tone(midi, now, .3, .22); scene.hop('root'); SC.groove = Math.min(4, SC.groove + 1);
      if (SC.groove === 4) bark('hero', 'Groove shield up!', 1300); else fb('GROOVE ' + SC.groove + '/4', ROLES.root.c); powerUI(); return; } }
  if (!best) { tone(midi, now, .2, .1); fb('Between chords', P.stone[3]); return; }
  const err = (pt - best.t) * 1000, roles = S.role === 'all' ? ['root', 'third', 'fifth'] : [S.role];
  const r = roles.find(r => best.c.parts[ROLES[r].i].pc === pc && best.hit[r] == null);
  if (r) { best.hit[r] = err;
    if (S.role === 'third') { tone(midi, now, .25, .2); const d = Math.max(.3, best.t + best.dur - now - .05); if (HOLD[pc]) HOLD[pc].v.stop(now); HOLD[pc] = { e: best, v: swellVoice(midi, now, d) }; }
    else tone(midi, now, Math.max(.3, best.t + best.dur - now - .05), .24);
    fb((Math.abs(err) <= w * 500 ? 'CRIT! ' : 'HIT! ') + timing(err), ROLES[r].c); attack(r, best);
    if (NET.on) NET.n.hit({ ev: best.k, part: r, err, pc }); }
  else { best.wrong++; tone(midi, now, .2, .12); fb('Not in this chord: ' + PCN[pc], ROLES.root.c); if (!SC.dead) bark('boss', `${PCN[pc]}?! That is not in my ${best.c.sym}!`); }
}
const timing = e => Math.abs(e) < 8 ? 'right on' : Math.round(Math.abs(e)) + ' ms ' + (e < 0 ? 'early' : 'late');
function resolve(pt) {
  const w = WIN[S.win], s = G.stats;
  for (const k in HOLD) { const h = HOLD[k], e = h.e;
    if (!e.swelled && pt >= e.t + e.dur * .8) { e.swelled = true; SC.swell++; if (SC.swell >= 3) { SC.swell = 0; SC.cresc = 4; bark('hero', 'CRESCENDO! Damage x1.5', 1500); } else fb('SWELL ' + SC.swell + '/3', ROLES.third.c); powerUI(); scene.hop('third'); }
    if (pt > e.t + e.dur) { h.v.stop(ac.currentTime); delete HOLD[k]; } }
  for (const e of G.ev) if (e.pat && !e.pat.res && pt > e.pat.t + w) e.pat.res = 'miss';
  for (const e of G.ev) {
    if (e.listen || e.res || pt <= e.t + w) continue;
    const need = S.role === 'all' ? ['root', 'third', 'fifth'] : [S.role], got = need.filter(r => e.hit[r] != null);
    got.forEach(r => s.errs.push(e.hit[r]));
    s.total++;
    if (got.length === need.length) { const crit = got.every(r => Math.abs(e.hit[r]) <= w * 500); e.res = crit ? 'tight' : 'hit'; s.made++; s.streak++; if (crit) s.tight++;
      if (S.role === 'all') { const es = need.map(r => e.hit[r]); if (Math.max(...es) - Math.min(...es) <= 30) s.harm++; }
      let mult = crit ? 1.25 : 1;
      if (SC.cresc > 0) { mult *= 1.5; SC.cresc--; }
      if (S.role === 'fifth') { if (SC.power) { mult *= 2; SC.power = false; bark('hero', 'POWER CHORD!', 1200); } else if (crit) { SC.pow++; if (SC.pow >= 4) { SC.pow = 0; SC.power = true; fb('POWER CHORD READY', ROLES.fifth.c); } } else SC.pow = 0; }
      damage(e, SC.dmg * mult, crit); powerUI();
      if (s.streak % 4 === 0) bark('hero', ['Locked in!', 'Feel that groove!', 'Again, again!', 'That chord rings!'][s.streak / 4 % 4], 1300); }
    else { e.res = got.length ? 'part' : 'miss'; if (got.length) { s.part++; damage(e, SC.dmg * .4, false); } s.miss[e.c.sym] = (s.miss[e.c.sym] || 0) + 1;
      if (S.role === 'fifth') SC.pow = 0;
      if (SC.groove >= 4) { SC.groove = 0; bark('hero', 'Groove shield! The bass holds the band together.', 1500); }
      else { s.streak = 0; scMiss(e, need.filter(r => e.hit[r] == null).map(r => e.c.parts[ROLES[r].i].n)); }
      powerUI(); }
    s.best = Math.max(s.best, s.streak); formMark(e); stats();
  }
  if (pt > G.end + w + .2) { stop(true); finish(); }
}
function stats() {
  const s = G.stats || { made: 0, total: 0, tight: 0, errs: [], streak: 0 };
  $('st-made').textContent = s.made + ' / ' + s.total; $('st-tight').textContent = s.tight; $('st-streak').textContent = s.streak;
  const a = s.errs.length ? s.errs.reduce((x, y) => x + y, 0) / s.errs.length : null; $('st-avg').textContent = a == null ? '–' : timing(a);
}

// ---------- results: one team attempt, no names, no per-note timing ----------
let LAST = null;
function recordAttempt(completed) {
  const s = G.stats, cf = G.floor; if (cf < 0 || !s.total) return null;
  const abs = s.errs.map(Math.abs); const mates = NET.on && (NET.lobby || []).find(p => p.party === team().label), harm = G.role === 'all' ? s.harm / G.judged : (mates && mates.members.length >= 2 ? s.srvHarm / G.judged : null);   // Harmony needs two or more parts judged together
  const hard = Object.entries(s.miss).sort((a, b) => b[1] - a[1])[0];
  const a = { id: Date.now().toString(36), floor: cf, tier: G.tier, role: G.role, total: G.judged, made: s.made, tight: s.tight, errMs: abs.length ? Math.round(abs.reduce((x, y) => x + y, 0) / abs.length) : null, harmony: harm == null ? null : Math.round(harm * 100) / 100, streak: s.best, completed, win: completed && SC.dead, hard: hard ? hard[0] : null, t: Date.now() };
  const t = team(); t.attempts.push(a);
  if (a.win) { t.state.prog[cf] = (t.state.prog[cf] || 0) | (1 << a.tier); }
  saveDb(); LAST = { a, cf, chs: G.chs, hardTrue: a.hard }; if (completed) netPost(cf); if (CC.ui) CC.ui.refresh();
  return a;
}
function finish() {
  const s = G.stats, pct = s.total ? Math.round(100 * s.made / s.total) : 0, a = s.errs.length ? s.errs.reduce((x, y) => x + y, 0) / s.errs.length : 0;
  const win = SC.dead, nm = STAGES[SC.id].n, cf = G.floor, wasOpen = cf >= 0 ? WM.floorOpen(wctx(), cf + 1) : true;
  const rec = recordAttempt(true);
  $('endh').textContent = win ? `VICTORY! ${nm} is defeated.` : `${nm} escapes into the dark…`;
  if (!win) bark('boss', 'HA! Come back when your chords are complete!', 3000);
  $('endnext').hidden = true; $('unl').hidden = true;
  if (win && cf >= 0) { if (cf + 1 < FLOORS.length) { $('endnext').hidden = false; if (!wasOpen) { $('unl').hidden = false; $('unl').textContent = `Floor ${cf + 2} unlocked: ${CC.content.floorName(cf + 1)}!`; } } else { $('unl').hidden = false; $('unl').textContent = 'You have conquered the whole dungeon!'; } }
  $('endpct').textContent = rec ? `Score ${AS.score(rec)} · ${pct}% of chords hit` : pct + '% of chords hit';
  $('endtxt').textContent = `${s.made} of ${s.total} chords, ${s.tight} crits, best combo ${s.best}. On average you were ${timing(a)}.` + (S.role === 'all' && s.part ? ` ${s.part} chords were missing a note.` : '');
  const ch = rec ? AS.changes(team().attempts, cf) : null;
  $('endchg').innerHTML = ch ? (ch.n > 1 ? `<li><b>Best ${ch.bestScore}</b>${ch.bestIsLatest ? ' (this run)' : ', latest ' + ch.latestScore}</li>` + ch.items.filter(i => i.delta != null).map(i => `<li class="${i.better === true ? 'up' : i.better === false ? 'down' : ''}">${esc(i.text)}${i.delta ? ` (${i.delta > 0 ? '+' : ''}${i.delta})` : ''}</li>`).join('') : '<li>First run on this floor. Play it again to see what changes.</li>') : '';
  drawGraph(cf); $('graphd').open = false;
  const c = G.chs[Math.min(3, G.chs.length - 1)];
  $('refl').textContent = REFL[Math.floor(Math.random() * REFL.length)];
  $('ticket').textContent = `Write the three notes of ${c.sym}. Which one did you play?`;
  $('ans').textContent = `${c.sym} = ${c.parts.map(p => p.n).join(' – ')} (root – third – fifth)`; $('ans').hidden = true;
  reflectUI(cf, rec);
  setTimeout(() => { $('end').classList.add('show'); $('again').focus(); }, 1900);
}
function drawGraph(cf) {
  const list = cf >= 0 ? AS.ofFloor(team().attempts, cf).slice(-10) : [], best = AS.bestOf(list);
  $('graph').innerHTML = list.map(a => `<i class="${a === best ? 'best' : ''}${a === list[list.length - 1] ? ' last' : ''}" style="height:${Math.max(4, AS.score(a))}%"><span>${AS.score(a)}</span></i>`).join('');
  $('graphnote').textContent = list.length > 1 ? 'Gold is your best. White outline is the latest.' : 'One run so far.';
}
$('graphd').addEventListener('toggle', () => { if ($('graphd').open && LAST) { const t = team(); t.ev.graphViews++; saveDb(); } });
// structured reflection: pick, never type
const RSEL = {};
function reflectUI(cf, rec) {
  RSEL.cf = cf; RSEL.aid = rec && rec.id; RSEL.change = RSEL.hard = RSEL.plan = null; $('rsaved').textContent = ''; $('rsave').disabled = !rec;
  const chips = (el, opts, k) => { $(el).innerHTML = opts.map(([v, l]) => `<button type="button" data-v="${esc(v)}" aria-pressed="false">${esc(l)}</button>`).join(''); };
  chips('rch', CC.content.REFLECT.change, 'change'); chips('rplan', CC.content.REFLECT.plan, 'plan');
  chips('rhard', [...new Set(G.chs.map(c => c.sym))].slice(0, 12).map(s => [s, s]), 'hard');
}
['rch', 'rhard', 'rplan'].forEach(id => $(id).addEventListener('click', ev => { const b = ev.target.closest('button[data-v]'); if (!b) return; $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); RSEL[$(id).dataset.k] = b.dataset.v; }));
$('rsave').onclick = () => {
  if (!RSEL.aid || !(RSEL.change || RSEL.hard || RSEL.plan)) { $('rsaved').textContent = 'Pick at least one answer first.'; return; }
  const t = team(); if (t.ev.reflections.some(r => r.aid === RSEL.aid)) { $('rsaved').textContent = 'Already saved for this run.'; return; }
  t.ev.reflections.push({ f: RSEL.cf, aid: RSEL.aid, change: RSEL.change || null, plan: RSEL.plan || null, hard: RSEL.hard || null, hardTrue: LAST && LAST.hardTrue || null });
  saveDb(); $('rsaved').textContent = 'Saved for your team.'; if (CC.ui) CC.ui.refresh();
};
$('reveal').onclick = () => $('ans').hidden = false;
$('again').onclick = () => { $('end').classList.remove('show'); start(); };
$('close').onclick = () => { $('end').classList.remove('show'); scIdle(); };
$('endmap').onclick = () => { $('end').classList.remove('show'); scIdle(); CC.ui.show('map'); };
function harder() { $('end').classList.remove('show'); S.bpm = Math.min(220, S.bpm + 30); S.bpc = Math.max(1, S.bpc / 2); $('bpm').value = S.bpm; $('bpc').value = S.bpc; save(); start(); }
$('boss').onclick = harder; $('endboss').onclick = harder;
$('go').onclick = () => G.on ? stop(false, true) : start();
$('endnext').onclick = () => { const cf = curFloor(); $('end').classList.remove('show'); if (cf >= 0 && cf + 1 < FLOORS.length) CC.ui.openFloor(cf + 1, S.tier || 0); };

// ---------- the floor and tier you picked ----------
function pick(i, k) {
  if (G.on) stop(true);
  const f = FLOORS[i], pr = PRE[f.p], t = TIERS[k];
  Object.assign(S, { preset: f.p, chords: pr.c, key: pr.k, bpm: f.bpm + t.d, bpc: f.bpc, loops: f.loops, disp: t.disp, win: t.win, listen: t.listen, tier: k });
  save(); toUI(); prev = null; scBeat(); scIdle(); $('fhead').textContent = `Floor ${i + 1} · ${CC.content.floorName(i)} · ${t.n}`; sizeSoon();
}
const sizeSoon = () => requestAnimationFrame(sizeScene);

// ---------- riddle doors (multiple choice) ----------
const RID = { qs: [], i: 0, open: false, done: false };
function showRiddles() {
  const cf = curFloor(); if (!S.riddles || cf < 0) { start(); return; }
  RID.qs = QUIZ[cf].slice().sort(() => Math.random() - .5).slice(0, 2); RID.i = 0; RID.open = true; RID.f = cf; SC.pre = 0;
  $('rid').classList.add('show'); askRiddle();
}
function askRiddle() {
  const r = RID.qs[RID.i], opts = r.a.map((t, k) => ({ t, ok: k === 0 })).sort(() => Math.random() - .5);
  RID.done = false; $('ridh').textContent = `Riddle door ${RID.i + 1} of ${RID.qs.length}`; $('rq').textContent = r.q; $('rfb').textContent = ''; $('rgo').hidden = true;
  $('ropts').innerHTML = opts.map((o, k) => `<button data-ok="${o.ok ? 1 : 0}">${k + 1}. ${esc(o.t)}</button>`).join(''); $('ropts').querySelector('button').focus();
}
function answer(btn) {
  if (RID.done || !btn) return; RID.done = true; const ok = btn.dataset.ok === '1', r = RID.qs[RID.i];
  $('ropts').querySelectorAll('button').forEach(b => { if (b.dataset.ok === '1') b.classList.add('ok'); else if (b === btn) b.classList.add('bad'); b.disabled = true; });
  if (ok) SC.pre += 6; team().ev.riddles.push({ f: RID.f, ok }); saveDb();
  $('rfb').textContent = (ok ? 'Correct! The door weakens the boss: -6 HP. ' : 'Not quite. ') + r.x;
  $('rgo').hidden = false; $('rgo').textContent = RID.i < RID.qs.length - 1 ? 'Next riddle' : 'Fight!'; $('rgo').focus();
}
function closeRiddles(go) { RID.open = false; $('rid').classList.remove('show'); if (go) start(); }
$('ropts').addEventListener('click', ev => answer(ev.target.closest('button')));
$('rgo').onclick = () => { if (RID.i < RID.qs.length - 1) { RID.i++; askRiddle(); } else closeRiddles(true); };
$('rskip').onclick = () => closeRiddles(true);

// ---------- feedback ----------
let fbT = 0;
function fb(t, c, ms = 900) { const el = $('fb'); el.textContent = t; el.style.color = c; el.style.visibility = 'visible'; clearTimeout(fbT); fbT = setTimeout(() => el.style.visibility = 'hidden', ms); }
function label(e) {
  const r = S.role, c = e.c;
  if (e.listen) return c.sym; if (S.disp === 'ear') return '?'; if (S.disp === 'chord') return c.sym; if (S.disp === 'roman') return c.rom;
  return r === 'all' ? c.parts.map(p => p.n).join(' ') : c.parts[ROLES[r].i].n;
}
// The big words: what chord is sounding and what is next. They are the largest text on the screen.
const bigText = e => !e ? '–' : e.listen ? e.c.sym : S.disp === 'ear' ? '?' : S.disp === 'roman' ? e.c.rom : e.c.sym;
function fit(el, text, max) { if (el.dataset.t === text) return; el.dataset.t = text; el.textContent = text; const avail = el.parentElement.clientWidth - 2; el.style.fontSize = Math.max(16, Math.min(max, Math.floor(avail / Math.max(1, text.length)))) + 'px'; }
// The staff panel (notation.js): the chord in focus and the next one. Hidden where the tier hides the chord.
function staffNow(cur, ev, i0) {
  if (!CC.notation || !ev.length) return;
  const i = cur ? i0 : 0, f = ev[i], win = ev.slice(i, i + 2), hide = S.disp === 'ear' && !f.listen, rom = S.disp === 'roman' && !f.listen;
  CC.notation.show({ chords: win.map(e => e.c), mode: cur ? (cur.listen ? 'listen' : 'now') : G.on ? 'next' : 'idle', hidden: hide, labels: rom ? win.map(e => e.c.rom) : null, role: S.role });
}
function hud(cur, next, after) {
  const r = S.role;
  if (!cur) { $('nowl').textContent = G.on ? 'First chord' : 'Press Start'; fit($('nowc'), bigText(next), 96); $('nowd').textContent = G.on ? 'Count-in. Get ready.' : 'Pick your part above. Space starts and stops.'; fit($('nextc'), bigText(after), 52); return; }
  if (cur.listen) { $('nowl').textContent = 'Listen'; fit($('nowc'), cur.c.sym, 96); $('nowd').textContent = 'The boss plays this time. Your turn next.'; }
  else { $('nowl').textContent = 'Now'; fit($('nowc'), bigText(cur), 96);
    $('nowd').textContent = S.disp === 'ear' ? 'From memory: no names this time.' : r === 'all' ? `${cur.c.sym} = ${cur.c.parts.map(p => p.n).join(' – ')}` : `You play ${cur.c.parts[ROLES[r].i].n}, the ${ROLES[r].n} of ${cur.c.sym}`; }
  fit($('nextc'), next ? bigText(next) : '–', 52);
}

// ---------- keyboard ----------
const WH = [0, 2, 4, 5, 7, 9, 11, 12], BL = [1, 3, 6, 8, 10];
let hlKey = '';
function keysHTML() {
  const ww = 100 / 8;
  return WH.map((s, i) => `<div class="w" data-s="${s}" style="left:${i * ww}%;width:${ww}%"><span>${PCN[s % 12]}</span><small>${KEYS[s].toUpperCase()}</small></div>`).join('') +
    BL.map(s => { const i = WH.indexOf(s - 1); return `<div class="b" data-s="${s}" style="left:${(i + 1) * ww - ww * .32}%;width:${ww * .64}%"><span>${PCN[s]}</span><small>${KEYS[s].toUpperCase()}</small></div>`; }).join('');
}
function drawKeys() { hlKey = ''; $('kb').innerHTML = keysHTML(); $('kb2').innerHTML = keysHTML(); }
const base = () => S.role === 'root' ? 48 : 60;
const PTR = {};
for (const id of ['kb', 'kb2']) $(id).addEventListener('pointerdown', ev => { const k = ev.target.closest('[data-s]'); if (!k) return; ev.preventDefault(); const s = +k.dataset.s; PTR[ev.pointerId] = s % 12; press(s % 12, base() + s); });
['pointerup', 'pointercancel'].forEach(t => addEventListener(t, ev => { if (PTR[ev.pointerId] != null) { release(PTR[ev.pointerId]); delete PTR[ev.pointerId]; } }));
document.addEventListener('keyup', ev => { const i = KEYS.indexOf(ev.key.toLowerCase()); if (i >= 0) release(i % 12); });
function flash(pc) { document.querySelectorAll('.kb [data-s]').forEach(k => { if (+k.dataset.s % 12 === pc) { k.classList.add('hit'); setTimeout(() => k.classList.remove('hit'), 140); } }); }
function highlight(e) {
  let pcs = []; if (e && !e.listen && S.disp === 'notes') pcs = S.role === 'all' ? e.c.parts.map(p => p.pc) : [e.c.parts[ROLES[S.role].i].pc];
  const k = pcs.join(',') + S.role; if (k === hlKey) return; hlKey = k; document.documentElement.style.setProperty('--hl', ROLES[S.role].c);
  document.querySelectorAll('#kb [data-s]').forEach(el => el.classList.toggle('on', pcs.includes(+el.dataset.s % 12)));
}
document.addEventListener('keydown', ev => {
  const tg = ev.target instanceof Element ? ev.target : document.body;
  if (tg.closest('input[type=text],input[type=number],select,textarea,summary')) return;
  if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const k = ev.key.toLowerCase();
  if (RID.open) { if (/^[1-4]$/.test(k)) { ev.preventDefault(); answer($('ropts').querySelectorAll('button')[+k - 1]); } else if (k === 'escape') closeRiddles(false); return; }
  if (hooks.keys && hooks.keys(ev, k)) return;
  if (!CAL.on && tg.closest('button') && (k === ' ' || k === 'enter')) return;
  if (CAL.on) { ev.preventDefault(); press(0, 84); return; }
  const playing = CC.ui ? CC.ui.view() === 'play' : true;
  if (k === ' ' && playing) { ev.preventDefault(); G.on ? stop(false, true) : start(); return; }
  if (k === 'escape') { if ($('end').classList.contains('show')) { $('end').classList.remove('show'); scIdle(); } else if (G.on) stop(false, true); return; }
  const i = KEYS.indexOf(k); if (i < 0) return;
  ev.preventDefault(); press(i % 12, base() + i);
});

// ---------- MIDI ----------
$('midibtn').onclick = async () => {
  const st = $('midist');
  if (!navigator.requestMIDIAccess) { st.textContent = 'This browser has no Web MIDI. Use Chrome or Edge, or play with the computer keys.'; return; }
  try {
    const m = await navigator.requestMIDIAccess(); const hook = () => { let n = 0; m.inputs.forEach(i => { n++; i.onmidimessage = msg => { const [s, d, v] = msg.data; if ((s & 0xf0) === 0x90 && v > 0) press(d % 12, d); else if ((s & 0xf0) === 0x80 || ((s & 0xf0) === 0x90 && v === 0)) release(d % 12); }; }); st.textContent = n ? `MIDI connected: ${n} input${n > 1 ? 's' : ''}. Any octave counts.` : 'No MIDI keyboard found. Plug one in; it connects automatically.'; };
    hook(); m.onstatechange = hook;
  } catch (e) { st.textContent = 'MIDI was blocked here. Open this page full-screen in Chrome or Edge, or play with the computer keys.'; }
};

// ---------- calibration ----------
const CAL = { on: false, taps: [], clicks: [] };
$('calbtn').onclick = () => { $('cal').classList.add('show'); $('calres').textContent = 'Current offset: ' + S.calib + ' ms'; $('calgo').focus(); };
$('calclose').onclick = () => { CAL.on = false; $('cal').classList.remove('show'); };
$('tap').addEventListener('pointerdown', ev => { ev.preventDefault(); if (CAL.on) press(0, 84); });
$('calgo').onclick = () => {
  audio(); if (G.on) stop(true);
  CAL.on = true; CAL.taps = []; CAL.clicks = []; const bs = 60 / 90, t = ac.currentTime + 1;
  for (let i = 0; i < 10; i++) { CAL.clicks.push(t + i * bs); click(t + i * bs, i === 0); }
  $('calres').textContent = 'Listen… tap with every click.'; $('tap').focus();
  setTimeout(() => {
    CAL.on = false;
    const d = CAL.taps.map(x => { let b = CAL.clicks[0]; CAL.clicks.forEach(c => { if (Math.abs(x - c) < Math.abs(x - b)) b = c; }); return { x, d: x - b, c: b }; }).filter(o => o.c >= CAL.clicks[2] && Math.abs(o.d) < .3).map(o => o.d).sort((a, b) => a - b);
    if (d.length < 4) { $('calres').textContent = 'Not enough taps landed near the clicks. Try again.'; return; }
    const med = Math.round(d[Math.floor(d.length / 2)] * 1000);
    S.calib = Math.max(-50, Math.min(300, med)); $('calib').value = S.calib; save();
    $('calres').textContent = `Measured ${med} ms from ${d.length} taps. Saved as this laptop's offset.`;
  }, 1000 + 10 * bs * 1000 + 600);
};

// ---------- the chord highway ----------
const cv = $('hw'), cx = cv.getContext('2d'); let PX = 3;
const RAMP = new Map(); for (const r of Object.values(P)) if (Array.isArray(r)) r.forEach((c, i) => RAMP.set(c, [r, i]));
function box(x, y, w, h, fill, line) {
  x = Math.round(x); w = Math.round(w); if (line) { cx.fillStyle = line; cx.fillRect(x, y, w, h); }
  if (fill) { cx.fillStyle = fill; cx.fillRect(x + 2, y + 2, w - 4, h - 4); const ri = RAMP.get(fill); if (ri && w > 8) { cx.fillStyle = ri[0][Math.min(4, ri[1] + 1)]; cx.fillRect(x + 2, y + 2, w - 4, 2); cx.fillStyle = ri[0][Math.max(0, ri[1] - 1)]; cx.fillRect(x + 2, y + h - 4, w - 4, 2); } }
}
function frame() {
  PX = cv.clientWidth < 600 ? 2 : 3;
  const W = Math.max(60, Math.floor(cv.clientWidth / PX)), H = Math.max(40, Math.floor(cv.clientHeight / PX));
  if (CC.ui && CC.ui.view() !== 'play') { requestAnimationFrame(frame); return; }
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  cx.fillStyle = P.ink[0]; cx.fillRect(0, 0, W, H);
  let ev, now, bs, st, t0;
  if (G.on) { ev = G.ev; now = ac.currentTime - lat(); bs = G.bs; st = G.st; t0 = G.t0; scCur(ev.find(e => now >= e.t && now < e.t + e.dur) || null); resolve(now); }
  else { if (!prev) { const chs = parsed(); prev = chs ? build(chs, false, 0, S.bpc * 60 / S.bpm).slice(0, chs.length * 2) : []; } ev = prev; bs = 60 / S.bpm; now = -bs * .6; st = -4 * bs; t0 = 0; }
  const rc = ROLES[S.role].c, hx = Math.max(24, Math.round(W * .15)), look = Math.max(3, 2.6 * S.bpc * bs), pps = (W - hx) / look, X = t => hx + (t - now) * pps;
  const y0 = Math.round(H * .22), bh = Math.round(H * .6);
  cx.fillStyle = P.ink[2]; cx.fillRect(0, y0 - 4, W, bh + 8); cx.fillStyle = P.ink[3]; cx.fillRect(0, y0 - 4, W, 1); cx.fillRect(0, y0 + bh + 3, W, 1);
  cx.fillStyle = P.ink[0]; for (let x = 0; x < W; x += 4) { cx.fillRect(x, y0 - 4, 2, 1); cx.fillRect(x + 2, y0 + bh + 3, 2, 1); }
  cx.fillStyle = P.ink[4]; for (let t = t0; X(t) < W; t += bs) { const x = Math.round(X(t)); if (x < 0) continue; for (let y = y0 - 3; y < y0 + bh + 3; y += 3) cx.fillRect(x, y, 1, 1); }
  const next = ev.find(e => !e.res && now < (e.listen ? e.t + e.dur : e.t + WIN[S.win])) || null;
  cx.textBaseline = 'top';
  for (const e of ev) {
    const x1 = X(e.t), x2 = X(e.t + e.dur) - 3; if (x2 < -10 || x1 > W + 10) continue;
    const w = Math.max(6, x2 - x1); let fill, line, ink;
    if (e.listen) { line = P.stone[3]; fill = P.ink[0]; ink = P.stone[3]; }
    else if (e.res === 'miss') { line = P.ink[0]; fill = P.stone[2]; ink = P.ink[0]; }
    else if (e.res === 'part') { line = P.ink[0]; fill = P.stone[4]; ink = P.ink[0]; }
    else if (e.res) { line = '#ffffff'; fill = rc; ink = P.ink[0]; }
    else { line = rc; fill = P.ink[0]; ink = rc; }
    box(x1, y0, w, bh, fill, line);
    if (e.listen) { cx.fillStyle = P.ink[0]; for (let x = Math.round(x1) + 4; x < x1 + w - 2; x += 6) cx.fillRect(x, y0, 3, 2); }
    cx.save(); cx.beginPath(); cx.rect(Math.round(x1) + 2, y0 + 2, Math.round(w) - 4, bh - 4); cx.clip();
    const txt = label(e), big = bh >= 34 && txt.length * 16 < w - 10 ? 16 : 8;
    cx.fillStyle = ink; cx.font = `${big}px "Press Start 2P",monospace`; cx.fillText(txt, Math.round(x1) + 6, y0 + Math.round(bh / 2 - big / 2) + 2);
    cx.font = '8px "Press Start 2P",monospace';
    const sub = e.listen ? 'LISTEN' : e.res === 'tight' ? 'CRIT' : e.res === 'hit' ? 'HIT' : e.res === 'part' ? 'HALF' : e.res === 'miss' ? 'MISS' : S.disp === 'notes' && S.role !== 'all' ? e.c.sym : '';
    cx.fillText(sub, Math.round(x1) + 6, y0 + 5);
    if (e.pat) { const px = Math.round(X(e.pat.t)), pw = Math.max(10, Math.round(bs * pps * .8)), ph = Math.round(bh * .38), py = y0 + bh - ph - 4;
      box(px, py, pw, ph, e.pat.res === 'hit' ? '#ffffff' : e.pat.res === 'miss' ? P.stone[2] : P.ink[0], e.pat.res ? P.ink[0] : rc);
      cx.fillStyle = e.pat.res ? P.ink[0] : rc; cx.font = '8px "Press Start 2P",monospace'; cx.fillText(S.disp === 'notes' ? e.c.parts[2].n : '5', px + 4, py + Math.round(ph / 2) - 3); }
    if (S.role === 'third' && !e.listen && e.res !== 'miss') { const end = e.swelled ? e.t + e.dur * .8 : HOLD[e.c.parts[1].pc] && HOLD[e.c.parts[1].pc].e === e ? now : e.holdEnd || e.t;
      const fr = Math.max(0, Math.min(1, (end - e.t) / (e.dur * .8))), bw = Math.round((w - 8) * .8);
      cx.fillStyle = P.ink[0]; cx.fillRect(Math.round(x1) + 4, y0 + bh - 8, bw, 4); cx.fillStyle = e.swelled ? P.gold[3] : P.blue[3]; cx.fillRect(Math.round(x1) + 4, y0 + bh - 8, Math.round(bw * fr), 4);
      if (!e.res && e.hit.third == null) { cx.fillStyle = rc; cx.font = '8px "Press Start 2P",monospace'; cx.fillText('HOLD', Math.round(x1 + w) - 40, y0 + 5); } }
    cx.restore();
  }
  cx.fillStyle = '#ffffff'; cx.fillRect(hx - 2, y0 - 8, 4, bh + 16); cx.fillStyle = rc; cx.fillRect(hx - 1, y0 - 8, 2, bh + 16);
  cx.fillStyle = rc; cx.fillRect(hx - 4, y0 - 10, 8, 4); cx.fillRect(hx - 4, y0 + bh + 6, 8, 4);
  cx.font = '8px "Press Start 2P",monospace'; cx.fillStyle = P.stone[4];
  if (G.on && now < t0) { const n = Math.floor((now - st) / bs); cx.font = '32px "Press Start 2P",monospace'; cx.fillStyle = P.gold[3]; cx.textAlign = 'center'; cx.fillText(n < 0 ? '…' : String(n + 1), Math.round(W / 2), Math.round(H / 2 - 16)); cx.textAlign = 'start'; }
  else if (!G.on) cx.fillText('PRESS START', hx + 6, 2);
  const cur = G.on ? ev.find(e => now >= e.t && now < e.t + e.dur) || null : null, idle = !G.on ? ev[0] : null, i0 = cur ? ev.indexOf(cur) : -1;
  hud(cur || null, cur ? ev[i0 + 1] || null : ev[0], ev[1]);
  if (cur || !G.on || now < t0) staffNow(cur, ev, i0);
  highlight(next || (G.on ? null : ev[0]));
  scene.draw(performance.now() / 1000, RM.matches);
  requestAnimationFrame(frame);
}

// ---------- the optional class server: a server clock, local judging ----------
const NET = { on: false, n: null, q: null, url: '', chordSeen: false, cls: null, msg: 'Not connected. Solo and team play work without a server.' };
const netPill = () => CC.ui && CC.ui.refresh();
async function netConnect(url, viewer) {
  if (NET.n) { try { NET.n.ws.close(); } catch (e) { /* closing */ } }
  NET.on = false; NET.msg = 'Connecting…'; netPill();
  let mod; try { mod = await import('./net.js'); } catch (e) { NET.msg = 'This page cannot load the network module (open it from the server, not from a file).'; netPill(); return; }
  const t = team(), party = t.id === TM.SOLO ? null : t.label;
  NET.n = mod.connect(url, { party, role: S.role === 'all' ? null : S.role, calib: S.calib, viewer: !!viewer }); NET.viewer = !!viewer; NET.url = url;
  NET.n.on('open', async () => {
    try { for (let k = 0; k < 2; k++) { const r = await NET.n.syncClock(10); NET.q = mod.clockQuality(r); if (k === 0) await new Promise(r2 => setTimeout(r2, 400)); } } catch (e) { /* offline */ }
    NET.on = true; NET.msg = ''; netPill();
    clearInterval(NET.tm); NET.tm = setInterval(async () => { try { NET.q = mod.clockQuality(await NET.n.syncClock(6)); netPill(); } catch (e) { /* keep last */ } }, 30000);
  });
  NET.n.on('close', () => { NET.on = false; clearInterval(NET.tm); NET.msg = 'Disconnected. Local play is unaffected.'; netPill(); });
  NET.n.on('lobby', m => { NET.lobby = m.parties; netPill(); });
  NET.n.on('load', m => { if (!NET.viewer && Number.isInteger(m.floor) && FLOORS[m.floor]) { pick(m.floor, m.tier | 0); CC.ui.show('play'); } });
  NET.n.on('start', m => { if (NET.viewer) return; CC.ui.show('play'); showRiddlesSkip(); start({ at: m.at }); });
  NET.n.on('chord', m => { NET.chordSeen = true; if (m.harmony && G.on && G.stats) { G.stats.srvHarm++; fb('HARMONY!', P.gold[4], 800); } });
  NET.n.on('boss', m => { NET.cls = m; netPill(); });
  NET.n.on('board', m => { NET.board = (m.rows || []).map(TM.validRow).filter(Boolean); netPill(); });
  NET.n.on('error', () => { NET.msg = 'Could not reach that server.'; netPill(); });
}
const showRiddlesSkip = () => { RID.open = false; $('rid').classList.remove('show'); };
function netPost(cf) { if (!NET.on || NET.viewer) return; const t = team(); for (const row of TM.rowsFor(t)) if (row.floor === cf + 1) NET.n.send({ t: 'result', row }); }
function netHost(kind) {
  if (!NET.on) return;
  if (kind === 'load') { const cf = curFloor(); if (cf < 0) return; NET.n.send({ t: 'load', floor: cf, tier: S.tier || 0, judged: Math.max(1, (parsed() || []).length * S.loops), winMs: Math.round(WIN[S.win] * 1000) }); }
  else NET.n.send({ t: 'start', lead: 2500, bpm: S.bpm, bpc: S.bpc, label: 'class' });
}

function init() {
  toUI(); stats(); scBeat(); scIdle(); powerUI(); sizeSoon();
  if (document.fonts) document.fonts.ready.then(() => { prev = null; if (!G.on) buildBoss(); });
  requestAnimationFrame(frame);
}
CC.game = { debug: { G: () => G, ac: () => ac }, refit: () => { $('nowc').dataset.t = ''; $('nextc').dataset.t = ''; }, S, db, team, saveDb, wctx, curFloor, pick, start, stop: () => G.on && stop(false, true), isOn: () => G.on, setRole, roleNow, NET, netConnect, netHost, press, scIdle, init, sizeScene, esc, ROLES, scene };
})();
