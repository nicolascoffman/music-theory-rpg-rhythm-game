// Screens around the fight: the circle-of-fifths map, floor cards, the door gate, the boss file,
// and the teacher's Teams screen (teams, leaderboard, grade proposals, class server). Rules live in worldmap.js,
// teams.js and assessment.js; this file draws them and wires the clicks.
(() => {
const CC = globalThis.CC, $ = id => document.getElementById(id), G = CC.game, { S, db, team, saveDb, esc } = G;
const WM = CC.worldmap, AS = CC.assessment, TM = CC.teams, ART = CC.art, P = ART.PAL, { PCN } = CC.theory;
const { FLOORS, TIERS, STAGES, BEST, PRE, floorName } = CC.content;
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const NS = 'http://www.w3.org/2000/svg';
const flat = s => String(s).replace('#', '♯').replace(/^([A-G])b/, '$1♭').replace(/([A-G])b(?=m|$)/, '$1♭');
const place = id => id === 'portal' ? 'the Giant Steps portal' : WM.label(id).replace('#', '♯').replace(/b /, '♭ ').replace(/([A-G])b major/, '$1♭ major');
const nice = s => String(s).replace(/#/g, '♯').replace(/([A-G])b/g, '$1♭');
const stageOf = i => PRE[FLOORS[i].p].id;
let VIEW = 'map', SEL = { floor: 0 }, WALK = null, MSG = '';

// ---------- screens ----------
function show(v) {
  if (v !== 'play' && G.isOn()) G.stop();
  VIEW = v;
  for (const k of ['map', 'play', 'teams']) $('v-' + k).hidden = k !== v;
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  if (v === 'play') { G.sizeScene(); G.refit(); } else if (v === 'map') renderMap(); else renderTeams();
  scrollTo(0, 0);
}
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => show(b.dataset.view)));
$('back').onclick = () => show('map');

// ---------- who is playing: team, seat, part ----------
function renderWho() {
  $('team').innerHTML = db.order.map(id => `<option value="${esc(id)}"${id === db.current ? ' selected' : ''}>${esc(db.teams[id].label)}</option>`).join('');
  const t = team(), solo = t.id === TM.SOLO;
  $('seatw').hidden = solo;
  if (!solo) { $('seat').innerHTML = `<option value="0">You choose</option>` + [1, 2, 3].map(n => `<option value="${n}"${S.seat === n ? ' selected' : ''}>Seat ${n}: ${TM.seatPart(t, n)}</option>`).join(''); $('seat').value = String(S.seat || 0); }
  const seated = !solo && S.seat > 0;
  if (seated && TM.seatPart(t, S.seat) !== S.role) G.setRole(TM.seatPart(t, S.seat));
  document.querySelectorAll('input[name=role]').forEach(r => r.disabled = seated);
}
$('team').addEventListener('change', () => { db.current = $('team').value; saveDb(); S.seat = 0; refresh(); });
$('seat').addEventListener('change', () => { S.seat = +$('seat').value; try { localStorage.setItem('chordcrew.v1', JSON.stringify(S)); } catch (e) { /* private mode */ } renderWho(); });

// ---------- the world map ----------
const MAPURL = CC.stages.worldMap(WM.LOCS).c.toDataURL(), TOKEN = CC.stages.partyToken().c.toDataURL();
const loc = WM.loc, ctxNow = () => G.wctx();
const floorStatus = (c, i) => { const t = WM.tiers(c.prog, i); return { open: WM.floorOpen(c, i) && !WM.sealed(c, FLOORS[i].node), tiers: t, n: t.filter(Boolean).length }; };
function nodeAria(c, id, rec) {
  const l = loc(id), fs = WM.floorsAt(id), seal = WM.sealed(c, id), d = WM.doorChord(id);
  return `${nice(WM.label(id))}${l.kind === 'dungeon' ? ', dungeon' : l.kind === 'town' ? ', town' : ''}. ${fs.length ? 'Floor' + (fs.length > 1 ? 's ' : ' ') + fs.map(i => i + 1).join(', ') + '. ' : 'No boss yet. '}${c.at === id ? 'Your team is here. ' : ''}${seal ? 'Sealed: ' + seal + ' ' : WM.needsDoor(c, id) ? 'Door: play ' + d.sym + '. ' : ''}${rec && rec.node === id ? 'Next fight is here.' : ''}`;
}
function renderMap() {
  if (VIEW !== 'map') return;
  const c = ctxNow(), rec = WM.recommend(c), t = team(); let o = `<image href="${MAPURL}" width="240" height="240" style="image-rendering:pixelated"/>`;
  const seal = WM.sealed(c, 'portal');
  for (const id of WM.PORTAL_TOWNS) { const l = loc(id); o += `<line x1="120" y1="120" x2="${l.x}" y2="${l.y}" stroke="${seal ? '#e85a9a' : '#fff2a0'}" stroke-width="${seal ? 1.2 : 1.6}" stroke-dasharray="${seal ? '2 3' : '1 2'}" opacity="${seal ? .9 : .8}"/>`; }
  for (const l of WM.LOCS) {
    const id = l.id, fs = WM.floorsAt(id), isHere = c.at === id, isSel = SEL.node === id || (SEL.floor != null && FLOORS[SEL.floor] && FLOORS[SEL.floor].node === id), isNext = rec && rec.node === id, sl = WM.sealed(c, id);
    const R = l.kind === 'portal' ? 20 : 14, ly = l.kind === 'town' ? l.y + 17 : l.kind === 'dungeon' ? l.y + 16 : l.y + 28;
    o += `<g class="node${isHere ? ' here' : ''}${isSel ? ' sel' : ''}${isNext ? ' next' : ''}" data-id="${esc(id)}" role="button" tabindex="0" aria-label="${esc(nodeAria(c, id, rec))}"><circle class="ring" cx="${l.x}" cy="${l.y}" r="${R}"/>`;
    o += `<text x="${l.x}" y="${ly}" font-size="${l.kind === 'portal' ? 6 : 6.2}" text-anchor="middle" fill="${l.kind === 'dungeon' ? '#c2bfd4' : '#fff'}">${esc(l.kind === 'portal' ? 'Portal' : nice(l.id))}</text>`;
    if (fs.length) { const w = fs.length * 8 - 2, x0 = l.x - w / 2, y0 = ly + 3;
      fs.forEach((i, k) => { const st = floorStatus(c, i); o += `<g transform="translate(${x0 + k * 8},${y0})"><rect width="6" height="4" fill="#05040f" stroke="${st.open ? '#fff' : '#5a5673'}" stroke-width=".6"/>${[0, 1, 2].map(q => `<rect x="${q * 2}" width="2" height="4" fill="${st.tiers[q] ? '#3fb25c' : 'transparent'}"/>`).join('')}</g>`; }); }
    if (sl) o += `<g transform="translate(${l.x + 5},${l.y - 15})"><rect width="7" height="6" fill="#e85a9a" stroke="#05040f" stroke-width=".8"/><path d="M1.5 0V-2a2 2 0 0 1 4 0V0" fill="none" stroke="#fff" stroke-width="1"/></g>`;
    else if (WM.needsDoor(c, id) && !c.unlock) o += `<path transform="translate(${l.x + 8},${l.y - 11})" d="M0 5V1.7a2 1.7 0 0 1 4 0V5z" fill="#c89a18" stroke="#05040f" stroke-width=".7"/>`;
    if (isNext) o += `<path d="M${l.x - 3} ${l.y - 27}h6l-3 4z" fill="#3fb25c" stroke="#05040f" stroke-width=".7"/>`;
    o += `</g>`;
  }
  const hp = loc(c.at);
  o += `<g id="party" transform="translate(${hp.x - 13},${hp.y - 25})"><image href="${TOKEN}" width="26" height="16" style="image-rendering:pixelated"/><text x="13" y="-2" font-size="5.2" text-anchor="middle" fill="#fff2a0">${esc(t.id === TM.SOLO ? 'Solo' : t.label)}</text></g>`;
  $('wm').innerHTML = o; $('wmmsg').textContent = MSG;
  renderCard(); renderList(); renderTop();
}
$('wm').addEventListener('click', ev => { const g = ev.target.closest('.node'); if (g) goTo(g.dataset.id); });
$('wm').addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList && ev.target.classList.contains('node')) { ev.preventDefault(); goTo(ev.target.dataset.id); } });

function selectNode(id) {
  const fs = WM.floorsAt(id);
  if (fs.length) { const c = ctxNow(); SEL = { floor: fs.find(i => WM.floorOpen(c, i) && !WM.tiers(c.prog, i)[0]) ?? fs.find(i => WM.floorOpen(c, i)) ?? fs[0] }; } else SEL = { node: id };
}
function goTo(id) {
  if (WALK) return;
  const c = ctxNow(), r = WM.travel(c, id);
  if (r.ok && r.same) { selectNode(id); MSG = `Your team is already in ${nice(WM.label(id))}.`; renderMap(); return; }
  if (r.ok) { selectNode(id); walk(r.path, r.ms, () => arrive(id)); return; }
  if (r.reason === 'sealed') { selectNode(id); MSG = r.msg; renderMap(); return; }
  if (r.reason === 'door') { selectNode(id); openDoor(id); }
}
function arrive(id) {
  const t = team(); t.state = WM.arrive(t.state, id); saveDb(); selectNode(id);
  MSG = WM.floorsAt(id).length ? `Arrived in ${nice(WM.label(id))}.` : `Arrived in ${nice(WM.label(id))}. A quiet town: no boss here yet. Walk on, or open another door.`;
  renderMap();
}
function walk(path, ms, done) {
  const pts = path.map(id => { const l = loc(id); return [l.x, l.y]; }), seg = [], tot = pts.slice(1).reduce((s, p, i) => { const d = Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]); seg.push(d); return s + d; }, 0), dur = RM.matches ? 250 : ms;
  const el = $('party'), t0 = performance.now(); WALK = true; MSG = `Walking to ${nice(WM.label(path[path.length - 1]))}…`; $('wmmsg').textContent = MSG;
  (function step(now) {
    const u = Math.min(1, (now - t0) / dur); let d = u * tot, i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
    const f = seg[i] ? Math.min(1, d / seg[i]) : 1, x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f, bob = RM.matches ? 0 : Math.round(Math.sin(u * 28) * 1.2);
    if (el) el.setAttribute('transform', `translate(${(x - 13).toFixed(1)},${(y - 25 + bob).toFixed(1)})`);
    if (u < 1) requestAnimationFrame(step); else { WALK = null; done(); }
  })(t0);
}

// ---------- floor card, floor list, top teams ----------
const bandChip = b => b ? `<span class="band-chip" data-b="${b.band}" title="Performance band of the best run (provisional)">${b.band}</span>` : '';
function progText(i) { const pre = PRE[FLOORS[i].p], syms = pre.c.split(' '); return syms.length <= 12 ? syms.map(nice).join(' ') : `${syms.length} bars: ${syms.slice(0, 8).map(nice).join(' ')} …`; }
function renderCard() {
  const el = $('card'), c = ctxNow(), t = team();
  if (SEL.node) { const id = SEL.node, d = WM.doorChord(id); el.innerHTML = `<h2>${esc(nice(WM.label(id)))}</h2><p>A quiet ${loc(id).kind === 'dungeon' ? 'dungeon' : 'town'}. No boss lives here yet.</p><p class="note">${c.opened[id] || id === c.at ? 'Its door is open.' : `Its door opens with ${esc(nice(d.sym))} (${esc(d.notes.map(nice).join(' – '))}), the V chord of this key.`} Every new key has a door: that is modulation.</p>${c.at !== id ? `<div class="acts" style="margin-top:10px"><button class="go" data-walk="${esc(id)}">Walk to ${esc(nice(id))}</button></div>` : ''}`; return; }
  const i = SEL.floor, f = FLOORS[i], st = STAGES[stageOf(i)], fs = floorStatus(c, i), seal = WM.sealed(c, f.node), here = c.at === f.node, canPlay = fs.open && (here || c.unlock);
  const list = AS.ofFloor(t.attempts, i), best = AS.bestOf(list), chg = list.length > 1 ? AS.changes(t.attempts, i) : null, band = AS.floorBand(t.attempts, i);
  const why = seal ? seal : !WM.floorOpen(c, i) ? `Locked. Clear Floor ${i} first, or ask your teacher to unlock it.` : !here && !c.unlock ? `Your team is in ${nice(WM.label(c.at))}. Walk to ${nice(WM.label(f.node))} first${WM.needsDoor(c, f.node) ? ': its door needs ' + nice(WM.doorChord(f.node).sym) : ''}.` : '';
  el.innerHTML = `<h2>Floor ${i + 1}${f.encore ? ' · Encore' : ''}: ${esc(st.n)} ${bandChip(band)}</h2><p class="note">${esc(st.place)}${f.node === "portal" ? "" : " · " + esc(nice(WM.label(f.node)))}</p>
    <div class="prog">${esc(progText(i))}</div>
    <dl class="kv"><dt>Skill</dt><dd>${esc(f.skill)}</dd><dt>Best score</dt><dd>${best ? AS.score(best) : '–'}</dd><dt>Attempts</dt><dd>${list.length}</dd><dt>Cleared</dt><dd>${fs.n ? fs.tiers.map((x, k) => x ? TIERS[k].n + ' ✓' : '').filter(Boolean).join(' · ') : 'none yet'}</dd></dl>
    ${chg ? `<ul class="changes">${chg.items.filter(x => x.delta != null).map(x => `<li class="${x.better === true ? 'up' : x.better === false ? 'down' : ''}">${esc(x.text)}</li>`).join('')}</ul><p class="note">Best ${chg.bestScore}, latest ${chg.latestScore}.</p>` : ''}
    ${why ? `<p class="why">${esc(why)}</p>` : ''}
    <div class="tiers">${TIERS.map((tr, k) => `<button data-play="${i},${k}" class="${S.tier === k && G.curFloor() === i ? 'cur' : ''}${fs.tiers[k] ? ' done' : ''}" ${canPlay ? '' : 'disabled'} aria-label="Floor ${i + 1}, ${tr.n}${fs.tiers[k] ? ', cleared' : ''}">${tr.n}<br><small style="font:15px var(--vt)">${f.bpm + tr.d} bpm</small></button>`).join('')}</div>
    <div class="acts" style="margin-top:10px">${!here && fs.open && !seal ? `<button class="go sm" data-walk="${esc(f.node)}">Walk to ${esc(nice(f.node))}</button>` : ''}<button class="alt sm" data-best="${i}">Boss file</button></div>
    ${list.length ? `<details style="margin-top:10px" id="cardgraph"><summary class="note" style="cursor:pointer;min-height:36px;display:flex;align-items:center">Attempt graph</summary><div class="graph">${list.slice(-10).map(a => `<i class="${a === best ? 'best' : ''}${a === list[list.length - 1] ? ' last' : ''}" style="height:${Math.max(4, AS.score(a))}%"><span>${AS.score(a)}</span></i>`).join('')}</div></details>` : ''}`;
}
$('card').addEventListener('click', ev => {
  const p = ev.target.closest('[data-play]'), w = ev.target.closest('[data-walk]'), b = ev.target.closest('[data-best]');
  if (p) { const [i, k] = p.dataset.play.split(',').map(Number); openFloor(i, k); } else if (w) goTo(w.dataset.walk); else if (b) openBest(+b.dataset.best);
});
$('card').addEventListener('toggle', ev => { if (ev.target.id === 'cardgraph' && ev.target.open) { team().ev.graphViews++; saveDb(); } }, true);
// Start a fight. A teacher unlock lets the party skip the walk.
function openFloor(i, k) {
  const c = ctxNow(), f = FLOORS[i];
  if (!WM.floorOpen(c, i) || WM.sealed(c, f.node)) return;
  if (c.at !== f.node) { if (!c.unlock) { SEL = { floor: i }; goTo(f.node); return; } const t = team(); t.state = WM.arrive(WM.openDoor(t.state, f.node), f.node); saveDb(); }
  SEL = { floor: i }; G.pick(i, k); show('play');
}
function renderList() {
  const c = ctxNow(), t = team(), rec = WM.recommend(c);
  $('flist').innerHTML = FLOORS.map((f, i) => { const st = floorStatus(c, i), b = AS.floorBand(t.attempts, i), seal = WM.sealed(c, f.node);
    return `<button class="row" data-f="${i}" ${SEL.floor === i ? 'aria-current="true"' : ''} aria-label="Floor ${i + 1}, ${esc(floorName(i))}, ${st.n} of 3 tiers cleared${rec && rec.floor === i ? ', next fight' : ''}${st.open ? '' : ', locked'}"><span>${i + 1}</span><span>${esc(floorName(i))}${rec && rec.floor === i ? ' ▶' : ''}<br><small>${esc(nice(WM.label(f.node)))}${st.open ? '' : seal ? ' · sealed' : ' · locked'}</small></span><span class="pips" aria-hidden="true">${st.tiers.map(x => `<i class="${x ? 'on' : ''}"></i>`).join('')}</span>${b ? bandChip(b) : '<span class="band-chip" aria-hidden="true">–</span>'}</button>`; }).join('');
}
$('flist').addEventListener('click', ev => { const b = ev.target.closest('[data-f]'); if (b) { SEL = { floor: +b.dataset.f }; renderMap(); } });
function renderTop() {
  const rk = TM.rankRows(TM.rowsOf(db)).slice(0, 5);
  $('topteams').innerHTML = `<h2>Top teams</h2>${rk.length ? `<table class="board"><tr><th>#</th><th>Team</th><th>Points</th></tr>${rk.map(r => `<tr class="${r.rank === 1 ? 'top1' : ''}"><td>${r.rank}</td><td class="team">${esc(r.team)}</td><td>${r.points}</td></tr>`).join('')}</table>` : '<p class="note">Add a team in Teams to start a leaderboard.</p>'}<p class="note dim" style="margin-top:6px">This board only knows this browser. Teams only, never students.</p><div class="acts" style="margin-top:8px"><button class="alt sm" data-view-go="teams">Teams</button></div>`;
}
$('topteams').addEventListener('click', ev => { if (ev.target.closest('[data-view-go]')) show('teams'); });

// ---------- the door gate: play the dominant chord ----------
const DOOR = { id: null, presses: [], hint: false, tries: 0, timer: 0, opened: false };
function drawDoor(open) { const c = $('doorc'), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, 72, 88); g.drawImage(CC.stages.doorArt(open).c, 0, 0); }
function doorSlots() { const d = WM.doorChord(DOOR.id), g = WM.gate(DOOR.id, DOOR.presses, performance.now()); $('doors').innerHTML = d.notes.map((n, k) => `<b class="${g.have.includes(n) ? 'on' : ''}">${g.have.includes(n) || DOOR.hint ? esc(nice(n)) : '?'}</b>`).join(''); return g; }
function openDoor(id) {
  const d = WM.doorChord(id); Object.assign(DOOR, { id, presses: [], hint: false, tries: 0, opened: false });
  $('doorh').textContent = `The door to ${nice(WM.label(id))} is shut`;
  $('doort').innerHTML = `Play the dominant chord to enter this key: <b>${esc(nice(d.sym))}</b>, the V chord. Press its notes together on your keyboard, your MIDI keys or the keys below.`;
  $('doorf').textContent = 'The door stays shut until all three notes are played within three seconds.'; $('doorhint').disabled = false; drawDoor(false); doorSlots();
  CC.hooks.press = doorPress; CC.hooks.keys = (ev, k) => { if (k === 'escape') { closeDoor(); return true; } return false; };
  $('door').classList.add('show'); $('doorhint').focus();
}
function closeDoor() { clearTimeout(DOOR.timer); DOOR.id = null; CC.hooks.press = null; CC.hooks.keys = null; $('door').classList.remove('show'); renderMap(); }
function doorPress(pc) {
  if (!DOOR.id || DOOR.opened) return false;
  const now = performance.now(), d = WM.doorChord(DOOR.id); DOOR.presses.push({ pc, t: now }); clearTimeout(DOOR.timer);
  const g = doorSlots();
  if (g.open) { DOOR.opened = true; $('doorf').textContent = 'The door swings open!'; drawDoor(true); const id = DOOR.id; setTimeout(() => { const t = team(); t.state = WM.openDoor(t.state, id); saveDb(); closeDoor(); MSG = ''; const r = WM.travel(ctxNow(), id); if (r.ok && !r.same) walk(r.path, r.ms, () => arrive(id)); }, 800); return true; }
  if (!d.pcs.includes(pc)) $('doorf').textContent = `${PCN[pc]} is not in ${nice(d.sym)}. The door stays shut. It needs ${d.notes.map(nice).join(' – ')}.`;
  else $('doorf').textContent = `${g.have.map(nice).join(' and ')} played. Still needs ${g.missing.map(nice).join(' and ')}.`;
  DOOR.timer = setTimeout(() => { if (!DOOR.id || DOOR.opened) return; DOOR.tries++; DOOR.presses = []; if (DOOR.tries >= 2) DOOR.hint = true; doorSlots();
    $('doorf').textContent = `Too slow. The door stays shut. It needs ${nice(d.sym)}: ${d.notes.map(nice).join(' – ')} together. Try again, or stay here and play a floor.`; }, 3200);
  return true;
}
$('doorhint').onclick = () => { DOOR.hint = true; doorSlots(); $('doorf').textContent = `The notes are ${WM.doorChord(DOOR.id).notes.map(nice).join(' – ')}.`; };
$('doorstay').onclick = closeDoor;

// ---------- the boss file (criterion A evidence) ----------
const BF = { i: 0, answered: false };
function openBest(i) {
  const st = STAGES[stageOf(i)], b = BEST[i], t = team(); BF.i = i; BF.answered = !!t.ev.style[i];
  t.ev.bestiary[i] = true; saveDb();
  $('besth').textContent = st.n; const c = $('bestc'), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, 120, 96); const a = ART.bossArt(stageOf(i)); g.drawImage(a.body.c, Math.max(0, (120 - a.w) / 2) | 0, Math.max(0, 96 - a.h) | 0);
  $('bestw').textContent = `Where and when: ${b.where}`; $('bestl').textContent = `Listen for: ${b.listen}`; $('bestq').textContent = b.q;
  const opts = b.a.map((x, k) => ({ x, ok: k === 0 })).sort(() => Math.random() - .5), prior = t.ev.style[i];
  $('bestopts').innerHTML = opts.map((o, k) => `<button data-ok="${o.ok ? 1 : 0}" ${BF.answered ? 'disabled' : ''} class="${BF.answered && o.ok ? 'ok' : ''}">${k + 1}. ${esc(o.x)}</button>`).join('');
  $('bestfb').textContent = BF.answered ? (prior.ok ? 'You answered this one correctly.' : 'Answered already. The right answer is marked.') : '';
  $('best').classList.add('show'); $('bestclose').focus(); renderMap();
}
$('bestopts').addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b || BF.answered) return; BF.answered = true; const ok = b.dataset.ok === '1';
  $('bestopts').querySelectorAll('button').forEach(x => { if (x.dataset.ok === '1') x.classList.add('ok'); else if (x === b) x.classList.add('bad'); x.disabled = true; });
  team().ev.style[BF.i] = { ok }; saveDb(); $('bestfb').textContent = ok ? 'Right. Note it in your journal.' : 'Not this time. The right answer is marked.';
});
$('bestclose').onclick = () => { $('best').classList.remove('show'); refresh(); };
addEventListener('keydown', ev => { if (ev.key === 'Escape') { if ($('best').classList.contains('show')) $('bestclose').click(); } });

// ---------- Teams (teacher) ----------
function teamStats(t) { const rows = TM.rowsFor(t); return { attempts: t.attempts.length, cleared: FLOORS.filter((f, i) => WM.cleared(t.state.prog, i)).length, rows }; }
function renderTeams() {
  if (VIEW !== 'teams') return;
  const used = new Set(db.order);
  $('tsug').innerHTML = TM.SUGGEST.filter(l => !used.has(TM.slug(l))).map(l => `<button class="alt sm" data-sug="${esc(l)}">${esc(l)}</button>`).join('');
  $('tlist').innerHTML = db.order.map(id => { const t = db.teams[id], st = teamStats(t), solo = id === TM.SOLO;
    return `<div class="trow"><div><div class="nm">${esc(t.label)}${id === db.current ? ' · this laptop' : ''}${solo ? ' <span class="dim">(testing, not ranked)</span>' : ''}</div><div class="note">${st.attempts} attempt${st.attempts === 1 ? '' : 's'} · ${st.cleared} of ${FLOORS.length} floors cleared</div>${solo ? '' : `<div class="seats" aria-label="Parts by seat">${[1, 2, 3].map(n => `<span>Seat ${n}: ${TM.seatPart(t, n)}</span>`).join('')}</div>`}</div>
      <div class="acts">${solo ? '' : `<button class="alt sm" data-rot="${esc(id)}">Rotate parts</button>`}${id === db.current ? '' : `<button class="alt sm" data-use="${esc(id)}">Use here</button>`}${solo ? '' : `<button class="bad sm" data-del="${esc(id)}" aria-label="Remove ${esc(t.label)}">Remove</button>`}</div></div>`; }).join('');
  renderBoard(); renderGrades(); renderSrv();
  $('unlock2').checked = !!S.unlock;
  const sel = $('gsel'), keep = sel.value; sel.innerHTML = db.order.map(id => `<option value="${esc(id)}">${esc(db.teams[id].label)}</option>`).join(''); sel.value = db.teams[keep] ? keep : db.current;
}
function addTeam(label) { const r = TM.addTeam(db, label); $('terr').textContent = r.ok ? '' : r.msg; if (r.ok) { saveDb(); $('tadd').value = ''; S.seat = 0; refresh(); } }
$('taddbtn').onclick = () => addTeam($('tadd').value);
$('tadd').addEventListener('keydown', ev => { if (ev.key === 'Enter') addTeam($('tadd').value); });
$('tsug').addEventListener('click', ev => { const b = ev.target.closest('[data-sug]'); if (b) addTeam(b.dataset.sug); });
$('tlist').addEventListener('click', ev => {
  const r = ev.target.closest('[data-rot]'), u = ev.target.closest('[data-use]'), d = ev.target.closest('[data-del]');
  if (r) { db.teams[r.dataset.rot] = TM.rotate(db.teams[r.dataset.rot]); saveDb(); refresh(); }
  else if (u) { db.current = u.dataset.use; S.seat = 0; saveDb(); refresh(); }
  else if (d && confirm(`Remove ${db.teams[d.dataset.del].label} and its progress from this browser?`)) { TM.removeTeam(db, d.dataset.del); saveDb(); refresh(); }
});

// leaderboard: local to this browser unless a class server is connected (it pushes the team rows as they arrive)
function renderBoard() {
  const N = G.NET, server = !!(N.on && N.board), rows = server ? N.board : TM.rowsOf(db), rk = TM.rankRows(rows);
  $('lbnote').textContent = server ? 'Class board from the server: every team that has posted a result.' : 'Local board: this browser only. Teams on other laptops appear here only when a class server is connected.';
  $('lb').innerHTML = rk.length ? `<tr><th>#</th><th>Team</th><th>Points</th><th>Best score</th><th>Harmony</th><th>Floors</th><th>Gain</th><th>Runs</th><th>Proposed levels</th><th>Last run</th></tr>` + rk.map(r => `<tr class="${r.rank === 1 ? 'top1' : ''}"><td>${r.rank}</td><td class="team">${esc(r.team)}</td><td><b>${r.points}</b></td><td>${r.best.score} <span class="dim">F${r.best.floor} ${esc(r.best.tier)}</span></td><td>${r.H == null ? '<span class="dim">not measured</span>' : Math.round(r.H) + '%'}</td><td>${r.cleared} of ${FLOORS.length}</td><td>${r.I == null ? '–' : '+' + Math.round(r.I * .3)}</td><td>${r.attempts}</td><td>${'ABCD'.split('').map(k => `<span class="pill" title="Criterion ${k}, proposed level">${k}${r.grade[k] == null ? '–' : r.grade[k]}</span>`).join(' ')}</td><td>${esc(new Date(r.updated).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }))}</td></tr>`).join('') : '<tr><td class="dim">No team has played yet. Add a team above, choose it at the top, and play a floor.</td></tr>';
  const mi = rk.filter(r => r.I != null && r.I > 0).sort((a, b) => b.I - a.I)[0];
  $('lbf').textContent = (mi ? `Most improved: ${mi.team} (+${Math.round(mi.I * .3)} points from first attempt to best). ` : '') + TM.FORMULA;
}

// grade proposals
function renderGrades() {
  const id = $('gsel').value || db.current, t = db.teams[id] || team(), p = AS.propose(t), dec = t.decision || {};
  const floors = AS.floors(t.attempts);
  $('gcard').innerHTML = 'ABCD'.split('').map(k => { const c = p[k], d = dec[k];
    return `<div class="crit${c.state === 'nee' ? ' nee' : ''}"><h3>${k} · ${esc(c.crit)}</h3>
      <div class="lv">${c.state === 'nee' ? 'Not enough evidence' : `${c.level}<small>band ${c.band}</small>`}</div>
      <p class="note">${c.evidence} event${c.evidence === 1 ? '' : 's'} so far (needs ${c.need})${c.confidence ? ' · confidence ' + c.confidence : ''}</p>
      <ul>${c.basis.map(b => `<li>${esc(b)}</li>`).join('')}</ul>
      <div class="st">${d ? (d.status === 'accepted' ? `You accepted level ${d.level}.` : `You set level ${d.level} (proposal was ${d.proposed ?? 'none'}).`) : 'No decision yet.'}</div>
      <div class="acts" style="margin-top:8px"><button class="go sm" data-acc="${k}" ${c.state === 'nee' ? 'disabled' : ''}>Accept proposal</button><select data-lv="${k}" aria-label="Your level for ${k}">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option value="${n}"${n === (d ? d.level : c.level ?? 4) ? ' selected' : ''}>${n}</option>`).join('')}</select><button class="alt sm" data-ovr="${k}">Override</button></div></div>`; }).join('') +
    `<div class="crit" style="grid-column:1/-1"><h3>What changed, floor by floor</h3>${floors.length ? `<table class="board"><tr><th>Floor</th><th>Best</th><th>Latest</th><th>Runs</th><th>Change since last run</th></tr>${floors.map(f => { const c = AS.changes(t.attempts, f); return `<tr><td>${f + 1}</td><td>${c.bestScore}</td><td>${c.latestScore}</td><td>${c.n}</td><td>${c.items.filter(x => x.delta != null).map(x => esc(x.text)).join(' · ') || 'first run'}</td></tr>`; }).join('')}</table>` : '<p class="note">No runs yet.</p>'}</div>`;
}
$('gsel').addEventListener('change', renderGrades);
$('gcard').addEventListener('click', ev => {
  const t = db.teams[$('gsel').value] || team(), p = AS.propose(t), a = ev.target.closest('[data-acc]'), o = ev.target.closest('[data-ovr]');
  if (a) t.decision = AS.accept(t.decision || {}, a.dataset.acc, p); else if (o) t.decision = AS.override(t.decision || {}, o.dataset.ovr, p, +ev.target.parentElement.querySelector('select').value); else return;
  saveDb(); renderGrades();
});

// class server panel
function renderSrv() {
  const N = G.NET, q = N.q, st = $('srvst');
  $('srvhost').hidden = !N.on;
  if (!N.on) { st.textContent = N.msg; return; }
  const lob = N.lobby ? N.lobby.map(p => `${p.party || 'solo'} (${p.members.map(m => m.role || 'whole').join(', ')})`).join('; ') : '';
  st.innerHTML = `Connected to the <b>server clock</b> (not Ableton Link). ${q ? `<span class="pill ${q.grade}">clock ${q.grade}</span> round trip ${q.rtt.toFixed(0)} ms, offset ${q.offset.toFixed(0)} ms, jitter ${q.jitter.toFixed(0)} ms.` : 'Measuring the clock…'}${q && q.warn ? `<br><span class="warn">${esc(q.warn)}</span>` : ''}${q ? '<br><span class="dim">The school Wi-Fi clock is unproven. Test it with the room before relying on a shared start.</span>' : ''}${lob ? `<br>In the room: ${esc(lob)}.` : ''}${N.cls ? `<br>Class boss: ${Math.round(N.cls.hp)} of ${N.cls.max} HP${N.cls.dead ? ', defeated' : ''}.` : ''}`;
}
$('srvgo').onclick = async () => { const u = $('srvurl').value.trim(); if (!/^wss?:\/\//.test(u)) { G.NET.msg = 'Type the server address, like ws://192.168.1.20:8080'; renderSrv(); return; } await G.netConnect(u, $('srvview').checked); };
$('srvload').onclick = () => G.netHost('load'); $('srvstart').onclick = () => G.netHost('start');
$('unlock2').onchange = () => { S.unlock = $('unlock2').checked; $('unlock').checked = S.unlock; try { localStorage.setItem('chordcrew.v1', JSON.stringify(S)); } catch (e) { /* private mode */ } refresh(); };
$('exportbtn').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ exported: new Date().toISOString(), teams: db.order.map(id => db.teams[id]) }, null, 2)], { type: 'application/json' })); a.download = 'chord-crew-teams.json'; a.click(); $('tmsg').textContent = 'Downloaded. The file holds team labels and team totals only.'; };
$('wipebtn').onclick = () => { if (confirm('Clear every team, attempt and decision from this browser?')) { localStorage.removeItem('chordcrew.teams.v2'); localStorage.removeItem('chordcrew.prog'); location.reload(); } };

function renderPill() { const N = G.NET, q = N.q, el = $('netpill'); el.hidden = !(N.on && q); if (!el.hidden) { el.className = 'pill ' + q.grade; el.textContent = `server clock ${q.grade} · ${q.rtt.toFixed(0)} ms`; el.title = q.warn || 'The server clock is steady.'; } }
function refresh() { renderWho(); renderPill(); if (VIEW === 'map') renderMap(); else if (VIEW === 'teams') renderTeams(); }
CC.ui = { show, refresh, view: () => VIEW, openFloor, goTo, renderMap, state: () => ({ SEL }) };

// start-up
(async () => {
  try { const r = await fetch('api/health', { cache: 'no-store' }); if (r.ok && (await r.json()).chordcrew) { $('srvurl').value = location.origin.replace(/^http/, 'ws'); $('srvst').textContent = 'This page is served by a Chord Crew server. Press Connect to join its clock.'; G.NET.msg = $('srvst').textContent; } } catch (e) { /* static hosting: no server, which is fine */ }
})();
const q = new URLSearchParams(location.search);
if (q.get('team')) { const r = TM.addTeam(db, q.get('team')); if (!r.ok) { const id = TM.slug(String(q.get('team'))); if (db.teams[id]) db.current = id; } saveDb(); }
G.init(); renderWho(); selectNode(wmStart());
function wmStart() { const c = ctxNow(), r = WM.recommend(c); return r ? r.node : c.at; }
const rec0 = WM.recommend(ctxNow()); if (rec0) SEL = { floor: rec0.floor };
renderMap();
})();
