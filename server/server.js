// Chord Crew reference server (optional: the game is fully playable from static files without it).
// Serves ../public over HTTP and speaks the WebSocket protocol in docs/development-spec.md.
// Laptops judge their own notes; this server only combines them into team chords, the Harmony bonus and one
// shared boss, shares a start time on its own clock ("server clock", not Ableton Link), and keeps a team-only leaderboard.
//
// Privacy: teams are labels like "Team 1". Client names are ignored, per-note timing is used in memory to find Harmony
// and never stored, logged or sent on, and leaderboard rows are refused unless they are exactly the team-row shape.
//
//   npm install
//   npm start                 -> http://localhost:8080   (leaderboard page: /leaderboard.html, data: /api/leaderboard)
//   PORT=9000 npm start

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { toPodium } from './podium.js';
// The same pure modules the browser runs: one definition of a clean label, a valid row and the ranking formula.
for (const f of ['theory', 'content', 'worldmap', 'assessment', 'teams']) await import(`../public/${f}.js`);
const TM = globalThis.CC.teams;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const LOGS = process.env.LOGS_DIR ? path.resolve(process.env.LOGS_DIR) : path.join(ROOT, 'logs');   // LOGS_DIR: tests keep their own board, never the teacher's
const PORT = process.env.PORT === undefined ? 8080 : +process.env.PORT;
const HOST = process.env.HOST || undefined;   // HOST=127.0.0.1 keeps this behind Tailscale Serve (which needs the tailnet IP free)
const HARMONY_MS = 30;          // max spread of part errors for a Harmony chord
const RESOLVE_MS = +process.env.RESOLVE_MS || 400; // wait after a chord's first report for the other parts

// ---------- the team-only leaderboard ----------
const BOARD_FILE = path.join(LOGS, 'leaderboard.json');
const board = new Map();                    // "team|floor" -> row (team totals only)
try { for (const r of JSON.parse(fs.readFileSync(BOARD_FILE, 'utf8'))) { const v = TM.validRow(r); if (v) board.set(`${v.team}|${v.floor}`, v); } } catch (e) { /* none yet */ }
const rows = () => [...board.values()];
const saveBoard = () => { try { fs.mkdirSync(LOGS, { recursive: true }); fs.writeFileSync(BOARD_FILE, JSON.stringify(rows(), null, 1)); } catch (e) { /* read-only disk: keep serving from memory */ } };
const boardDoc = () => ({ kind: 'chord-crew-team-leaderboard', provisional: 'Levels are proposals from gameplay evidence; a teacher accepts or overrides them. Teams only: no student data.', formula: TM.FORMULA, updated: new Date().toISOString(), rows: rows(), ranking: TM.rankRows(rows()) });
// Optional bridge to the podium projector: PODIUM_URL=http://127.0.0.1:8792. A failure never blocks play.
const PODIUM_URL = (process.env.PODIUM_URL || '').replace(/\/+$/, '');
let podiumWarned = false;
async function pushPodium(row) {
  if (!PODIUM_URL) return;
  // Send the team aggregate, not the one floor just posted: a weeklong board ranks
  // each team's best run, so a later weaker floor must not replace a stronger one.
  const teams = TM.rankRows(rows());
  const rowsOut = teams.map(r => ({
    team: r.team, floor: r.best.floor, tier: r.best.tier, score: r.best.score,
    harmony: r.best.harmony, grade: r.grade, attempts: r.attempts, updated: r.updated,
  }));
  for (const bodyRow of rowsOut) {
    try {
      const r = await fetch(PODIUM_URL + '/api/leaderboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(toPodium(bodyRow)) });
      if (!r.ok && !podiumWarned) { console.error('podium leaderboard refused the result:', r.status); podiumWarned = true; }
    } catch (e) { if (!podiumWarned) { console.error('podium leaderboard unreachable; play continues'); podiumWarned = true; } }
  }
}

// ---------- static files and the small JSON API ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  let url; try { url = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400).end(); return; }
  if (url === '/api/health') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ chordcrew: true, clock: 'server' })); return; }
  if (url === '/api/leaderboard') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }).end(JSON.stringify(boardDoc())); return; }
  if (url === '/clicks.html' || url === '/clicks.js') { res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); return; }   // click test is realkiller-only
  if (url === '/leaderboard') url = '/leaderboard.html';
  const file = path.join(PUB, url === '/' ? 'index.html' : url);
  if (!file.startsWith(PUB + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(buf);
  });
});

// ---------- state ----------
const clients = new Map();                 // ws -> {party, role, viewer}
const game = { floor: null, tier: null, judged: 1, winMs: 110, base: 0, boss: { hp: 100, max: 100, dead: false }, chords: new Map(), session: null, roster: new Map() };

const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
const all = m => { for (const ws of clients.keys()) send(ws, m); };
const toParty = (party, m) => { for (const [ws, c] of clients) if (c.viewer || c.party === party) send(ws, m); };
const players = () => [...clients.values()].filter(c => !c.viewer);
const partyRoles = party => players().filter(c => c.party === party).map(c => c.role);
const partyNames = () => [...new Set(players().map(c => c.party))];

// A run's roster: which parts each team has when the teacher loads or starts. It is frozen for the run, so a laptop that drops
// leaves its part as a miss (not a smaller chord that still counts as made), and one that joins late changes nothing until
// the next run. A team with no part-playing laptop (a whole-chord laptop judges all three itself) is not in the roster.
// The shared boss is sized from the same roster: 100 HP per team.
function arm() {
  for (const ch of game.chords.values()) clearTimeout(ch.timer);
  game.chords.clear();
  game.roster = new Map(partyNames().map(p => [p, partyRoles(p).filter(r => TM.PARTS.includes(r))]).filter(([, r]) => r.length));
  const hp = 100 * Math.max(1, game.roster.size);
  game.boss = { hp, max: hp, dead: false };
  all({ t: 'boss', hp, max: hp, dead: false });
}

function lobby() {
  const parties = partyNames().map(p => ({ party: p, members: players().filter(c => c.party === p).map(c => ({ role: c.role })) }));
  all({ t: 'lobby', parties });
}

// ---------- CSV log: one row per team chord, never per person ----------
function log(row) {
  if (!game.session) return;
  fs.mkdirSync(LOGS, { recursive: true });
  const f = path.join(LOGS, `${game.session}.csv`);
  if (!fs.existsSync(f)) fs.writeFileSync(f, 'time,session,team,floor,tier,ev,result,harmony\n');
  fs.appendFileSync(f, row.map(v => (v ?? '')).join(',') + '\n');
}

// ---------- team chords ----------
function report(c, m) {
  const expected = game.roster.get(m.party);
  if (!expected) return;                                    // not in this run's roster: it joined after the start
  const key = `${m.party}:${m.ev}`;
  let ch = game.chords.get(key);
  if (!ch) {
    ch = { party: m.party, ev: m.ev, parts: {}, expected };
    ch.timer = setTimeout(() => resolve(key), RESOLVE_MS);
    game.chords.set(key, ch);
  }
  if (m.ok !== false && TM.PARTS.includes(m.part) && Number.isFinite(m.err)) ch.parts[m.part] = m.err;   // kept in memory only, to find the spread
  if (ch.expected.every(r => ch.parts[r] != null)) { clearTimeout(ch.timer); resolve(key); }
}

function resolve(key) {
  const ch = game.chords.get(key);
  if (!ch || ch.done) return;
  ch.done = true;
  const got = ch.expected.filter(r => ch.parts[r] != null), errs = got.map(r => ch.parts[r]);
  const made = got.length === ch.expected.length && got.length > 0;
  const crit = made && errs.every(e => Math.abs(e) <= game.winMs / 2);
  const harmony = made && ch.expected.length > 1 && Math.max(...errs) - Math.min(...errs) <= HARMONY_MS;
  let dmg = 0;
  if (made) dmg = game.base * (crit ? 1.25 : 1) * (harmony ? 1.3 : 1);
  else if (got.length) dmg = game.base * 0.4;
  const landed = Object.fromEntries(ch.expected.map(r => [r, ch.parts[r] != null]));   // which parts landed: no timing leaves the server
  toParty(ch.party, { t: 'chord', party: ch.party, ev: ch.ev, parts: landed, made, crit, harmony, dmg: +dmg.toFixed(2) });
  log([Date.now(), game.session, ch.party, game.floor, game.tier, ch.ev, made ? 'made' : got.length ? 'half' : 'miss', harmony ? 1 : 0]);
  ch.parts = {};                                                                      // the errors are gone once the chord is resolved
  if (dmg && !game.boss.dead) {
    game.boss.hp = Math.max(0, game.boss.hp - dmg);
    game.boss.dead = game.boss.hp <= 0;
    all({ t: 'boss', hp: +game.boss.hp.toFixed(2), max: game.boss.max, lastParty: ch.party, crit, harmony, dead: game.boss.dead });
  }
}

// ---------- messages ----------
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });
wss.on('connection', ws => {
  clients.set(ws, { party: null, role: null, viewer: false });
  send(ws, { t: 'board', rows: rows() });
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const c = clients.get(ws);
    switch (m.t) {
      case 'ping': send(ws, { t: 'pong', c0: m.c0, s: Date.now() }); break;
      case 'hello': {
        const lab = TM.cleanLabel(m.party);                        // "name" is ignored on purpose; the party must be a clean team label
        Object.assign(c, { party: m.party && lab.ok ? lab.label : null, role: TM.PARTS.includes(m.role) ? m.role : null, viewer: !!m.viewer });
        lobby(); break;
      }
      // Teacher (projector) messages: only a viewer may steer the class.
      case 'load': {
        if (!c.viewer) break;
        // m: {floor, tier, judged: number of judged chords in the chart, winMs}
        Object.assign(game, { floor: m.floor, tier: m.tier, judged: Math.max(1, m.judged | 0), winMs: m.winMs || 110 });
        game.base = 100 / (0.65 * game.judged);
        all({ t: 'load', floor: m.floor, tier: m.tier, chart: m.chart, seed: m.seed ?? Math.floor(Math.random() * 1e9) });
        arm();                                                     // size the boss now so the projector shows it before the start
        break;
      }
      case 'start': {
        if (!c.viewer) break;
        const at = Date.now() + (m.lead || 2000);
        const d = new Date();
        game.session = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(m.label || 'class').replace(/[^\w-]/g, '').slice(0, 24) || 'class'}`;
        arm();                                                     // a repeat with no new load is a fresh fight: fresh roster, chords, boss
        all({ t: 'start', at, bpm: m.bpm, bpc: m.bpc });
        break;
      }
      case 'end': if (c.viewer) all({ t: 'end', win: game.boss.dead, boss: game.boss }); break;
      case 'clear': if (c.viewer) { board.clear(); saveBoard(); all({ t: 'board', rows: [] }); } break;
      // Player messages:
      case 'hit': if (c.party) report(c, { ...m, party: c.party, part: m.part || c.role }); break;
      case 'power': if (c.party) toParty(c.party, { t: 'power', party: c.party, kind: m.kind, level: m.level }); break;
      case 'result': {                                             // a team's best on one floor: only the exact team-row shape is kept
        const row = TM.validRow(m.row);
        if (!row || (c.party && row.team !== c.party)) { send(ws, { t: 'rejected', why: 'not a team row' }); break; }
        // Three laptops share a label and each posts its own best: the board keeps the best of them, not whichever posted last.
        const k = `${row.team}|${row.floor}`, old = board.get(k);
        if (!old || row.score >= old.score) board.set(k, row);
        saveBoard(); all({ t: 'board', rows: rows() });
        void pushPodium(row);
        break;
      }
    }
  });
  ws.on('close', () => { clients.delete(ws); lobby(); });
});

const onListen = () => console.log(`Chord Crew server on http://${HOST || 'localhost'}:${server.address().port}  (WebSocket on the same port; server clock, not Ableton Link)`);
if (HOST) server.listen(PORT, HOST, onListen); else server.listen(PORT, onListen);
