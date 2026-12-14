# Class runbook: Floor 1, eight teams of three, one teacher

First class-ready slice: **Floor 1, Novice, 8 teams × 3 laptops, one teacher laptop and projector.**
Written 2026-12-13 from a localhost simulation and a scripted browser test. **Nothing here has been run with a real class, real Wi-Fi or 24 real laptops.** The last section lists what is still physically unverified.

## 1 · Start it

One laptop (the teacher's) runs the server. Needs Node 22+ and `npm install` once.

```bash
cd ~/Projects/music-theory-rpg-rhythm-game            # the checkout this branch is merged into
npm start                                             # http://localhost:8080   (PORT=8090 npm start for another port)
```

That is the whole minimum: it serves the game, the shared clock, the team chords and boss, `/leaderboard`, and keeps the board in `logs/leaderboard.json`. **Port 8080 was already taken on the dev machine when this was tested** (Node prints `Error: listen EADDRINUSE`); use `PORT=8090 npm start`.

The server listens on every interface (checked: `*:PORT`). Find the teacher laptop's LAN address with `ip -4 -br addr`, then:

| Who | URL | Port |
| --- | --- | --- |
| Each student laptop | `http://<teacher-ip>:8080/?team=Team%203` (the `?team=` label creates and selects that team) | 8080 |
| Teacher laptop (control) | `http://localhost:8080/`, Teams screen | 8080 |
| Projector (game's own board) | `http://localhost:8080/leaderboard` | 8080 |
| Data | `/api/leaderboard`, `/api/health` | 8080 |

The WebSocket is the same port; the page fills in `ws://<teacher-ip>:8080` by itself when the server served it.

### Optional: podium projector board

Podium's team board is a second projector page fed by the game server. It binds `127.0.0.1` on purpose, so it must run on the same laptop as the projector.

```bash
# terminal 1: podium (leaderboard branch worktree; verified this way on port 8793 with a throwaway board file)
cd ~/Projects/podium/.worktrees/leaderboard
PODIUM_DAY=1 ~/Projects/podium/.venv/bin/python -m uvicorn server:app --host 127.0.0.1 --port 8792
# terminal 2: the game server, told where podium is
PODIUM_URL=http://127.0.0.1:8792 npm start
# projector: http://localhost:8792/leaderboard
```

`run.sh` is podium's documented launcher (`PORT=8792 PODIUM_DAY=1 ./run.sh`); it was **not** run here (that worktree has no `.venv`, so it would fall back to `uv run`). Podium's board file defaults to `.state/leaderboard.json` in its own folder; `PODIUM_LEADERBOARD=/path/file.json` moves it. The live podium service on port 8743 only has `/api/leaderboard` once the leaderboard branch is merged and that service is restarted; neither was checked or done. A podium outage never blocks play (the game server logs one line and carries on).

## 2 · Teams and parts

Eight labels, three seats each: **Team 1 … Team 8**, seats 1–3. The label is the only identity on the wire, in the logs and on the board. The mapping of students to teams and seats is **yours, on paper or in a file that never touches this laptop's repo or the server.**

| Round | Seat 1 | Seat 2 | Seat 3 |
| --- | --- | --- | --- |
| 1 | root | third | fifth |
| 2 | third | fifth | root |
| 3 | fifth | root | third |

On each student laptop, in this order (the part is sent to the server **only when Connect is pressed**, so choose before connecting, and press Connect again after any change):

1. Open the team's URL. Pick **Seat n** (or "You choose" and click Root / Third / Fifth).
2. Teams screen → **Connect**. It shows "server clock", a round-trip time and a good / fair / poor pill.
3. Play screen → untick **Drums on this laptop** (default on: 24 drum machines a few milliseconds apart will smear). Leave one on per team at most.

Rotation lives in each browser, so each laptop does its own: pick the next part and Connect again. The Teams screen "Rotate parts" button does the same for that laptop's seat labels.

## 3 · A 40–50 minute block

Times are my proposal and untested with students. A Floor 1 Novice run is about **65 s** (4-chord listen loop 12 s, count-in 3 s, 16 judged chords 48 s) plus the 2.5 s start lead and the end screen.

| Min | Teacher | Students |
| --- | --- | --- |
| 0–6 | Start the server. Teams screen: tick "This is the teacher's laptop", Connect. | Open URL, pick seat, drums off, Connect. |
| 6–10 | Watch "In the room": eight teams, each `(root, third, fifth)`. Check the clock pill. | Calibrate (Play screen) if the room is quiet enough. |
| 10–14 | Map → Floor 1 card → Novice. Teams → **Load this floor for everyone**; confirm "Class boss: 800 of 800 HP". | Laptops jump to Floor 1 Novice. |
| 14–16 | **Start together.** | Everyone starts on the shared time. Riddles are skipped on a shared start. |
| 16–24 | Open `/leaderboard` on the projector. | End screen: reflection chips (what changed, hardest chord). |
| 24–36 | Round 2: students rotate parts and press Connect. **Start together** again (no new Load needed). | Same floor, new part. |
| 36–44 | Optional: pick Adept on your laptop, Load, Start (not run in any test). | |
| 44–50 | Board and Teams → Download team data (labels and totals only). | Exit ticket. |

A repeat with no new Load is a fresh fight: the server re-reads who is connected, resets the boss and clears the previous run's chords. (Before this slice it silently ignored the repeat's chords; see `REPORT.md`.)

**Shared boss.** 100 HP per team connected with a part, so 800 for eight. It is **a line of text on the teacher's Teams screen** ("Class boss: 752 of 800 HP"); there is no projector boss scene yet. In the simulation a class of eight tight teams (about 1,500 damage on offer) defeats it about halfway through a 16-chord run (chord 8), because each team alone needs only 65% of chords for its own 100 HP and bonuses stack. Say if you want it harder.

## 4 · The week-long board

The board is one row per team per floor, keeping the **best of that team's laptops** (each laptop posts its own best; the server keeps the highest score). It is saved in `logs/leaderboard.json` and survives a server restart, so it can run all week. Chord-by-chord team logs go to `logs/<date>-class.csv` (team labels only).

Reset (there is no button; tested on a throwaway server, 2 rows → 0):

```bash
node -e "const w=new WebSocket('ws://localhost:8080');w.onopen=()=>{w.send(JSON.stringify({t:'hello',viewer:true}));w.send(JSON.stringify({t:'clear'}));setTimeout(()=>process.exit(),300)}"
```

Podium keeps its **own** board file; clearing the game's board does not clear it. Delete podium's `leaderboard.json` as well (not tested on the live one).

## 5 · What the teacher sees when things go wrong

All strings below are the real ones. The drop and server-absent strings were produced in Chrome by `tools/class-browser.mjs` (the `file://` message is quoted from the code, not run); the clock reading was **injected** (localhost cannot be poor).

- **A team drops.** The Teams screen's "In the room" line loses that laptop at once (a whole team: `Team 3 (root)` disappears; one part: the team shows two parts). The run goes on for everyone else. For the rest of that run the missing part counts as a miss: that team's chords are *half* (0.4 × damage, no Harmony), never *made*. The boss keeps falling from the other teams. The dropped laptop shows "Disconnected. Local play is unaffected." **It does not reconnect by itself, and a laptop that comes back mid-run stays out of that run**; press Connect, it plays the next one. (Simulation: Team 4's fifth drops at chord 3; Team 4 ends 13 chords half, 0 made; the other seven are unchanged.)
- **The clock is poor.** A red "clock poor" pill and this text on the teacher's Teams screen, and `server clock poor · 120 ms` in the Play-screen header of the affected laptop: "The clock is poor: a shared start can be off by up to 60 ms and Harmony may be unfair. Try a wired link or a closer access point. Judging on each laptop is unaffected." Poor means round trip over 50 ms or jitter over 25 ms; fair is over 20 / 10. **These thresholds are guesses.** Notes are still judged on each laptop; what suffers is the shared start and fair Harmony.
- **The server is absent** (stopped, or the Wi-Fi is gone): every connected page says "Disconnected. Local play is unaffected." and the teacher's host buttons disappear. Nothing reconnects by itself; restart the server and press Connect on each laptop. `/leaderboard` says "No Chord Crew server found here…" and shows no stale rows. Opening the page from a file instead of the server says "This page cannot load the network module (open it from the server, not from a file)."

## 6 · Fallback: no server

No server means **local play only**: each laptop runs Floor 1 on its own, with its own team record and a **local** board that says "this browser only". There is no cross-team board, no shared boss and no shared start. Do not describe it as a class board. To start laptops together without a server, set "How to start" to "On the clock (next :00, :10, :20…)": every laptop starts at the same wall-clock second, which is only as good as each laptop's own clock; that accuracy is **not measured**. The static GitHub Pages build behaves the same way.

## 7 · Known limits found in testing

- A laptop in **Whole** mode (one laptop playing all three parts) judges locally and is not counted as a team on the server: no server chord, no boss HP.
- A laptop that joins **between Load and Start** is counted at Start, but it never received the Load, so it may be on the wrong floor. Connect before you Load.
- A chord nobody played (all three parts silent) leaves **no row in the CSV log**: the server resolves a chord only when some part reports. It is a miss for scoring; it is just not written down.
- Three laptops on one team each post their own best; the board shows the best of them, not a team total, and its Harmony, attempts and proposed levels are that laptop's.
- **Web MIDI needs a secure context**: `localhost` counts, `http://<teacher-ip>:8080` does not. Students on the LAN address play with computer keys or the on-screen keys; a MIDI keyboard will not connect.
- Connecting to a dead address ends on "Disconnected. Local play is unaffected."; the game's "Could not reach that server." message is never triggered (the network client has no error handler).

## 8 · Still physically unverified

Everything above ran on one machine, round trip 0 ms.

- **School Wi-Fi.** Round trip, jitter and offset with 25 devices; whether the access point's client isolation lets student laptops reach the teacher laptop at all; whether a firewall on the teacher laptop or the school blocks port 8080. The tactus two-laptop click test in `docs/development-spec.md` has not been run.
- **24 real laptops.** CPU and frame rate of the pixel scene on the slowest one; battery; that 24 students can find, type and press the right things in five minutes.
- **Audio.** Projector HDMI delay, 24 laptops playing in one room, drums off, calibration. Nobody has listened to any of it.
- **Browsers and input.** Only Chromium was driven. Safari and Firefox (audio unlock, WebSocket) and Web MIDI are untested; real touch is untested.
- **Students.** No student has used any of this. The 40–50 minute plan, the part rotation and the exit ticket are untested with a class.

## Evidence

`docs/shots/class-sim-output.txt` (25 clients, three seeded runs) · `docs/shots/class-user-test.txt` and `docs/shots/class-*.png` (scripted Chrome test) · `test/class.test.js` (server regressions) · `REPORT.md` (numbers, failures found and fixed).
Commands: `npm run class-sim`, `npm run class-browser`, `npm test`, `npm run sim` (needs a server: `PORT=8099 npm start`, then `URL=ws://localhost:8099 npm run sim`).
