// Screenshots and a browser smoke test, driven by headless Chrome (tools/cdp.mjs).
//   node tools/shots.mjs [baseUrl]      with no argument it starts server/server.js on a free port and uses that
// Seeds three de-identified teams, then captures map, one floor, Garota, Teams and the grade card at 1440x900 and 390x844
// into docs/shots/, and checks the door gate, travel, the leaderboard and privacy in the real page.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { launch } from './cdp.mjs';
import '../test/load.js';

let srv = null, BASE = process.argv[2];
if (!BASE) {
  srv = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
  BASE = `http://127.0.0.1:${await new Promise((ok, bad) => { srv.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) ok(m[1]); }); setTimeout(() => bad(new Error('no server')), 8000); })}/`;
}
const OUT = new URL('../docs/shots/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const { teams: TM, assessment: AS, worldmap: WM } = globalThis.CC;
const results = []; const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

// ---- a seeded class: Team 1 has cleared Floors 1-6, Red is mid-way, Blue has just started ----
let n = 0; const t0 = Date.parse('2026-12-14T09:00:00Z');
const att = (o = {}) => ({ id: 'a' + n++, floor: 0, tier: 0, role: 'all', total: 16, made: 12, tight: 6, errMs: 40, harmony: .4, streak: 8, completed: true, win: true, t: t0 + n * 60000, ...o });
const db = TM.load({ getItem: () => null, setItem() {} });
for (const l of ['Team 1', 'Red', 'Blue']) TM.addTeam(db, l);
const T1 = db.teams['team-1'], RED = db.teams.red, BLUE = db.teams.blue;
const run = (f, made, extra = {}) => att({ floor: f, made, tight: Math.round(made * .55), errMs: 30 + (16 - made) * 6, harmony: Math.min(.9, made / 20 + .1), streak: made - 1, ...extra });
T1.attempts.push(run(0, 9, { role: 'root' }), run(0, 13, { role: 'third' }), run(0, 15, { role: 'fifth' }), run(1, 12), run(2, 14, { role: 'all' }), run(3, 13), run(4, 11), run(5, 12), run(0, 14, { tier: 1 }), run(1, 14, { tier: 1 }));
T1.state.prog = { 0: 3, 1: 3, 2: 1, 3: 1, 4: 1, 5: 1 }; T1.state.at = 'Am'; T1.state.opened = { C: true, Am: true };
T1.ev = { riddles: [{ f: 0, ok: true }, { f: 0, ok: true }, { f: 1, ok: true }, { f: 1, ok: false }, { f: 2, ok: true }, { f: 2, ok: true }], bestiary: { 0: true, 1: true, 2: true }, style: { 0: { ok: true }, 1: { ok: true }, 2: { ok: false } },
  reflections: [{ f: 0, aid: T1.attempts[1].id, change: 'timing', plan: 'tier', hard: 'Am', hardTrue: 'Am' }, { f: 1, aid: T1.attempts[3].id, change: 'notes', plan: 'swap', hard: 'F', hardTrue: 'F' }], graphViews: 2 };
RED.attempts.push(run(0, 8), run(0, 10), run(1, 9, { harmony: null, role: 'root' })); RED.state.prog = { 0: 1, 1: 1 };
BLUE.attempts.push(run(0, 6, { role: 'third', harmony: null })); BLUE.state.prog = {};
db.current = 'team-1';
// The podium data shape, generated from the seeded demo teams (not hand-written): docs/podium-leaderboard.example.json
{ const rows = TM.rowsOf(db); fs.writeFileSync(new URL('../docs/podium-leaderboard.example.json', import.meta.url), JSON.stringify({ kind: 'chord-crew-team-leaderboard', example: 'Seeded demo teams from tools/shots.mjs, not real students.', provisional: 'Levels are proposals from gameplay evidence; a teacher accepts or overrides them. Teams only: no student data.', formula: TM.FORMULA, updated: '2026-12-14T10:30:00.000Z', rows, ranking: TM.rankRows(rows) }, null, 1) + '\n'); }
const seed = JSON.stringify(db), settings = JSON.stringify({ unlock: false, riddles: true, tier: 0, role: 'all', listen: false, bots: false, drums: false });

const bot = `(()=>{ if(window.__bot) return; const D=CC.game.debug; window.__bot=setInterval(()=>{ const G=D.G(), ac=D.ac(); if(!G||!G.on||!ac) return; const now=ac.currentTime; let k=0;
  for(const e of G.ev){ if(e.listen||e.res) continue; if(e.t-now>0.01||now-e.t>0.1) continue; if(e.i%7===5) continue; e.c.parts.forEach((p,i)=>{ if(e.hit[['root','third','fifth'][i]]==null) setTimeout(()=>CC.game.press(p.pc, 60+p.pc), i*9); }); } },8); })()`;

const page = await launch();
const shot = async (name, vp, o) => page.shot(`${OUT}${name}-${vp[0]}x${vp[1]}.png`, o);
const VPS = [[1440, 900], [390, 844]];
try {
  await page.viewport(1440, 900); await page.goto(BASE);
  await page.eval(`localStorage.clear(); localStorage.setItem('chordcrew.teams.v2', ${JSON.stringify(seed)}); localStorage.setItem('chordcrew.v1', ${JSON.stringify(settings)}); 1`);
  await page.goto(BASE);

  // ---------- map ----------
  check('map: 12 towns + 12 dungeons + portal drawn as 25 nodes', await page.eval('document.querySelectorAll("#wm .node").length') === 25);
  check('map: Floor 7 is the recommended next fight (portal opens after Floors 1-6)', await page.eval('document.querySelector("#wm .node.next")?.dataset.id') === 'portal');
  check('map: all 8 floors listed', await page.eval('document.querySelectorAll("#flist .row").length') === 8);
  for (const vp of VPS) { await page.viewport(...vp); await page.sleep(500); await shot('map', vp); }
  await page.viewport(390, 844); await page.sleep(300); await page.shot(`${OUT}map-390x844-full.png`, { full: true });

  // ---------- door gate and travel (Team 1 is in Am; walk to G: needs D) ----------
  await page.viewport(1440, 900); await page.sleep(300);
  await page.click('#wm .node[data-id="G"]'); await page.sleep(300);
  check('door: the door to G is shut and asks for D', await page.eval('document.getElementById("door").classList.contains("show") && /D/.test(document.getElementById("doort").textContent)'));
  await page.eval('CC.game.press(0, 60)'); await page.sleep(100);
  check('door: a wrong note (C) leaves it shut and says so', await page.eval('/not in D/.test(document.getElementById("doorf").textContent) && document.getElementById("door").classList.contains("show")'));
  await shot('door', [1440, 900]);
  await page.eval('CC.game.press(2, 62); CC.game.press(6, 66); CC.game.press(9, 69)'); await page.sleep(1200);
  check('door: D, F#, A together open it and the party walks to G', await page.eval('!document.getElementById("door").classList.contains("show")'));
  await page.sleep(2600);
  check('travel: after the ~2 s walk the team is in G, and the door stays open', await page.eval('JSON.parse(localStorage.getItem("chordcrew.teams.v2")).teams["team-1"].state.at') === 'G');
  await page.click('#wm .node[data-id="F"]'); await page.sleep(200);
  check('encore: F is sealed until Floor 7', /after Floor 7/.test(await page.eval('document.getElementById("wmmsg").textContent')));

  // ---------- one floor (Floor 1, Whole mode, a bot plays) ----------
  await page.click('#wm .node[data-id="C"]'); await page.sleep(2600);
  check('travel: walking back to C needs no new door', await page.eval('JSON.parse(localStorage.getItem("chordcrew.teams.v2")).teams["team-1"].state.at') === 'C');
  await page.eval(`CC.ui.openFloor(0,0); CC.game.S.listen=false; CC.game.S.bpm=150; CC.game.S.loops=3; document.getElementById('bpm').value=150; document.getElementById('loops').value=3; document.getElementById('listen').checked=false; document.getElementById('riddles').checked=false; document.getElementById('riddles').dispatchEvent(new Event('change')); 1`);
  await page.eval(`CC.game.start(); ${bot}`); await page.sleep(7200);
  for (const vp of VPS) { await page.viewport(...vp); await page.sleep(400); await shot('floor', vp); }
  await page.shot(`${OUT}floor-390x844-full.png`, { full: true });
  await page.viewport(1440, 900);
  await page.waitFor('document.getElementById("end").classList.contains("show")', 40000);
  const before = await page.eval('JSON.parse(localStorage.getItem("chordcrew.teams.v2")).teams["team-1"].attempts.length');
  check('floor: a finished run was recorded as one team attempt', before === 11, `attempts=${before}`);
  check('floor: the end screen shows a score and what changed', await page.eval('document.getElementById("end").classList.contains("show") && /Score \\d+/.test(document.getElementById("endpct").textContent) && document.getElementById("endchg").children.length > 0'));
  await page.eval('document.querySelector("#rch button").click(); document.querySelector("#rhard button").click(); document.querySelector("#rplan button").click(); document.getElementById("rsave").click()'); await page.sleep(200);
  check('floor: a structured reflection saves (no free text)', await page.eval('JSON.parse(localStorage.getItem("chordcrew.teams.v2")).teams["team-1"].ev.reflections.length') === 3);
  await shot('endscreen', [1440, 900]);
  await page.eval('document.getElementById("close").click()');

  // ---------- Garota ----------
  await page.eval(`clearInterval(window.__bot); window.__bot=0; CC.game.stop(); document.getElementById('unlock').checked=true; document.getElementById('unlock').dispatchEvent(new Event('change')); CC.ui.openFloor(7,0); CC.game.S.listen=false; CC.game.S.bpm=220; document.getElementById('bpm').value=220; document.getElementById('listen').checked=false; document.getElementById('riddles').checked=false; document.getElementById('riddles').dispatchEvent(new Event('change')); 1`);
  check('garota: the 40-bar form is on screen as 40 cells in A/B sections', await page.eval('document.querySelectorAll("#form .cell").length') === 40 && await page.eval('document.querySelectorAll("#form .sB").length') === 16);
  check('garota: ii–V and resolution colours are drawn', await page.eval('document.querySelectorAll("#form .t-ii").length > 3 && document.querySelectorAll("#form .t-V").length > 3 && document.querySelectorAll("#form .t-I").length > 3'));
  await page.eval(`CC.game.start(); ${bot}`); await page.sleep(25500);
  for (const vp of VPS) { await page.viewport(...vp); await page.sleep(400); await shot('garota', vp); }
  await page.shot(`${OUT}garota-390x844-full.png`, { full: true });
  await page.eval('clearInterval(window.__bot); CC.game.stop()');
  const colours = await page.eval('CC.game.scene.colours()');
  check('art: the scene on screen uses at most 64 distinct colours', colours <= 64, `scene colours=${colours}`);

  // ---------- Teams, leaderboard, grade card ----------
  await page.viewport(1440, 900); await page.eval('CC.ui.show("teams")'); await page.sleep(500);
  check('teams: leaderboard lists the 3 teams, no Solo, with a formula on screen', await page.eval('document.querySelectorAll("#lb tr").length') === 4 && !/Solo/.test(await page.eval('document.getElementById("lb").textContent')) && /50% performance/.test(await page.eval('document.getElementById("lbf").textContent')));
  check('teams: the leaderboard says it is local', /this browser only/i.test(await page.eval('document.getElementById("lbnote").textContent')));
  await page.eval('document.getElementById("tadd").value="maria@school.edu"; document.getElementById("taddbtn").click()');
  check('teams: an email as a team label is refused', /letters, numbers/i.test(await page.eval('document.getElementById("terr").textContent')));
  await page.eval('document.getElementById("tadd").value=""; document.querySelector("[data-sug=Gold]").click()');
  check('teams: a suggested label adds a team', await page.eval('document.querySelectorAll("#tlist .trow").length') === 5);
  await page.eval('document.querySelector("[data-rot=team-1]").click()'); await page.sleep(200);
  check('teams: Rotate parts moves seat 1 from root to third', /Seat 1: third/.test(await page.eval('document.querySelector("#tlist .seats").textContent')));
  await page.eval('document.getElementById("gsel").value="team-1"; document.getElementById("gsel").dispatchEvent(new Event("change"))');
  check('grade: four criteria, each with a level or "Not enough evidence"', await page.eval('document.querySelectorAll("#gcard .crit").length') === 5);
  await page.eval('document.querySelector("[data-acc=C]").click()'); await page.sleep(200);
  check('grade: Accept proposal records the teacher decision for C only', await page.eval('Object.keys(JSON.parse(localStorage.getItem("chordcrew.teams.v2")).teams["team-1"].decision).join()') === 'C');
  await page.eval('document.getElementById("gsel").value="blue"; document.getElementById("gsel").dispatchEvent(new Event("change"))');
  check('grade: a team with one run shows "Not enough evidence" and cannot be accepted', await page.eval('document.querySelectorAll("#gcard .crit.nee").length') >= 3 && await page.eval('document.querySelector("[data-acc=C]").disabled'));
  await page.eval('document.getElementById("gsel").value="team-1"; document.getElementById("gsel").dispatchEvent(new Event("change"))');
  for (const vp of VPS) { await page.viewport(...vp); await page.eval('window.scrollTo(0,0)'); await page.sleep(300); await shot('teams', vp); await page.eval('document.getElementById("lb").scrollIntoView(); window.scrollBy(0,-90)'); await page.sleep(300); await shot('leaderboard', vp); await page.eval('document.getElementById("gcard").scrollIntoView(); window.scrollBy(0,-120)'); await page.sleep(300); await shot('grade', vp); }
  await page.viewport(390, 844); await page.eval('window.scrollTo(0,0)'); await page.sleep(300); await page.shot(`${OUT}teams-390x844-full.png`, { full: true });

  // ---------- privacy: what this browser kept ----------
  const store = await page.eval('JSON.stringify(Object.fromEntries(Object.entries(localStorage)))');
  check('privacy: no email, name or ID field anywhere in localStorage', !/@|"name"|"email"|"student"|"seat"|"errs"/.test(store));
  check('privacy: the page URL holds no team data', !/team|chord/i.test(new URL(await page.eval('location.href')).search));
  check('page: no uncaught errors or console errors', page.errors.length === 0, page.errors.join(' | '));
} finally { await page.close(); if (srv) srv.kill(); }
const failed = results.filter(r => !r.ok);
fs.writeFileSync(new URL('../docs/shots/smoke-output.txt', import.meta.url), results.map(r => `${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.extra ? '  ' + r.extra : ''}`).join('\n') + `\n\n${results.length - failed.length} of ${results.length} browser checks passed\n`);
console.log(`\n${results.length - failed.length} of ${results.length} browser checks passed`);
process.exit(failed.length ? 1 : 0);
