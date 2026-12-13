// Chord Crew reference sync server.
// Serves ../public over HTTP and speaks the WebSocket protocol in docs/development-spec.md.
// Laptops judge their own notes; this server only combines them into party chords,
// the Harmony bonus and one shared boss, and writes a CSV log.
//
//   npm install
//   npm start                 -> http://localhost:8080  (projector: http://<ip>:8080/#projector)
//   PORT=9000 npm start

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const LOGS = path.join(ROOT, 'logs');
const PORT = +process.env.PORT || 8080;
const HARMONY_MS = 30;          // max spread of part errors for a Harmony chord
const RESOLVE_MS = +process.env.RESOLVE_MS || 400; // wait after a chord's first report for the other parts

// ---------- static files ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(PUB, url === '/' ? 'index.html' : url);
  if (!file.startsWith(PUB)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(buf);
  });
});

// ---------- state ----------
const clients = new Map();                 // ws -> {id, name, party, role, viewer}
let nextId = 1;
const game = { floor: null, tier: null, judged: 1, winMs: 110, base: 0, boss: { hp: 100, max: 100, dead: false }, chords: new Map(), session: null };

const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
const all = m => { for (const ws of clients.keys()) send(ws, m); };
const toParty = (party, m) => { for (const [ws, c] of clients) if (c.viewer || c.party === party) send(ws, m); };
const players = () => [...clients.values()].filter(c => !c.viewer);
const partyRoles = party => players().filter(c => c.party === party).map(c => c.role);
const partyNames = () => [...new Set(players().map(c => c.party))];

function lobby() {
  const parties = partyNames().map(p => ({ party: p, members: players().filter(c => c.party === p).map(c => ({ name: c.name, role: c.role })) }));
  all({ t: 'lobby', parties });
}

// ---------- CSV log ----------
function log(row) {
  if (!game.session) return;
  fs.mkdirSync(LOGS, { recursive: true });
  const f = path.join(LOGS, `${game.session}.csv`);
  if (!fs.existsSync(f)) fs.writeFileSync(f, 'time,session,student,party,role,floor,tier,ev,result,err_ms,pc_played,held,harmony\n');
  fs.appendFileSync(f, row.map(v => (v ?? '')).join(',') + '\n');
}

// ---------- party chords ----------
function report(c, m) {
  const key = `${m.party}:${m.ev}`;
  let ch = game.chords.get(key);
  if (!ch) {
    ch = { party: m.party, ev: m.ev, parts: {}, expected: partyRoles(m.party) };
    ch.timer = setTimeout(() => resolve(key), RESOLVE_MS);
    game.chords.set(key, ch);
  }
  if (m.ok) ch.parts[m.part] = m.err;
  log([Date.now(), game.session, c.name, m.party, m.part, game.floor, game.tier, m.ev, m.ok ? 'made' : 'wrong', m.err, m.pc, m.held, '']);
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
  const parts = Object.fromEntries(ch.expected.map(r => [r, ch.parts[r] ?? null]));
  toParty(ch.party, { t: 'chord', party: ch.party, ev: ch.ev, parts, made, crit, harmony, dmg: +dmg.toFixed(2) });
  log([Date.now(), game.session, '', ch.party, 'party', game.floor, game.tier, ch.ev, made ? 'made' : got.length ? 'half' : 'miss', '', '', '', harmony ? 1 : 0]);
  if (dmg && !game.boss.dead) {
    game.boss.hp = Math.max(0, game.boss.hp - dmg);
    game.boss.dead = game.boss.hp <= 0;
    all({ t: 'boss', hp: +game.boss.hp.toFixed(2), max: game.boss.max, lastParty: ch.party, crit, harmony, dead: game.boss.dead });
  }
}

// ---------- messages ----------
const wss = new WebSocketServer({ server });
wss.on('connection', ws => {
  clients.set(ws, { id: nextId++, name: '?', party: null, role: null, viewer: false });
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const c = clients.get(ws);
    switch (m.t) {
      case 'ping': send(ws, { t: 'pong', c0: m.c0, s: Date.now() }); break;
      case 'hello': Object.assign(c, { name: String(m.name || '?').slice(0, 24), party: m.party || null, role: m.role || null, viewer: !!m.viewer, calib: m.calib }); lobby(); break;
      // Teacher (projector) messages:
      case 'load': {
        // m: {floor, tier, judged: number of judged chords in the chart, winMs, chart}
        const n = Math.max(1, partyNames().length);
        Object.assign(game, { floor: m.floor, tier: m.tier, judged: Math.max(1, m.judged | 0), winMs: m.winMs || 110 });
        game.base = 100 / (0.65 * game.judged);
        game.boss = { hp: 100 * n, max: 100 * n, dead: false };
        game.chords.clear();
        all({ t: 'load', floor: m.floor, tier: m.tier, chart: m.chart, seed: m.seed ?? Math.floor(Math.random() * 1e9) });
        all({ t: 'boss', hp: game.boss.hp, max: game.boss.max, dead: false });
        break;
      }
      case 'start': {
        const at = Date.now() + (m.lead || 2000);
        const d = new Date();
        game.session = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${m.label || 'class'}`;
        all({ t: 'start', at, bpm: m.bpm, bpc: m.bpc });
        break;
      }
      case 'end': all({ t: 'end', win: game.boss.dead, boss: game.boss }); break;
      // Player messages:
      case 'hit': if (c.party) report(c, { ...m, party: c.party, part: m.part || c.role }); break;
      case 'power': if (c.party) toParty(c.party, { t: 'power', party: c.party, kind: m.kind, level: m.level }); break;
    }
  });
  ws.on('close', () => { clients.delete(ws); lobby(); });
});

server.listen(PORT, () => console.log(`Chord Crew server on http://localhost:${PORT}  (WebSocket on the same port)`));
