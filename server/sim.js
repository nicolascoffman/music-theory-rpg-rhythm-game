// Simulates a class: a projector plus two parties of three laptops.
// Party A plays tight and together; Party B plays loosely and misses some chords.
// Run the server first (npm start), then: npm run sim
import { connect } from '../public/net.js';

const URL = process.env.URL || 'ws://localhost:8080';
const CHORDS = 16, STEP = 500; // 16 chords, one every 500 ms
const ROLES = ['root', 'third', 'fifth'];
const wait = ms => new Promise(r => setTimeout(r, ms));
const open = n => new Promise(r => n.on('open', r));
const gauss = s => s * (Math.random() + Math.random() + Math.random() - 1.5);

const viewer = connect(URL, { name: 'Projector', viewer: true });
await open(viewer);
const parties = { A: { spread: 8, miss: 0 }, B: { spread: 45, miss: 0.2 } };
const players = [];
for (const [p, cfg] of Object.entries(parties)) for (const role of ROLES) {
  const n = connect(URL, { name: `${p}-${role}`, party: p, role });
  await open(n); players.push({ n, p, role, cfg });
}
for (const { n } of players) await n.syncClock(5);
console.log('clock offsets (ms):', players.map(x => x.n.offset.toFixed(1)).join(' '), ' best rtt:', Math.min(...players.map(x => x.n.rtt)), 'ms');

let harmony = { A: 0, B: 0 }, made = { A: 0, B: 0 };
viewer.on('chord', m => { if (m.made) made[m.party]++; if (m.harmony) harmony[m.party]++; });
viewer.on('boss', m => { if (m.dead) console.log(`boss defeated by party ${m.lastParty}`); });

viewer.send({ t: 'load', floor: 1, tier: 0, judged: CHORDS, winMs: 150 });
await wait(200);
viewer.send({ t: 'start', bpm: 120, bpc: 1, lead: 1000, label: 'sim' });
const start = await new Promise(r => viewer.on('start', m => r(m.at)));

for (const { n, cfg, role } of players) {
  for (let ev = 0; ev < CHORDS; ev++) {
    if (Math.random() < cfg.miss) continue;
    const err = gauss(cfg.spread);
    const due = start + ev * STEP + err - n.serverNow();
    setTimeout(() => n.hit({ ev, part: role, err, pc: 0 }), Math.max(0, due));
  }
}
await wait(1000 + CHORDS * STEP + 800);
console.log(`party A: ${made.A}/${CHORDS} made, ${harmony.A} Harmony`);
console.log(`party B: ${made.B}/${CHORDS} made, ${harmony.B} Harmony`);
const fin = await new Promise(r => { viewer.on('end', r); viewer.send({ t: 'end' }); });
console.log(`boss: ${fin.boss.hp.toFixed(1)} / ${fin.boss.max} HP, defeated: ${fin.win}`);
process.exit(0);
