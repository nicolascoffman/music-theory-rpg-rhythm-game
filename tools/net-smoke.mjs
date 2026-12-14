// End-to-end check of the optional class server with two real browsers: a teacher and a team laptop.
//   node tools/net-smoke.mjs      (starts server/server.js itself on a free port)
// The team joins, the teacher loads a floor and starts everyone together, the team plays (a bot presses the notes),
// and its result lands on the team-only leaderboard. Prints PASS/FAIL lines; exit code 1 on any failure.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { launch } from './cdp.mjs';

const results = []; const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const server = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
const port = await new Promise((ok, bad) => { server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) ok(+m[1]); }); setTimeout(() => bad(new Error('no server')), 8000); });
const HTTP = `http://127.0.0.1:${port}`;
const teacher = await launch({ port: 9341 }), team = await launch({ port: 9342 });
const bot = `(()=>{ const D=CC.game.debug; window.__bot=setInterval(()=>{ const G=D.G(), ac=D.ac(); if(!G||!G.on||!ac) return; const now=ac.currentTime;
  for(const e of G.ev){ if(e.listen||e.res||e.t-now>0.01||now-e.t>0.1) continue; if(e.hit.root==null) CC.game.press(e.c.parts[0].pc, 48+e.c.parts[0].pc); } },8); })()`;
const logsBefore = fs.existsSync('logs/leaderboard.json') ? fs.readFileSync('logs/leaderboard.json') : null;
try {
  await team.viewport(1440, 900); await teacher.viewport(1440, 900);
  await team.goto(`${HTTP}/?team=Red`); await teacher.goto(`${HTTP}/`);
  check('page: served by the Chord Crew server, which says so', /served by a Chord Crew server/.test(await team.eval('(document.getElementById("srvst")||{}).textContent || ""')) || await team.eval('!!CC.game.NET.msg'));
  await team.eval('CC.ui.show("teams"); document.getElementById("srvgo").click(); 1');
  check('team laptop: connects and shows a server clock with rtt, offset and a grade', await team.waitFor('CC.game.NET.on && CC.game.NET.q', 15000));
  const st = await team.eval('document.getElementById("srvst").textContent');
  check('team laptop: the status says "server clock" and not Link, and shows rtt/offset', /server clock/.test(st) && /round trip \d+ ms, offset -?\d+ ms/.test(st) && !/Ableton Link\)?\s*[^(]*connected/.test(st.replace(/not Ableton Link/g, '')), st.slice(0, 160));
  await teacher.eval('CC.ui.show("teams"); document.getElementById("srvview").checked = true; document.getElementById("srvgo").click(); 1');
  check('teacher laptop: connects as the viewer', await teacher.waitFor('CC.game.NET.on', 15000));
  await teacher.sleep(400);
  check('teacher laptop: host buttons appear', await teacher.eval('!document.getElementById("srvhost").hidden'));
  await team.eval(`CC.game.S.loops = 1; document.getElementById('loops').value = 1; document.getElementById('listen').checked = false; document.getElementById('bpm').value = 200; document.getElementById('riddles').checked = false; document.getElementById('riddles').dispatchEvent(new Event('change')); 1`);
  await teacher.eval('CC.game.pick(0, 0); 1'); await teacher.eval('CC.ui.show("teams"); document.getElementById("srvload").click(); 1');
  check('shared load: the team laptop jumps to Floor 1 Novice when the teacher loads it', await team.waitFor('CC.ui.view() === "play" && document.getElementById("fhead").textContent.includes("Floor 1")', 8000));
  await team.eval('document.getElementById("listen").checked = false; document.getElementById("bpm").value = 200; document.getElementById("loops").value = 1; document.getElementById("riddles").checked = false; 1');
  await teacher.eval('document.getElementById("srvstart").click(); 1');
  check('shared start: the team laptop starts on the server\'s start message', await team.waitFor('CC.game.isOn()', 8000));
  check('the teacher laptop does not play', !(await teacher.eval('CC.game.isOn()')));
  await team.eval(bot);
  check('result: a finished run posts a team row to the server', await team.waitFor('document.getElementById("end").classList.contains("show")', 40000));
  await team.sleep(800);
  const doc = await (await fetch(`${HTTP}/api/leaderboard`)).json();
  check('leaderboard: the server has Red, team only, in the shared row shape', doc.rows.length === 1 && doc.rows[0].team === 'Red' && doc.rows[0].floor === 1 && !('name' in doc.rows[0]), JSON.stringify(doc.rows[0]).slice(0, 140));
  await team.eval('CC.ui.show("teams"); 1'); await team.sleep(1800);
  check('leaderboard: the team screen shows the class board from the server, with Red on it', /Class board from the server/.test(await team.eval('document.getElementById("lbnote").textContent')) && /Red/.test(await team.eval('document.getElementById("lb").textContent')));
  check('harmony: one part judged alone is "not measured", never a zero', doc.rows[0].harmony === null, `harmony=${doc.rows[0].harmony}`);
  check('no console errors in either browser', teacher.errors.length === 0 && team.errors.length === 0, [...teacher.errors, ...team.errors].join(' | '));
  await team.shot('docs/shots/server-team-1440x900.png');
} finally { await teacher.close(); await team.close(); server.kill(); if (logsBefore) fs.writeFileSync('logs/leaderboard.json', logsBefore); else fs.rmSync('logs', { recursive: true, force: true }); }
const failed = results.filter(r => !r.ok);
fs.writeFileSync('docs/shots/net-smoke-output.txt', results.map(r => `${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.extra ? '  ' + r.extra : ''}`).join('\n') + `\n\n${results.length - failed.length} of ${results.length} server checks passed\n`);
console.log(`\n${results.length - failed.length} of ${results.length} server checks passed`); process.exit(failed.length ? 1 : 0);
