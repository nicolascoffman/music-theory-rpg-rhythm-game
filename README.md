# Chord Crew

A 16-bit co-op rhythm game for chord theory. A team plays the root, third or fifth of every chord on the beat to defeat a boss whose heads are the chords of the progression. Walk the circle of fifths, open each key's door with its dominant chord, and climb from a C major cave to a Giant Steps portal, then the Garota de Ipanema encore.

**Play it here:** <https://nicolascoffman.github.io/music-theory-rpg-rhythm-game/> (the static build of `public/`, served by GitHub Pages; this branch is not deployed).

## Play it now (no install)

Open `public/index.html` in Chrome or Edge. No server, no build step.

1. **Map.** Tap a node. The party walks there in about two seconds. A new key's door is shut: play its dominant chord (D to enter G, E to enter A minor) on the computer keys, a MIDI keyboard or the on-screen keys.
2. **Floor card.** Pick a floor, then a tier (Novice, Adept, Master). Floors open in order; Giant Steps opens after Floors 1–6 and the Garota encore after Floor 7. A teacher can unlock everything.
3. **Fight.** Computer keys `A W S E D F T G Y H U J K` play C up to the next C. The big words are the chord sounding now and the next one.
4. **Teams.** A team is a label (`Team 1`, `Red`). No names, emails or IDs are ever asked for or stored.

Settings, calibration and each team's progress are saved separately in each browser.

## What's in this folder

| Path | What it is |
| --- | --- |
| `public/index.html`, `style.css` | The page and the 16-bit look. |
| `public/theory.js` | Chord spelling (triads, 7ths, ♭5), Roman numerals, ii–V tagging. Pure. |
| `public/content.js` | Floors, tiers, riddles, bestiary, reflection options, the Garota form. Plain data. |
| `public/worldmap.js` | The circle-of-fifths rules: unlock, travel, door gate, recommended next floor. Pure. |
| `public/assessment.js` | Attempt score, best and latest, and the provisional A–D proposal. Pure. |
| `public/teams.js` | Team labels, part rotation, storage, the podium row, the ranking formula. Pure. |
| `public/art.js`, `stages.js`, `scene.js` | The pixel engine (62-colour palette), nine stages, and the battle scene. No image files. |
| `public/game.js`, `ui.js` | The fight (judging, audio, highway) and the screens around it (map, door, Teams). |
| `public/intro.html`, `public/intro.js` | Prologue spike: top-down room, three heroes, C/E/G note stones, Web Audio C-major chord and the treble staff. |
| `public/walk.js` | Prologue walking rules: one speed, 8 facings, feet-box collision, the room geometry. Pure; `test/walk.test.js` pins it. |
| `public/vendor/abcjs.js` | Vendored abcjs (from `~/Projects/score/web/abcjs.js`) used for the Prologue staff. |
| `public/net.js` | Server-clock client: ping/pong sync, shared start, hit and result messages. |
| `public/leaderboard.html` | A projector page: the team leaderboard from a running server. |
| `server/server.js`, `sim.js` | Optional sync server and the class simulation. |
| `test/` | `node --test`: logic, privacy gates, and the server. |
| `tools/` | `shots.mjs` (screenshots + browser checks), `net-smoke.mjs` (two browsers + server), `class-sim.mjs` (8 teams × 3 laptops), `class-browser.mjs` (scripted class in Chrome), `cdp.mjs` (tiny Chrome driver). |
| `docs/` | Contract, spec, design guide, `shots/` (screenshots and command output), `gallery.html`, a podium data example. |
| `content/` | The first build's content as JSON. Not read by the game; `public/content.js` is the source now. |
| `REPORT.md` | What was built, what was measured, what is still unproven. |

## Tests and checks

Needs Node 22 or newer.

```sh
npm install
npm test             # node --test: logic, door gate, grading, privacy gates, server
npm start            # http://localhost:8080  (leaderboard page: /leaderboard.html)
npm run sim          # second terminal: a fake class of 2 teams and a projector
npm run shots        # screenshots + browser checks (needs Chrome and a static server; see tools/shots.mjs)
npm run net-smoke    # a teacher browser and a team browser against the real server
npm run class-sim    # 1 projector + 8 teams x 3 laptops (25 WebSocket clients) against a real server, with a mid-run drop and late joiners
npm run class-browser  # a scripted teacher, team and projector in real Chrome; writes docs/shots/class-*
npm run intro-check  # Prologue: keyboard/touch movement, united state, audio, staff, shots at 1440x900 and 390x844
npm run intro-movement  # Prologue movement review: real keys and real touch events, 8 facings, flush collision, a touch-only route (37 checks)
```

**Running a class:** see `docs/CLASS-READY.md` (commands, team labels, a 40–50 minute block, what the teacher sees when something fails, and what is still unverified on real Wi-Fi and laptops).

## The optional class server

Each laptop still judges its own notes. The server only combines results and shares a start time on **its own clock**. That is a "server clock", not Ableton Link, and the game says so. RTT, offset and jitter are shown with a warning when the clock is poor. The school Wi-Fi clock is unproven: measure it with the room before relying on a shared start.

- Teams join with a label and a part. Client names are ignored.
- Per-part timing is used in memory to find Harmony (parts within 30 ms), then dropped: it is not logged and not sent back out.
- Only a teacher laptop (the "viewer") can load a floor or start everyone.
- Results post to `/api/leaderboard` as team rows; anything that is not exactly the team-row shape is refused (`docs/podium-leaderboard.example.json`).
- **Podium bridge:** start the game server with `PODIUM_URL=http://127.0.0.1:8792` and every accepted team row is converted to podium's 0–1, nullable-grade shape and posted to podium's `/api/leaderboard`. A podium outage never blocks play. The bridge sends each team's **best run** aggregate, so a later weaker floor cannot replace a stronger one; the conversion is in `server/podium.js`; test it with `node --test test/podium-sync.test.js`.
- The game's own `/leaderboard.html` reads the game server directly; podium's `/leaderboard` reads the bridge. Both are team-only.
- Web MIDI needs a secure context: `localhost` counts, `http://192.168.x.x` does not. Computer keys and on-screen keys always work.

## Grades are proposals

The Teams screen proposes a level (0–8) for each MYP criterion from gameplay evidence, with its reasons, evidence count and confidence, or says "not enough evidence". The teacher accepts or overrides each one. There is no total and no final grade, and nothing is written to Toddle or any gradebook. See `REPORT.md` for the formula and its limits.

## Credits

Pixel art, chiptune audio and code are original. Chord progressions are used as musical patterns only: no recordings, melodies or lyrics are included.
