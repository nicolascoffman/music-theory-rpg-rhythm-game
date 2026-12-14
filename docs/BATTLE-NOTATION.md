# Battle notation

The boss-battle play screen now shows the chord the party is playing on a real treble staff. The engine is abcjs 6.4.4
basic, the same file the prologue uses (`public/vendor/abcjs.js`, no CDN). The staff is abcjs SVG, not a drawing.

Branch `hermes-subagent/subagent-work-dev-w3-b5f0ae`, cut from `feat/intro-spike` at a0c9068. Not merged, not deployed.
Commits: code `d2437f2`; the last commit on the branch (see `git log`) adds this page, the aria-live fix and the
re-run evidence.

## What works

- **Where.** The Play screen only, in the right-hand column under Now / Next ("On the staff"). Not on the map, not on
  Teams (checked). On a phone it sits directly under the chord highway and above the keyboard.
- **What it shows.** The chord in focus plus the next one, two whole-note bars. The first bar is the current chord: gold
  highlight, a large chord symbol, role-coloured noteheads (root red, third blue, fifth gold) each named beside the
  head (`C4`, `E4`, `G4`). The second bar is faded to half opacity.
  Under the staff: three chips (`C4 root · you`, `E4 third`, `G4 fifth`; your part is ringed) and a caption
  (`C: C4 – E4 – G4 (root – third – fifth)`; a 7th is named: "Backing adds the 7th, E").
- **Updates with the battle.** The panel is fed from the same frame as the big Now text (`game.js` `staffNow`), so the
  chord on the staff is the chord in Now. Modes in the tag: `First chord` (idle), `Next` (count-in), `Listen` (boss
  plays the loop), `Now` (party plays).
- **Voicing, one rule.** Closed root position, root in octave 4 (C4..B4), third and fifth stacked above by the game's
  own spelling from `theory.js`. C major = C4 E4 G4; Am = A4 C5 E5; B = B4 D#5 F#5; Bb = Bb4 D5 F5; F#m = F#4 A4 C#5.
  No key signature: each altered note carries its own accidental, so a chord reads the same in any key (Giant Steps
  has three). Highest note any game chord reaches is F#5 or G5 (B augmented), inside a ledger line of the staff.
- **Tiers.** Novice/Adept (notes, chord) show everything. Master (Roman numerals): staff and role colours stay, the
  chord symbol becomes the numeral and the letter names are left off. "Play from memory" (ear): the staff is hidden
  and says so, because it would give the answer away. During a Listen loop the staff is always shown.
- **Code.** `public/notation.js` (pure voicing + ABC builder, panel); `game.js` +7 lines; `index.html` panel and two
  script tags; `style.css` block at the end. The pure half loads in Node, so the spelling is unit-tested.

## Exact results

- `npm test`: 50 tests, 50 pass, 0 fail (46 existing + 4 in `test/notation.test.js`). Transcript:
  `docs/shots/battle-notation-tests.txt`.
- The 4 new tests: C reads C4 E4 G4 (midi 60 64 67); 31 other game chords spell as written by hand (naturals, sharps,
  flats, minor, dim, aug, maj7, 7, m7, 7b9, Gb7b5); the ABC text carries accidentals and octave marks; every chord in
  every preset and all of Garota keeps the rules (root in octave 4, ascending, pitch classes equal the game's, no
  double accidentals, game's own spelling, letters two apart except Gb7b5).
- `npm run battle-notation` (`tools/battle-notation-check.mjs`, headless Chrome): **31/31 checks passed.** Transcript:
  `docs/shots/battle-notation-check.txt`. Highlights:
  - abcjs is requested from `/vendor/abcjs.js` on this server; `ABCJS.signature` = `abcjs-basic v6.4.4`.
  - Idle, floor 1: SVG has clef, staff, six noteheads, a ledger line; symbol `C`; heads `C4 E4 G4` in roles root/third/fifth.
  - Run at 200 bpm, 141 samples: boss Listen loop C, G, Am, F then party Now C, G, Am; the symbol in the staff equalled the
    game's Now text on every sample (0 mismatches). Same on the 390x844 run (63 samples, C, G, Am) and the custom chart.
  - Custom chart `Am F#m Bb Eb7 Gb7b5 B`, 64 samples, 0 mismatches: `A4 C5 E5`, `F#4 A4 C#5`, `Bb4 D5 F5`, `Eb4 G4 Bb4`,
    `Gb4 Bb4 C5`, `B4 D#5 F#5`, each against a table written by hand in the check, not taken from the game.
  - Current chord unmistakable: highlight rectangle contains the three heads of chord 1 and none of chord 2; bar 2 opacity 0.5.
  - 1440x900: panel at x 1001, y 460, 380x277, on the first screen, overlaps none of highway, boss scene, keyboard, Start,
    Now, Next, form; scrollWidth 1440. 390x844: panel 366x267 under the highway (highway bottom 974, staff top 988,
    keyboard top 1269 in page pixels), overlaps nothing, scrollWidth 390, chips do not overflow.
  - Master tier shows numeral `I` with no letter names; ear tier hides the staff; no console errors.

## Screenshots (`docs/shots/`)

- `battle-notation-idle-1440x900.png`, `battle-notation-idle-390x844.png`, `battle-notation-idle-390x844-full.png`
- `battle-notation-run-now-1440x900.png` (G current, Am next), `battle-notation-run-now-390x844.png` (highway and staff
  together), `battle-notation-run-now-390x844-full.png`
- `battle-notation-sharps-1440x900.png` (F#m), `battle-notation-flats-1440x900.png` (Gb7b5)

## What remains a spike

- **Not measured:** any real class laptop, Safari/Firefox, or a touch device. The check is headless Chrome on calculon.
  Re-render cost per chord was not timed; it happens once per chord change, not per frame.
- **Window is two chords.** abcjs lays three whole-note bars out at about 292 units (staff scaled x1.1, too small to read
  at 340 px); two bars at about 202 units scale x1.7. A longer look-ahead would need a wider panel or a second staff.
- **Triad only.** The 7th is named in the caption, not drawn. The notation voicing (closed, root in octave 4) is not the
  audio voicing in `game.js` (root in the bass octave); it is a reading aid.
- **Gb7b5 is spelled Gb Bb C**, not Gb Bb Dbb: `theory.js` already avoids double accidentals, so the flat five is an
  enharmonic C and sits a second above the Bb (displaced notehead). A purist would write Dbb.
- **Giant Steps and Garota keep one fixed rule** (no key signature, accidentals per chord). A key-signature mode is not built.
- **On a phone the staff is below the fold** with the highway; the page scrolls as it already did. The run shot is scrolled
  so highway and staff are in one screen.
- **Master tier** keeps the pitches on the staff (it hides names only). If the tier should be harder than reading notation,
  hide the staff there too: one line in `staffNow`.
- Notes follow the player's own part only for the "you" ring; noteheads are not yet lit as the player hits them.
- The intro page and W2's movement files are untouched.
