# Chord Crew rebuild: report

Branch `feat/snes-map-grade`, worktree `.worktrees/rebuild`, cut from `main` at `cdff1bd`. Contract: `docs/2026-12-13-REBUILD.md` (in the main checkout). Nothing was pushed, deployed or changed outside this worktree; the live Pages build is untouched.

## What was built

| Commit | What |
| --- | --- |
| `082107d` | The pure logic and its tests: `theory.js`, `content.js`, `worldmap.js`, `assessment.js`, `teams.js` |
| `238fdbf` | The look and the screens: pixel engine, nine stages, scene, circle-of-fifths map, door gate, Teams, grade proposals, browser checks |
| `436f107` | The server: team-only privacy, results and leaderboard API, leaderboard page, clock quality, two-browser smoke test |
| *(this commit)* | README, this report, final screenshots and command output |

**Look (SNES / Genesis / PS1).** One 62-colour palette (12 five-tone ramps + white + black, `public/art.js`). Every pixel is written into a buffer with ordered dither, so there is no antialiasing and no image file. Heroes are about 34×40 px (the old ones were 16×18, so 2× on each side). Nine bosses and their heads are shaded in code. Nine stages, each with its own back wall, midground and floor that slide by different amounts: Hydra cavern, ballroom, clockwork hall (12-hour clock face for the 12 bars), canon library, moonlit grove, Andalusian courtyard, Giant Steps portal (three gateways in a triangle, floating stairs), Ipanema night street (sea, moon path, palms, lamps, the wave-pattern pavement; no people), and a treasure room for custom charts. Scanlines and vignette are optional (a setting, on by default). Measured: the Garota scene on screen used 51 distinct colours in the recorded browser run (`docs/shots/smoke-output.txt`, line "scene colours"), under the 64 limit.

**Circle-of-fifths map.** 12 keys: a town on the rim, its relative-minor dungeon inside, a Giant Steps portal in the centre joined to B, G and E♭ (which are 120° apart on the circle). C hosts Floors 1–4, A minor Floors 5–6, the portal Floor 7, F the Garota encore. Tap a node and the party walks the rim the short way in 2 s (0.25 s with reduced motion). The map shows cleared tiers per floor, the current node, sealed paths (padlocks, dashed spokes), the recommended next fight, the team marker, and a performance band per floor in the floor list. A floor card shows boss, progression, skill, best score, attempts, tier buttons, what changed since the last run, an attempt graph and the boss file.

**Door gate.** Every new key has a door that opens with its V chord: D for G, E for A minor, F♯ for the portal (V of B, where the tune starts). A short playable gate: all three notes, any octave, within 3 s, from computer keys, MIDI or the on-screen keys. A wrong note says which note is not in the chord. A timeout says the door stays shut and which chord is needed; after two misses the notes are shown. Retry is unlimited and "Stay here" always works, so there is no dead end. An open door stays open. Teacher unlock skips the gates.

**Garota encore.** The 40-bar form (A A B A, one chord a bar) from `score/web/bossa.js`, chords only. `test/garota.test.js` checks it bar for bar against that file when it exists on the machine. Floor 8, at the F town, tempo 88 / 104 / 120 (Master is the chart's 120). The chord engine now reads 7th chords and ♭5; players still play root, third and fifth, and the backing adds the 7th. The form is shown as a 40-cell strip in A and B colours with the ii–V colour computed from the chords (`ii`, `V`, resolves home), current bar marked and each played bar marked hit, half or miss. Boss heads are the two sections. The boss is called **The Ipanema Tide**.

**Teams.** A teacher-facing Teams screen: add a label, rotate parts (seats 1–3 map to root/third/fifth and shift on rotate), use a team on this laptop, remove, download team data, clear all. A team-only leaderboard with the formula on screen and a "local to this browser" notice. Solo stays for testing and is never ranked.

**Grade proposals.** See below. **Server.** `server/server.js` serves the game, `/api/health`, `/api/leaderboard`, a shared start, team chords with Harmony and a shared boss; `public/leaderboard.html` is a projector page. With `PODIUM_URL` set, every accepted row is sent to a podium `/api/leaderboard` after conversion by `server/podium.js`; a podium outage never blocks play.

## Verification (commands run, output as printed)

```
$ node --test
ℹ tests 42
ℹ suites 0
ℹ pass 42
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
```
40 tests across `test/worldmap`, `assessment`, `teams`, `garota`, `server`: map unlock and travel, the door gate, grade proposal, repeat and best, the team-only leaderboard and its validators, the Garota form load, the server's privacy and Harmony behaviour, clock quality. I broke the code two ways on purpose (server echoes per-part errors; row validator accepts extra fields) and the tests failed each time, then restored it.

```
$ node server/server.js & node server/sim.js          (URL=ws://localhost:8099)
clock offsets (ms): 0.0 0.0 0.0 0.0 0.0 0.0  best rtt: 0 ms
boss defeated by party B
party A: 16/16 made, 16 Harmony
party B: 6/16 made, 2 Harmony
boss: 0.0 / 200 HP, defeated: true
```
`sim.js` is unchanged and still runs. Which party lands the last hit varies run to run (random timing); A making all 16 with Harmony and B making far fewer is the expected shape from the README. Saved as `docs/shots/sim-output.txt`.

```
$ node tools/shots.mjs        26 of 26 browser checks passed     (docs/shots/smoke-output.txt)
$ node tools/net-smoke.mjs    13 of 13 server checks passed      (docs/shots/net-smoke-output.txt)
```
`shots.mjs` drives headless Chrome against the real page with three seeded demo teams (Team 1, Red, Blue; not students): 25 map nodes, the recommended floor, the door (wrong note, then D F♯ A opens it, 2 s walk, the door stays open), a sealed encore, a bot-played Floor 1 run recorded as one team attempt with a score and "what changed", structured reflection, the Garota form (40 cells, 16 B cells, ii/V/resolution colours), the leaderboard (3 teams, no Solo, formula shown, local notice), a refused e-mail label, rotate parts, accept proposal, "not enough evidence", the privacy scan of localStorage and the URL, and no console errors. `net-smoke.mjs` runs two browsers (teacher and team) against the real server: join, shared load, shared start, a finished run posts a result, the board shows only the team row, Harmony is `null` for a single part, no errors. The page also opens from `file://` with no errors, and its server connect then fails with a plain message.

## Screenshots (`docs/shots/`)

All at 1440×900 and 390×844 (emulated viewport, not a phone). `-full` is the whole scrolled page. Runs were played by a bot at fast tempo so a fight is mid-way.

| File | Shows |
| --- | --- |
| `map-1440x900.png`, `map-390x844.png`, `map-390x844-full.png` | The world map: Team 1 in A minor, Floors 1–6 cleared, Floor 7 recommended, the encore town F sealed, the card for Floor 7 telling the team its door needs F♯, all eight floors in the list with tier pips and bands |
| `door-1440x900.png` | The door to G, shut, after a wrong note |
| `floor-1440x900.png`, `floor-390x844.png`, `floor-390x844-full.png` | Floor 1 mid-fight in Whole mode: boss at half health, NOW and NEXT chords as the biggest text, the form strip with hits marked, the highway and keyboard |
| `endscreen-1440x900.png` | The end screen: score, best vs latest, attempt graph, reflection chips |
| `garota-1440x900.png`, `garota-390x844.png`, `garota-390x844-full.png` | The Ipanema stage mid-run at bar 24 of 40: A/B form strip, ii–V colours, current bar, hit marks |
| `teams-1440x900.png`, `teams-390x844.png`, `teams-390x844-full.png` | Teams, class server panel, teacher switches |
| `leaderboard-1440x900.png`, `leaderboard-390x844.png` | The team-only leaderboard with proposed levels and the formula |
| `grade-1440x900.png`, `grade-390x844.png` | The four criterion proposals with evidence, confidence, quoted reasons and Accept / Override |
| `server-team-1440x900.png` | The team laptop's Teams screen connected to the server clock |

`docs/gallery.html` shows every stage and boss at once (serve the repo root with any static server).

## Grade proposal: formula and limits

A proposal, never a grade. There is no total and no final level; nothing is written to Toddle or a gradebook. The teacher accepts or types a level per criterion; only that is a level.

- **Attempt score** (0–100) = 60% chords landed (of the chart) + 25% timing + 15% crits among landed chords. Timing = 1 − mean absolute error ÷ the tier's window (150 / 110 / 70 ms).
- **Level** = round(8 × x), 0–8. Band: 7–8 A, 5–6 B, 3–4 C, 1–2 D, 0 below the bands. A term with no evidence is dropped and the weights re-normalised; it is never scored as zero.
- **Enough evidence** needs 4 events for A, 3 for B, 2 for C, 2 for D. Confidence: low below 2× that, medium below 4×, high above. Below the minimum the card says "Not enough evidence" and Accept is disabled.
- **A Investigating** (events: riddles + bestiary + style answers): 50% riddle accuracy, 20% boss files opened, 30% style question right, over floors the team has met.
- **B Developing** (events: attempts): 35% improvement (best minus first, over 25 points, on floors played twice or more), 25% highest tier won, 20% repeats (4 = full), 20% parts played (of 3).
- **C Creating / Performing** (events: attempts): each floor's best run counts, so repeats lift it: 35% chords landed, 20% timing, 15% Harmony, 15% chart finished, 15% best streak.
- **D Evaluating** (events: reflections + graph opens): 30% reflections per finished run, 25% named the chord they missed most correctly, 20% followed their own plan where checkable (harder tier, swap parts), 25% attempt graph opened (2 = full). No free text, nothing for a model to grade.
- **Repeats:** best and latest are both kept; the end screen, floor card and grade card show what changed (score, chords landed, timing, Harmony).
- **Leaderboard:** points = 50% performance + 25% Harmony + 15% floors cleared + 10% improvement (formula text is on screen). Weighted, not lexicographic: a very large Harmony gap can outweigh a smaller performance gap.

**Limits.** The weights and thresholds are my choices; they are not calibrated against your marks and have no validity evidence. **A from riddles and bestiary is not a summative MYP A**: that needs a source and a work examined, and the current U2 unit assesses B/C/D only. Criterion C ignores tier difficulty (B rewards tier, C does not), so perfect Novice play can read high. Harmony needs two or more parts judged together (Whole mode, or a team on the server); otherwise it is "not measured". Timing on a laptop depends on the Calibrate step. Riddle, bestiary and style questions are my wording and need your check for facts. D can be raised by clicking chips: the reasons list what was clicked, not whether it was meant.

## What is still unproven

- **Server, podium and school Wi-Fi.** The game server and its podium bridge ran on `localhost` (round trip 0 ms): a team row reached podium's `/api/leaderboard` with score 0.82, harmony 0.61 and a null C, and podium rendered it. That proves the protocol, the conversion and the privacy gates, not a clock on school Wi-Fi. Thresholds for "good / fair / poor" (≤20 ms, ≤50 ms, jitter ≤10 / 25 ms) are my guesses. Podium's server was started from its worktree on port 8792 for this test; nothing was installed or restarted. The tactus test plan in `docs/development-spec.md` (two laptops recorded by phone, under 20 ms apart) has not been run.
- **Audio.** Headless Chrome ran the audio code but nobody listened. The Garota backing is the existing engine (4-on-the-floor kick, snare and hat plus chord voices), not a bossa rhythm: correct to the contract, stylistically plain. HDMI delay on the projector and per-laptop calibration are untested.
- **Devices.** Only Chromium was driven. Safari, Firefox, Web MIDI and real touch were not tested. At 390 px wide the map's tap targets are about 40 px (the dungeon ring is tight); the floor list gives 44 px rows for every floor, but doors to floor-less keys need the map.
- **Grades against real work.** No student or class data has been run through the proposal.
- **Visual judgement.** Screenshots are checked for layout and legibility, not for whether students find the look right.

## Contract ambiguities and my decisions

1. **"Grade band" means two things.** The contract names criteria A–D and bands A–D. I show each criterion as a level 0–8 with its band letter ("level 6, band B"). The podium row's `grade:{A,B,C,D}` carries the machine's proposed levels (or null), never a teacher decision.
2. **The podium row needs two more fields.** The shape `{team, floor, tier, score, harmony, grade, attempts, updated}` cannot rank by floors cleared or improvement, so rows also carry `cleared` and `gain`. One row per team per floor. Example generated from the seeded demo teams: `docs/podium-leaderboard.example.json`.
3. **Per-part timing on the wire.** Harmony needs each part's timing error to reach the server, and the contract bans individual timing in server messages. I send it from a laptop to the server only to compute the spread, keep it in memory, drop it when the chord resolves, never log it and never echo it (`chord` messages carry which parts landed, not how early). The server ignores client names, labels, and refuses a `hello` party that is not a clean label. Tested. If you want it gone entirely, Harmony would have to be computed from a shared clock on each laptop instead.
4. **Teacher decisions are grade-like data at rest.** Accept / Override is stored in that browser's localStorage under the team (levels per criterion). It is never sent to the server. This sits against "no grades in localStorage", so say if you want it session-only.
5. **Garota's boss is not a person.** The contract says the boss is "Garota de Ipanema". I made the guardian an abstract tide (**The Ipanema Tide**) in a night street, and kept the song title for the floor.
6. **F town and D minor.** The encore sits at the F town; the D minor dungeon exists on the map but has no floor.
7. **Doors guard every new key, not only keys with floors.** Walking to G or D needs its V chord. A door stays open; teacher unlock skips all of them. "Fail" means a wrong note or a 3 s timeout.
8. **Floor order kept:** a floor opens when the one before has any tier cleared (the first build's rule). Giant Steps needs 1–6 cleared, the encore needs 7 or unlock.
9. **Seats are anonymous slots 1–3.** A seat is a position on a team, not a person; it is not sent to the server and not logged.
10. **Not done:** the optional link to `score/web/playalong.html`. Its hosted address is not known and I did not invent one. `content/*.json` still holds the first build's export; the game reads `public/content.js`, and nothing checks the two agree. Progress from the first build moves to Solo only.
