# Chord Crew

An 8-bit co-op rhythm game for chord theory. Each player in a party plays the root, third or fifth of every chord on the beat to defeat a boss whose heads are the chords of the progression.

**Play it here:** <https://nicolascoffman.github.io/music-theory-rpg-rhythm-game/> (static build served from `public/` by GitHub Pages).

## What's in this folder

| Path | What it is |
| --- | --- |
| `public/index.html` | The complete single-player game (reference build). Opens straight from disk; no server needed. |
| `public/net.js` | Network client: clock sync, shared start, hit reports. Follows the protocol in the spec. Not yet wired into the game. |
| `server/server.js` | Reference sync server: serves `public/`, combines hits into party chords, Harmony bonus and a shared boss, writes CSV logs to `logs/`. |
| `server/sim.js` | Simulates a projector plus two parties of three laptops, to test the server without students. |
| `content/floors.json` | Floors, tiers, story lines and quiz questions as plain data. |
| `content/quiz.json` | The 21 riddle-door questions on their own, by floor. |
| `docs/development-spec.md` | The development spec: architecture, protocol, rules, projector view, MYP alignment, test plan, build order. |
| `docs/design-guide.md` | The original design guide: roles, mechanics, bosses, history walkthrough. |

## Play it now (no install)

Open `public/index.html` in Chrome or Edge. Pick a part, then a floor and tier on the dungeon map, and press Start (or Space). Computer keys `A W S E D F T G Y H U J K` play C up to the next C. MIDI keyboards work through **Connect MIDI**.

Settings, calibration and dungeon progress are saved separately in each browser.

## Run the server and the simulation

Needs Node 22 or newer.

```sh
npm install
npm start          # http://localhost:8080
npm run sim        # in a second terminal: fake class of 2 parties + projector
```

The simulation should report Party A (tight timing) making all 16 chords with Harmony and defeating a 200 HP boss, and Party B (loose timing, some misses) making far fewer. A CSV log appears in `logs/`.

Students on the same network open `http://<your-laptop-ip>:8080`. Allow Node through your firewall.

## Known limits of this package

- **The game doesn't talk to the server yet.** Wiring `net.js` into `index.html` is step 3 of the build order in the spec: replace the local start with `start` messages, call `net.hit()` wherever the game judges a note, and drive the boss from `boss` messages.
- **Web MIDI needs a secure context.** `localhost` counts as secure, but `http://192.168.x.x` does not, so student laptops connecting over the network won't get MIDI unless you serve over HTTPS (for example with a locally trusted certificate). Computer keys and on-screen keys always work.
- **Party chords resolve on a timer.** The server waits 400 ms after a chord's first report (`RESOLVE_MS`) for the other parts, instead of using chord times from the chart. That's good enough for testing; the spec describes the chart-based rule.
- **The projector view (`#projector`) isn't built yet.** The spec has its layout.

## Credits

Pixel art, chiptune audio and code are original. Chord progressions are used as musical patterns only; no recordings or melodies are included.
