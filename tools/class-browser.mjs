// Simulated class user test, in real Chrome (tools/cdp.mjs): a teacher laptop, one team laptop and a projector board page,
// against a real server/server.js that this script starts (free port, throwaway LOGS_DIR).
// It is a script driving the real pages, NOT a real class: no student, no school Wi-Fi, no audio listened to.
//
//   node tools/class-browser.mjs        -> docs/shots/class-user-test.txt and docs/shots/class-*.png   (exit 1 on any failure)
//   PODIUM_URL=http://127.0.0.1:8793 node tools/class-browser.mjs    also bridges to a throwaway podium and shows its board
//
// 1 Teacher, no server: Teams, eight labels, a refused name/ID, pick one, the local board.
// 2 Teacher, no server: map -> floor card -> tier -> start -> result -> Teams/leaderboard.
// 3 Class server: teacher joins as the projector laptop, seven other teams are headless clients (rows only), Team 3 is a real page.
// 4 Shared load, shared start, Team 3 plays Floor 1 and its result lands; the board has eight rows and no names.
// 5 A team drops, the clock warning (injected, not measured), and the server goes away.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { launch } from './cdp.mjs';
import { connect } from '../public/net.js';
import { CC } from '../test/load.js';

const PODIUM = (process.env.PODIUM_URL || '').replace(/\/+$/, ''), TM = CC.teams, OUT = new URL('../docs/shots/', import.meta.url).pathname, SHOT = n => `${OUT}class-${n}`;
const lines = [], say = s => { lines.push(s); console.log(s); };
const results = []; const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); say(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const logs = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-user-'));
const server = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT: '0', LOGS_DIR: logs, PODIUM_URL: PODIUM }, stdio: ['ignore', 'pipe', 'inherit'] });
const port = await new Promise((ok, bad) => { server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) ok(+m[1]); }); setTimeout(() => bad(new Error('no server')), 8000); });
const HTTP = `http://127.0.0.1:${port}`, WS = `ws://127.0.0.1:${port}`, LABELS = Array.from({ length: 8 }, (_, i) => `Team ${i + 1}`);
// a bot presses the root of each chord on the beat (both laptops default to the root part)
const botRoot = `(()=>{ if(window.__bot) return; const D=CC.game.debug; window.__bot=setInterval(()=>{ const G=D.G(), ac=D.ac(); if(!G||!G.on||!ac) return; const now=ac.currentTime;
  for(const e of G.ev){ if(e.listen||e.res||e.t-now>0.01||now-e.t>0.1) continue; if(e.hit.root==null) CC.game.press(e.c.parts[0].pc,48+e.c.parts[0].pc); } },8); })()`;
const fast = `CC.game.S.loops=1; CC.game.S.bpm=200; CC.game.S.listen=false; CC.game.S.riddles=false; for (const [id,v] of [['loops',1],['bpm',200]]) document.getElementById(id).value=v; for (const id of ['listen','riddles']) { document.getElementById(id).checked=false; document.getElementById(id).dispatchEvent(new Event('change')); } 1`;
const teacher = await launch({ port: 9351 }), team = await launch({ port: 9352 }), board = await launch({ port: 9353 });
say(`# Simulated user test: a script drove real Chrome pages against a real server on localhost${PODIUM ? ' and a throwaway podium' : ''}. Not a real class. Run ${new Date().toISOString().slice(0, 16)}Z.`);
const heads = [];   // headless "other teams": a label and a part, never a browser
try {
  for (const p of [teacher, team, board]) await p.viewport(1440, 900);
  const vps = [[1440, 900], [390, 844]];
  const shots = async (page, name, prep) => { for (const vp of vps) { await page.viewport(...vp); if (prep) await prep(); await page.sleep(350); await page.shot(`${SHOT(name)}-${vp[0]}x${vp[1]}.png`); } await page.viewport(1440, 900); };

  // ---------- 1 teacher laptop, no server: eight labels ----------
  say('== 1  Teacher laptop, no server: Teams, eight labels ==');
  await teacher.goto(`${HTTP}/`); await teacher.eval('localStorage.clear(); 1'); await teacher.goto(`${HTTP}/`);
  await teacher.eval('CC.ui.show("teams"); 1');
  for (const l of LABELS) { await teacher.eval(`document.getElementById("tadd").value=${JSON.stringify(l)}; document.getElementById("taddbtn").click(); 1`); }
  check('teams: eight labels Team 1 ... Team 8 are created, plus the Solo test team', await teacher.eval('document.querySelectorAll("#tlist .trow").length') === 9 && (await teacher.eval('[...document.querySelectorAll("#tlist .nm")].map(e=>e.textContent).join("|")')).includes('Team 8'));
  await shots(teacher, 'teacher-teams', () => teacher.eval('scrollTo(0,0); 1'));
  for (const bad of ['a.student@school.example', 'Jane Doe 20240117', 'Name: Jane Doe']) {
    await teacher.eval(`document.getElementById("tadd").value=${JSON.stringify(bad)}; document.getElementById("taddbtn").click(); 1`);
    check(`teams: "${bad}" is refused as a label`, /ID number|letters, numbers|Keep the label/.test(await teacher.eval('document.getElementById("terr").textContent')) && await teacher.eval('document.querySelectorAll("#tlist .trow").length') === 9);
  }
  await teacher.shot(`${SHOT('teacher-label-refused')}-1440x900.png`);
  await teacher.goto(`${HTTP}/`); await teacher.eval('CC.ui.show("teams"); document.querySelector("[data-use=team-1]").click(); 1');   // reload: the labels are kept in this browser, the refusal message is not
  check('teams: Team 1 is selected on this laptop (header and list agree)', await teacher.eval('document.getElementById("team").value') === 'team-1' && /Team 1 · this laptop/.test(await teacher.eval('document.getElementById("tlist").textContent')));
  check('board: with no run yet, the board says it is local to this browser and has no rows', /this browser only/i.test(await teacher.eval('document.getElementById("lbnote").textContent')) && await teacher.eval('document.querySelectorAll("#lb tr").length') === 1);

  // ---------- 2 teacher laptop, no server: the whole local flow ----------
  say('\n== 2  Teacher laptop, no server: map -> floor card -> tier -> start -> result -> Teams ==');
  await teacher.eval('CC.ui.show("map"); 1'); await teacher.sleep(400);
  await shots(teacher, 'teacher-map');
  await teacher.click('#flist [data-f="0"]'); await teacher.sleep(200);
  check('map: the floor list opens the Floor 1 card with its boss, progression and three tiers', /Floor 1/.test(await teacher.eval('document.querySelector("#card h2").textContent')) && await teacher.eval('document.querySelectorAll("#card [data-play]").length') === 3);
  await teacher.click('#card [data-play="0,0"]'); await teacher.sleep(300);
  check('tier: Novice opens the play screen on Floor 1', await teacher.eval('CC.ui.view()') === 'play' && /Floor 1/.test(await teacher.eval('document.getElementById("fhead").textContent')) && /Novice/.test(await teacher.eval('document.getElementById("fhead").textContent')));
  await teacher.eval(fast); await teacher.eval('document.getElementById("go").click(); 1'); await teacher.sleep(300); await teacher.eval(botRoot);
  check('start: the Start button starts a local run', await teacher.waitFor('CC.game.isOn()', 4000));
  check('result: the run finishes with a score on the end screen', await teacher.waitFor('document.getElementById("end").classList.contains("show")', 40000) && /Score \d+/.test(await teacher.eval('document.getElementById("endpct").textContent')), await teacher.eval('document.getElementById("endpct").textContent'));
  await teacher.shot(`${SHOT('teacher-result')}-1440x900.png`);
  await teacher.eval('clearInterval(window.__bot); window.__bot=0; document.getElementById("close").click(); CC.ui.show("teams"); 1'); await teacher.sleep(500);
  check('teams: the local board now has one row, Team 1, and no Solo row', await teacher.eval('document.querySelectorAll("#lb tr").length') === 2 && /Team 1/.test(await teacher.eval('document.getElementById("lb").textContent')) && !/Solo/.test(await teacher.eval('document.getElementById("lb").textContent')));
  check('teams: the board still says local (this browser only)', /this browser only/i.test(await teacher.eval('document.getElementById("lbnote").textContent')));
  await shots(teacher, 'teacher-board-local', () => teacher.eval('document.getElementById("lb").scrollIntoView(); scrollBy(0,-90); 1'));

  // ---------- 3 class server: teacher, seven headless teams, one real team page ----------
  say('\n== 3  Class server: teacher joins as the projector laptop; Team 3 is a real page; seven other teams are headless clients ==');
  await teacher.eval('document.getElementById("srvview").checked = true; document.getElementById("srvgo").click(); 1');
  check('teacher laptop: connects as the viewer and shows host buttons', await teacher.waitFor('CC.game.NET.on && CC.game.NET.viewer && !document.getElementById("srvhost").hidden', 15000));
  const others = LABELS.filter(l => l !== 'Team 3'), mkRow = (label, k) => { const t = TM.newTeam(label); t.attempts.push({ id: 'a' + k, floor: 0, tier: 0, role: 'root', total: 16, made: 6 + k, tight: 3 + (k >> 1), errMs: 70 - k * 6, harmony: null, streak: 3 + k, completed: true, win: 6 + k >= 11, t: Date.now() }); if (6 + k >= 11) t.state.prog[0] = 1; return TM.rowsFor(t)[0]; };
  for (const [k, label] of others.entries()) { const n = connect(WS, { party: label, role: 'root' }); await new Promise(r => n.on('open', r)); heads.push({ label, n, row: mkRow(label, k) }); }
  await wait(300);
  await team.goto(`${HTTP}/?team=${encodeURIComponent('Team 3')}`);
  await team.eval('CC.ui.show("teams"); document.getElementById("srvgo").click(); 1');
  check('team page: Team 3 joins the server and shows a server clock with rtt, offset and a grade', await team.waitFor('CC.game.NET.on && CC.game.NET.q', 15000) && /server clock/.test(await team.eval('document.getElementById("srvst").textContent')) && /round trip \d+ ms, offset -?\d+ ms/.test(await team.eval('document.getElementById("srvst").textContent')), (await team.eval('document.getElementById("srvst").textContent')).slice(0, 150));
  await teacher.sleep(600);
  const room = await teacher.eval('document.getElementById("srvst").textContent');
  check('teacher: "In the room" lists all eight teams by label and part, with no names', LABELS.every(l => room.includes(l)) && !/@/.test(room), room.replace(/^.*In the room: /, 'In the room: ').slice(0, 170));
  for (const h of heads) h.n.send({ t: 'result', row: h.row });
  await wait(500);

  // ---------- 4 shared load, shared start, result ----------
  say('\n== 4  Shared floor, shared start, result ==');
  await teacher.eval('CC.game.pick(0, 0); CC.ui.show("teams"); document.getElementById("srvload").click(); 1');
  check('shared load: Team 3\'s page jumps to Floor 1 Novice when the teacher loads it', await team.waitFor('CC.ui.view() === "play" && /Floor 1/.test(document.getElementById("fhead").textContent) && /Novice/.test(document.getElementById("fhead").textContent)', 8000));
  await teacher.sleep(300);
  const boss0 = await teacher.eval('CC.game.NET.cls && [CC.game.NET.cls.hp, CC.game.NET.cls.max]');
  check('boss: the class boss is 800 HP for eight teams, shown on the teacher\'s Teams screen', boss0 && boss0[1] === 800 && /Class boss: 800 of 800 HP/.test(await teacher.eval('document.getElementById("srvst").textContent')), JSON.stringify(boss0));
  await team.eval(fast);
  await teacher.eval('document.getElementById("srvstart").click(); 1');
  check('shared start: Team 3\'s page starts on the server\'s start message and the teacher\'s page does not play', await team.waitFor('CC.game.isOn()', 8000) && !(await teacher.eval('CC.game.isOn()')));
  await team.eval(botRoot); await team.sleep(5500);
  await team.shot(`${SHOT('team-floor')}-1440x900.png`);
  check('team page: the header shows the server clock pill during the fight', /server clock (good|fair|poor)/.test(await team.eval('document.getElementById("netpill").textContent')), await team.eval('document.getElementById("netpill").textContent'));
  check('result: Team 3\'s run finishes on its own laptop', await team.waitFor('document.getElementById("end").classList.contains("show")', 40000) && /Score \d+/.test(await team.eval('document.getElementById("endpct").textContent')), await team.eval('document.getElementById("endpct").textContent'));
  await team.sleep(900);
  await team.shot(`${SHOT('team-result')}-1440x900.png`);
  const bossEnd = await teacher.eval('JSON.stringify(CC.game.NET.cls)');
  check('boss: the teacher\'s page followed the shared boss down from 800', JSON.parse(bossEnd).hp < 800, bossEnd);

  // ---------- 5 the board ----------
  say('\n== 5  The class board: eight rows, no names ==');
  const doc = await (await fetch(`${HTTP}/api/leaderboard`)).json(), blob = JSON.stringify(doc);
  check('api: /api/leaderboard has eight rows, Team 1 ... Team 8, never a Solo row', doc.rows.length === 8 && LABELS.every(l => doc.rows.some(r => r.team === l)) && !/Solo/.test(blob), doc.rows.map(r => `${r.team}:${r.score}`).join(' '));
  check('api: rows are exactly the team-row fields, with no name, email or student', doc.rows.every(r => Object.keys(r).sort().join() === [...TM.ROW_KEYS].sort().join()) && !/"(name|email|student|id)"|@/i.test(blob));
  await teacher.eval('CC.ui.show("teams"); 1'); await teacher.sleep(500);
  check('teacher: the Teams screen shows "Class board from the server" with eight rows and no names', /Class board from the server/.test(await teacher.eval('document.getElementById("lbnote").textContent')) && await teacher.eval('document.querySelectorAll("#lb tr").length') === 9, await teacher.eval('[...document.querySelectorAll("#lb td.team")].map(e=>e.textContent).join(", ")'));
  await shots(teacher, 'teacher-board-class', () => teacher.eval('document.getElementById("lb").scrollIntoView(); scrollBy(0,-90); 1'));
  await board.goto(`${HTTP}/leaderboard`); await board.sleep(3400);
  check('projector page: /leaderboard shows eight team rows, no Solo and no names', await board.eval('document.querySelectorAll("#t tr").length') === 9 && !/Solo|@/.test(await board.eval('document.getElementById("t").textContent')), await board.eval('[...document.querySelectorAll("#t td.team")].map(e=>e.textContent).join(", ")'));
  await shots(board, 'projector-board');
  if (PODIUM) {
    await wait(1200); await board.goto(`${PODIUM}/leaderboard`); await board.sleep(3500);
    const pd = await (await fetch(`${PODIUM}/api/leaderboard`)).json(), txt = await board.eval('document.body.innerText');
    check('podium page: podium\'s own /leaderboard shows the eight teams (bridged from the game server), no Solo and no names', pd.teams.length === 8 && LABELS.every(l => txt.includes(l)) && !/Solo|@/.test(txt), pd.teams.map(r => r.team).join(', '));
    await shots(board, 'podium-board'); await board.goto(`${HTTP}/leaderboard`); await board.sleep(3400);
  }
  const teamLb = await team.eval('CC.ui.show("teams"); 1'); await team.sleep(1500);
  check('team page: its own Teams screen shows the same class board, eight rows', /Class board from the server/.test(await team.eval('document.getElementById("lbnote").textContent')) && await team.eval('document.querySelectorAll("#lb tr").length') === 9);
  await shots(team, 'team-teams', () => team.eval('scrollTo(0,0); 1'));

  // ---------- 6 what the teacher sees when things go wrong ----------
  say('\n== 6  A team drops, a poor clock, and the server goes away ==');
  const before = await teacher.eval('document.getElementById("srvst").textContent');
  await team.eval('CC.game.NET.n.ws.close(); 1'); await teacher.sleep(700);
  const after = await teacher.eval('document.getElementById("srvst").textContent');
  check('drop: Team 3 closes its connection and leaves "In the room" on the teacher\'s screen', before.includes('Team 3') && !after.includes('Team 3') && after.includes('Team 8'), after.replace(/^.*In the room: /, 'In the room: ').slice(0, 150));
  check('drop: Team 3\'s page says it is disconnected and that local play is unaffected', /Disconnected\. Local play is unaffected/.test(await team.eval('document.getElementById("srvst").textContent')));
  await teacher.eval('CC.game.NET.q = { grade: "poor", rtt: 120, offset: -40, jitter: 10, warn: "The clock is poor: a shared start can be off by up to 60 ms and Harmony may be unfair. Try a wired link or a closer access point. Judging on each laptop is unaffected." }; CC.ui.refresh(); 1');
  check('clock: a poor clock shows a red "clock poor" pill and the warning text (the reading is INJECTED here: localhost cannot be poor)', /clock poor/.test(await teacher.eval('document.getElementById("srvst").textContent')) && /The clock is poor/.test(await teacher.eval('document.getElementById("srvst").textContent')) && /unproven/.test(await teacher.eval('document.getElementById("srvst").textContent')));
  await shots(teacher, 'teacher-clock-poor', () => teacher.eval('document.getElementById("srvst").scrollIntoView(); scrollBy(0,-140); 1'));
  server.kill(); await wait(700);
  check('server absent: the teacher\'s page says "Disconnected. Local play is unaffected." and hides the host buttons', await teacher.waitFor('/Disconnected/.test(document.getElementById("srvst").textContent) && document.getElementById("srvhost").hidden', 6000), await teacher.eval('document.getElementById("srvst").textContent'));
  await team.eval('CC.ui.show("map"); CC.game.pick(0, 0); 1'); await team.eval(fast); await team.eval('CC.game.start(); 1');
  check('server absent: a team can still start and play a local run on its own laptop', await team.waitFor('CC.game.isOn()', 4000));
  await team.eval('CC.game.stop(); 1');
  await board.sleep(3400);
  check('server absent: the projector board says no server was found, and shows no stale rows', /No Chord Crew server found/.test(await board.eval('document.getElementById("s").textContent')) && await board.eval('document.querySelectorAll("#t tr").length') === 0);
  await board.shot(`${SHOT('projector-no-server')}-1440x900.png`);
  const bad = await teacher.eval('(async()=>{ await CC.game.netConnect("ws://127.0.0.1:9", false); await new Promise(r=>setTimeout(r,1200)); return CC.game.NET.msg; })()');
  check('server absent: connecting to a dead address ends on a plain message, not a crash', /Could not reach that server|Disconnected\. Local play is unaffected/.test(bad), bad);
  check('no console errors in the teacher, team or projector page', teacher.errors.length + team.errors.length + board.errors.length === 0, [...teacher.errors, ...team.errors, ...board.errors].join(' | ').slice(0, 300));
} catch (e) { check('the user test ran to the end', false, String(e && e.stack || e).slice(0, 400)); }
finally { for (const h of heads) try { h.n.ws.close(); } catch (e) { /* gone */ } await teacher.close(); await team.close(); await board.close(); server.kill(); fs.rmSync(logs, { recursive: true, force: true }); }
const failed = results.filter(r => !r.ok);
say(`\n${results.length - failed.length} of ${results.length} user-test checks passed. Simulated: a script drove real Chrome pages; no real class, device, Wi-Fi or audio.`);
fs.writeFileSync(`${OUT}class-user-test.txt`, lines.join('\n') + '\n');
process.exit(failed.length ? 1 : 0);
