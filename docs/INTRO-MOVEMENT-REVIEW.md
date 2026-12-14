# Prologue movement review (feat/intro-spike)

Reviewer and owner of the 2D movement: Claude subagent (W2). Starting point: W1's commit `a0c9068` (notation, audio, page scaffold; 28/28 checks, `npm test` 46/46 re-run before any edit: both passed).
Scope: `public/intro.html`, `public/intro.js`, new `public/walk.js`. Not touched: the staff notation (abcjs, `C4 root / E4 third / G4 fifth`, chord symbol `C`), the C-major Web Audio chord, the Prologue link on the map, the unite state, the 16-bit art.

## Verdict

W1's movement was not "already correct". Speed was consistent and diagonals were normalised, and all three heroes reached their stones, but the review found five real defects, all fixed and all pinned by a test that fails without the fix (mutation-checked for the first two):

| # | Defect in `a0c9068` | Evidence | Fix |
| --- | --- | --- | --- |
| 1 | **Feet entered the pillars.** The collision band was `y-6 > top && y+4 < bottom`, so a hero stopped 6 px inside the pillar top and 4 px inside its bottom. The stop point also depended on the frame (up to 5.5 px short of a wall at 20 fps). | The committed `blocked()` replayed in Node: from above, feet stop at y=144 (pillar top 138); from below y=162 (pillar bottom 166); from the left x=122. Now: y=135, y=171, x=121, exactly flush. | `public/walk.js`: feet box (22x8 px) tested in 1 px sub-steps per axis, bisected to the edge on contact. Same result at 1/240, 1/60 and 1/20 s. |
| 2 | **Facing was 4-way.** A diagonal showed only up/down/left/right, and releasing two keys a few ms apart changed the facing to whichever key was lifted last. | Code read; then the real-key check: `ArrowDown+ArrowRight` released 8 ms apart ended as `down` before the fix. | 8 facings from the input (front/back view x mirror x a floor arrow). A diagonal survives one key being lifted first for 70 ms. |
| 3 | **Touch could not walk diagonally** with one finger (4 buttons, `pointerleave` cancelled a slide), so touch was weaker than keyboard. The canvas also had `touch-action: none`, which blocks page scrolling when a finger starts on the room on a phone. | Pad had 4 buttons; computed style read in the new check: `#room` touch-action is now `auto`, `#pad` stays `none`. | 3x3 pad: 8 buttons plus a dead centre. Slide the thumb to turn; two fingers mix; lifting or dragging off the pad stops the hero. Tap a hero on the canvas to take it. `#room` scrolls normally. |
| 4 | **Walk animation was wrong.** The bob toggled every 0.29 s on a timer whatever the speed, and also ran while the hero pushed against a wall. | Code read; pinned by the stride check. | One footstep per 14 px actually walked (about 7.9 toggles per second at full speed); none when blocked; both feet down at rest. |
| 5 | **Switch feedback was a thin ring only**, and the back view still showed the face (eyes, brows, mouth) painted on the hair. Heroes stood on the back half of their stone and hid its letter. | Facing contact sheet before/after; screenshots. | Active hero: ring, an opening pulse on switch (a static ring under reduced motion), a name tag with a bobbing arrow. Back view is faceless. The plate centre is where feet rest; the caption reads `C · ROOT`. |

Also changed, so the walk is reproducible: movement runs on a fixed 1/120 s step (the same walk at any frame rate), the room's geometry lives once in `public/walk.js` (`CC.walk.ROOM`) where the browser and the Node tests both read it, and keys are tracked per key (holding `w` and `ArrowUp` then releasing one keeps walking). `AudioContext` is also woken on pointer-up, because iOS counts the lift, not the press (not testable here; see below).

## What was already right, left alone

- Speed: 110 px/s; diagonals were already unit vectors. Now measured at 110.00 in all 8 directions in the page.
- All three heroes can walk straight down onto their own stone; the status line, chips, banner, replay button and reset all worked and are unchanged.
- A blocked diagonal slides along the face (axis-separated movement). It slides at the component speed (about 78 px/s for a 45 degree push into a wall), which is the usual top-down behaviour; it is deliberate, not a bug.

## Rules now pinned (`public/walk.js`)

One speed in every direction. Feet (not the 34 px sprite) collide, so the sprite may overlap a pillar it walks behind but the feet never enter it. Stops are flush. Facing follows the input, not the result. The room: 400x260, pillars at (132,138) and (240,138) 28x28, stones at x=88/200/312 y=201, feet box half-width 11, 5 up, 3 down.

## Not changed on purpose (decisions left to Nicolas)

- **Tab is a hero-switch key and is `preventDefault`-ed**, so keyboard focus never reaches the Replay and Reset buttons from the page body (the on-screen hero buttons work with the mouse and with a screen reader's own navigation). It was W1's design and the status line teaches it; changing it is a product call.
- Heroes do not collide with each other (they can stand on each other and on another hero's stone; the status line says so in words). Making them solid would let a student block a stone.
- After uniting, heroes can still walk off the stones; the united state is latched until Reset.

## Checks (exact output at the end of this file)

- `node tools/intro-check.mjs` (W1's, unchanged): **28/28**.
- `node tools/intro-movement-check.mjs` (new, `npm run intro-movement`): **37/37**. Real key events and real CDP touch events (`Input.dispatchTouchEvent`) in headless Chrome 1440x900 and 390x844.
- `npm test`: **56/56** (46 existing + 10 new in `test/walk.test.js`: equal speed in 8 directions, unit mixing of keys and pad buttons, 8 facings, flush stops on every pillar face and wall at three frame rates, a diagonal slide, 40,000 random steps at random frame times that never put the feet in a solid, a flood fill showing a route from every home to every stone, each hero reaches only its own stone).
- Mutation check: removing the vector normalisation fails 4 tests; letting the walk ignore collisions fails 4 tests.

## Screenshots (`docs/shots/`)

| File | Shows |
| --- | --- |
| `intro-movement-facings-1440x900.png` | Tia in all 8 facings (3 back views faceless, mirrored left, floor arrow per direction) |
| `intro-movement-switch-1440x900.png` | 0.11 s after pressing 2: pulse ring and TIA tag on Tia, Bram's tag gone |
| `intro-movement-pillar-1440x900.png` | Bram pushed flush against the left pillar |
| `intro-movement-diagonal-1440x900.png` | Quinn mid-walk up-left (back view, mirrored) |
| `intro-movement-touch-slide-390x844.png` | Phone: finger slid onto down-right, that button lit, Bram walking |
| `intro-movement-touch-walking-390x844.png` | Phone: Quinn walking down on the touch pad |
| `intro-movement-touch-united-390x844.png` | Phone: after a touch-only route, party united |
| `intro-check` shots (W1) | refreshed by the unchanged check run |

## Still a spike, and not proven

- **No real iPad or phone was used.** Touch was Chrome's emulated touch pipeline (`Input.dispatchTouchEvent`, 390x844, `mobile: true`). Not measured: iPad Safari's pointer-event and implicit-capture behaviour on the pad, the Web Audio unlock on the first touch (the chord was verified as `AudioContext.state === 'running'` and counters, never listened to), multi-touch with palm contact, and `-webkit-touch-callout` on long press. To prove it: open `/intro.html` on the iPad, hold the pad, slide, two-finger a diagonal, unite, and listen.
- Frame cost on a school laptop or an older iPad is not measured. The fixed step runs at most 12 simulation steps per frame (a 0.1 s clamp).
- No gamepad, no hero-vs-hero collision, no camera, no rooms; one room, three heroes, one active at a time.
- `Press Start 2P` comes from Google Fonts; offline the tags and captions fall back to monospace at the same pixel size.
- The 8 facings are front/back x mirror x an arrow, not eight drawn sprites. Side and diagonal views reuse the front sprite; it reads in the contact sheet but it is not eight-way art.
- Nothing was deployed, pushed or published.

## Commands

```
node tools/intro-check.mjs
node tools/intro-movement-check.mjs      # npm run intro-movement
npm test
```

## Exact output

### node tools/intro-check.mjs
```
server http://127.0.0.1:37277/  viewports 1440x900 and 390x844  chrome headless
PASS  index: top nav has a Prologue link to intro.html  href=intro.html
PASS  intro: page and staff render without waiting
PASS  intro: starts as Bram (root) and not united  active=root
PASS  intro: treble staff SVG and chord symbol C visible before uniting
PASS  intro: notes are C4 root, E4 third, G4 fifth at concert pitches  C4:root:Bram:261.63, E4:third:Tia:329.63, G4:fifth:Quinn:392
PASS  intro: legend labels root, third, fifth
PASS  intro: three note stones C, E, G on chips
PASS  switch: key 2 selects Tia (third)
PASS  switch: Tab cycles to Quinn (fifth)
PASS  switch: key 1 selects Bram (root)
PASS  move: ArrowUp walks Bram up and he faces up  y 100 -> 64
PASS  collision: wall stops the hero inside the room  y=64
PASS  stone: Bram stands on C, onStone true  y=199
PASS  status: C is placed and the prompt moves on  C ✓ · Walk Tia (third) to E, Quinn (fifth) to G. Switch heroes with 1 / 2 / 3 or Tab.
PASS  stone: Tia (third) on E  y=199
PASS  stone: Quinn (fifth) on G  y=198
PASS  unite: all three stones trigger the united state
PASS  audio: C major chord played (C4, E4, G4), audio context running  plays=1 audio=running
PASS  unite: "The party unites!" banner visible
PASS  unite: staff stays visible and is highlighted
PASS  unite: all three stone chips are done
PASS  unite: status text names C major and C4/E4/G4  The party unites! C major — C4 (root) · E4 (third) · G4 (fifth).
PASS  audio: replay button enabled and replays the chord
PASS  reset: room returns home, not united
PASS  touch: holding the on-screen down button walks the active hero  y 100 -> 135
PASS  touch: tapping Tia switches the active hero
PASS  layout: touch controls fit a 390 px viewport
PASS  console: no page errors

28/28 checks passed
```

### node tools/intro-movement-check.mjs
```
server http://127.0.0.1:46011/  chrome headless  1440x900 keyboard, 390x844 touch
PASS  page: ready
PASS  speed: 110 px/s in all 8 directions, diagonals included  up 110.00 | up-right 110.00 | right 110.00 | down-right 110.00 | down 110.00 | down-left 110.00 | left 110.00 | up-left 110.00
PASS  facing: arrows and WASD combos give 8 distinct facings and move that way  ArrowUp=up ArrowUp+ArrowRight=up-right ArrowRight=right ArrowDown+ArrowRight=down-right ArrowDown=down ArrowDown+ArrowLeft=down-left ArrowLeft=left ArrowUp+ArrowLeft=up-left w+d=up-right s+a=down-left
PASS  keys: releasing one key of a diagonal leaves the other walking (up)  facing=up held=up
PASS  keys: w and ArrowUp held together, releasing w keeps walking  held=up
PASS  diagonal: real keys down+right walk equal x and y (45 degrees)  dx 23.33 dy 23.33
PASS  diagonal: real keys cover the same ground per second as straight (distance / sim time, keys held)  110.00 px/s
PASS  facing: a diagonal released key by key (ms apart) still reads as the diagonal  facing=down-right
PASS  pillar: Bram walking right stops flush at the left pillar face (x = 132 - 11 = 121)  x=121
PASS  pillar: pushing diagonally into the face slides along it and does not enter  x=121 y 151.7 -> 163.37
PASS  pillar: Tia walks between the pillars and stops flush on each side (229 and 171)  right 229, left 171
PASS  pillar: from above, Bram stops flush on the pillar top (feet y = 138 - 3 = 135)  y=135 x=146.3
PASS  wall: Bram stops flush at the left wall (x = 30) and does not walk in place  x=30 moving=false facing=left
PASS  wall: and flush at the top (y = 64)
PASS  wall: Quinn flush at the right wall and bottom (x = 370, y = 236)  x=370 y=236
PASS  collision: no hero overlaps a solid after all of the above
PASS  walk cycle: one footstep every 14 px walked (bob toggles on that cadence)  13 toggles over 198.0 px (expect ~14.1)
PASS  walk cycle: standing still has both feet down
PASS  pose: up-facings use the back view, left-facings are mirrored, all 8 map correctly  11111111
PASS  switch: key 2 counts one switch, the ring pulse draws then fades  229 floor pixels differ between 0.11 s and 0.9 s after the switch
PASS  switch: tapping Quinn on the canvas selects the fifth  active=fifth
PASS  switch: tapping empty floor leaves the active hero alone
PASS  switch: re-selecting the active hero does not count or pulse again
PASS  shots: 8-facing contact sheet saved (Tia, each arrow and diagonal)
PASS  diagonal: Quinn mid-walk up-left is moving, facing up-left  facing=up-left
PASS  touch layout: eight pad buttons, each at least 44 px, whole pad and hero buttons inside 390x844 with no sideways scroll
PASS  touch layout: the room canvas does not trap page scrolling (touch-action auto), the pad does (none)
PASS  touch: holding the down button walks and lights the button  odo 0 -> 38.5
PASS  touch: sliding the same finger onto down-right turns the hero to down-right  facing=down-right held=down-right
PASS  touch: lifting the finger stops the hero and clears the pad
PASS  touch: two fingers (down + right) make a diagonal  facing=down-right dx 23.330000000000013 dy 23.33
PASS  touch: lifting one of the two fingers keeps the other direction (down)  held=down
PASS  touch: dragging the finger off the pad stops the hero (no runaway walk)
PASS  touch: tapping the Tia button switches the active hero
PASS  touch: tapping Quinn on the canvas switches to Quinn
PASS  touch: a touch-only route puts Bram on C, Tia on E, Quinn on G and unites the party with the C major chord  root:true third:true fifth:true
PASS  console: no page errors

37/37 checks passed
```

### npm test (summary)
```
ℹ tests 56
ℹ suites 0
ℹ pass 56
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
✔ walk: every direction covers the same ground per second, diagonals included (5.430387ms)
✔ walk: arrow keys and pad buttons mix: up+right equals up-right, opposites cancel, three keys settle (0.644927ms)
✔ walk: eight distinct facings, one per direction (0.137201ms)
✔ walk: the homes, stones and plates are legal places to stand (0.144511ms)
✔ walk: feet stop flush against every pillar face, from all four sides, at any frame rate (5.154664ms)
✔ walk: feet stop flush against all four walls (0.228052ms)
✔ walk: a diagonal into a pillar slides along its face and never sticks or enters (0.124751ms)
✔ walk: 40,000 random steps of random 8-way input at random frame times never put the feet in a solid (12.735953ms)
✔ walk: from every home there is a route to every stone (flood fill over the walkable floor) (20.535475ms)
✔ walk: pressing down from home puts each hero on its own stone, and no other (0.289483ms)
```
