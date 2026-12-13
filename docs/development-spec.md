# Chord Crew development spec

Dec 12, 2026 · @Nicolas

## Summary

Chord Crew is a working single-player prototype. Your local build adds three things: a sync server, so a party of 3–4 laptops plays one chart on a shared clock; a projector view showing one boss that every party damages together; and a data log. Everything else (judging, chiptune audio, pixel art, powers, floors, riddles) already works in the reference build and can be split into modules unchanged.

**Reference build:** `index.html`, sent with this doc. It is one file with no dependencies apart from two Google Fonts. Each part is a labelled section of the script, so it splits cleanly:

| Section in the file | Becomes module | Owns |
| --- | --- | --- |
| theory | `theory.js` | Chord spelling, Roman numerals (pure functions) |
| settings | `settings.js` | Teacher settings, saved settings, chart parsing |
| chiptune audio | `audio.js` | Square, triangle and noise voices; swell voice |
| pixel art + story scene | `scene.js` | Sprites, bosses, barks, dialogue, damage numbers |
| dungeon map, riddle doors | `content.js` | Floors, tiers, quiz bank, progress |
| class powers | `powers.js` | Groove, Swell, Power chord |
| game | `judge.js` + `transport.js` | Event building, scheduling, judging, scoring |
| pixel highway, keyboard, MIDI, calibration | `ui/*.js` | Input and rendering |

**What stays local and what goes on the network:** each laptop judges its own notes, because only it knows its own input and audio delay. The server only combines results: party chords, the Harmony bonus, boss health and progress. That keeps network delay out of the timing judgement entirely.

## System architecture

```mermaid
flowchart LR
  R["Root laptop (Bram)<br/>judges its own notes<br/>plays its own note"] <-->|"hits: timing error in ms / start, chord results, powers"| S
  T["Third laptop (Tia)<br/>judges its own notes<br/>plays its own note"] <--> S
  F["Fifth laptop (Quinn)<br/>judges its own notes<br/>plays its own note"] <--> S
  S["Sync server<br/>master clock, shared start<br/>party chords and Harmony<br/>shared boss health<br/>data log (CSV)"] -->|"boss, chords"| P["Projector view<br/>shared boss scene<br/>party rows and Harmony<br/>drums and count-in"]
```

The three student laptops in a party talk only to the sync server, never to each other. The projector only displays results and never judges notes. A raid is several parties connected to the same server, with one shared boss.

## Clock sync and network protocol

The server's clock is the master clock. Clients only need to agree on one start time; after that, each one plays the chart from its own audio clock. Over a 3-minute song, audio clocks drift far less than the timing windows (±70–150 ms).

### Clock sync

1. **Estimate the offset.** The client sends 10 `ping` messages, 50 ms apart. For each reply: `rtt = c1 − c0` and `offset = s − (c0 + c1) / 2`. Keep the offset from the sample with the smallest round-trip time. Repeat every 30 s while in the lobby.
2. **Schedule the start.** The server sends `start.at` (server ms), at least 1.5 s ahead. The client converts it: `audioStart = ctx.currentTime + (at − (performance.now() + offset)) / 1000`. Use `ctx.getOutputTimestamp()` to tie `performance.now()` to the audio clock more precisely.
3. **Correct for each device.** Subtract the laptop's calibrated delay (the existing Calibrate step) when judging, exactly as the prototype does now.
4. **Report times relative to the chart.** Every hit is reported as `err` in ms against the chord's start time on the chart, never as a wall-clock time. Errors from different laptops are then directly comparable.

### Messages (JSON over WebSocket)

| Message | Direction | Fields | Purpose |
| --- | --- | --- | --- |
| `hello` | client → server | `id`, `name`, `party`, `role`, `calib` | Join a party with a part |
| `ping` / `pong` | both | `c0`; reply adds `s` | Clock offset |
| `lobby` | server → all | `parties[]`: members, roles, ready | Projector and clients show who is in |
| `load` | server → all | `floor`, `tier`, `chart`, `seed` | Everyone loads the same chart and riddles |
| `start` | server → all | `at` (server ms), `bpm`, `bpc` | Shared start |
| `hit` | client → server | `party`, `ev`, `part`, `err`, `pc`, `pat?`, `held?` | One judged note; also pattern hits and swell results |
| `chord` | server → party + projector | `party`, `ev`, `parts{}`, `harmony`, `dmg` | Party result for one chord |
| `boss` | server → all | `hp`, `lastParty`, `crit`, `dead` | Shared boss health |
| `power` | server → party | `kind`, `level` | Shared shield and crescendo state |
| `end` | server → all | `win`, `stats` per party | Final screen and progress |

```json
{"t":"hit","party":"P3","ev":17,"part":"third","err":-22,"pc":4,"held":0.86}
```

```json
{"t":"chord","party":"P3","ev":17,"parts":{"root":-8,"third":-22,"fifth":11},"harmony":true,"dmg":4.6}
```

**When a party chord is resolved:** when every part has reported, or 250 ms after the chord's latest timing window closes, whichever comes first. A part that never reports counts as a miss for that chord.

## Game rules

These are the rules as built in the reference file, plus the rules for multiplayer (marked **new**).

### Judging

- **A press counts toward the nearest open chord** whose start is within the timing window: ±150 ms (Novice), ±110 ms (Adept) or ±70 ms (Master).
- **Pitch class only, any octave.** A wrong pitch class counts as a wrong note and the boss taunts with the note's name. It does not count as a miss on its own.
- **Crit:** every required part lands within half the window.
- **A chord resolves** when its window closes: made, half (whole-chord mode with some notes missing) or missed.

### Damage and winning

- Base damage per made chord = `100 / (0.65 × judged chords)`. Making 65% of chords defeats the boss.
- Multipliers stack: crit ×1.25; Crescendo ×1.5; Power chord ×2; **new** Harmony ×1.3.
- Half chord = 0.4 × base. Riddle door answered correctly = −6 HP before the fight.
- **New, raid mode:** boss HP = `100 × number of parties`. Each party's damage is calculated from its own chords and added to one shared health bar.

### Class powers

| Class | Power | How it is earned | Effect | Musical skill |
| --- | --- | --- | --- | --- |
| Root (Bram, bass) | Groove shield | Play the fifth halfway through a chord (beats 1 and 3: root then fifth) 4 times | Next miss doesn't break the combo and the boss can't hit | Root–fifth bass pattern, steady subdivision |
| Third (Tia, strings) | Swell → Crescendo | Hold the third for at least 80% of the chord, 3 times | Next 4 made chords deal ×1.5 | Sustain; hearing major vs. minor colour |
| Fifth (Quinn, brass) | Power chord | 4 crits in a row | Next made chord deals ×2 | Stable, accurate timing |
| **New:** Seventh (warlock) | Tension | Add the 7th on dominant chords | Doubles damage on the V → I resolution | Dominant 7ths, resolution |
| **New:** Drummer (e-kit) | Lock-in | Kick on 1 and 3, snare on 2 and 4, within the window | Widens the party's timing window by 20 ms while held | Backbeat, timekeeping |

**New, party-wide powers:** in multiplayer, the Groove shield protects the whole party, and Crescendo boosts the whole party's damage. The server owns these and broadcasts `power` messages.

### Harmony bonus (new, multiplayer only)

A party chord earns Harmony when every part was made and the spread between the parts' `err` values is 30 ms or less. This is the mechanic that rewards listening to each other, not just to the click. Flash it on the projector.

### Rules that keep it safe for a classroom

- **No player eliminations.** A student who misses 3 chords in a row is "downed". A teammate's next crit revives them.
- **The boss never targets one student.** Attacks always hit the whole party.
- **No individual leaderboards on the projector.** Show party and class results only.

## Projector view

The projector shows one big shared scene and plays the backing track. Student laptops play only their own notes, so the room hears every chord being built live.

- **Route:** the same app at `#projector`. It joins as a `viewer`, never judges notes, and only follows `boss`, `chord`, `lobby` and `end` messages.
- **Layout, top to bottom:** boss scene at 2× scale with shared HP; one row per party (party name, three or four class sprites that light up when their part lands, a Harmony flash); then the current and next chord in large type, using that tier's labels.
- **Audio:** the projector plays drums and the count-in. Calibrate it separately, because HDMI audio often adds 50–150 ms of delay. Turn drums off on every student laptop.
- **Teacher controls** (keyboard on the projector machine): start or stop, choose floor and tier, unlock, pause between choruses, show riddles to the whole class. Space starts and Escape stops, as in the prototype.
- **What it never shows:** individual names next to misses, or individual timing. Party-level results only.
- **Readability:** design for the back row. Chord labels at least 64 px on a 1080p projector, with the pixel font for headings only.

## Content

All content is plain data (`FLOORS`, `TIERS`, `QUIZ`, `STG` in the reference file), so you and students can add to it without touching the game code.

### Floors

| Floor | Boss | Chords | Base tempo, beats per chord | New skill |
| --- | --- | --- | --- | --- |
| 1 | Four-Chord Hydra | C G Am F | 80, 4 | Major and minor triads |
| 2 | Doo-wop Wraith | C Am F G | 84, 4 | The vi chord |
| 3 | Twelve-Bar Golem | 12-bar blues in C | 96, 4 | Form |
| 4 | Canon Golem | C G Am Em F C F G | 72, 4 | Eight-chord loop, iii |
| 5 | Minor Mothkin | Am Dm E Am | 84, 4 | Minor key, raised 7th |
| 6 | Andalusian Naga | Am G F E | 92, 4 | Falling bass, major V in minor |
| 7 | Giant Steps Dragon | Coltrane changes as triads, 32 chords | 60, 2 | Three key centres a major third apart |

On Floor 7, each boss head is a key centre (B, G, E♭) rather than a chord, and Roman numerals show the key with them (`G:V`).

### Tiers

| Tier | Blocks show | Tempo | Timing window | Listen first |
| --- | --- | --- | --- | --- |
| Novice | Your note's name | Base | ±150 ms | Yes |
| Adept | Chord symbols | +16 bpm | ±110 ms | Yes |
| Master | Roman numerals | +32 bpm | ±70 ms | No |

### Riddle doors (multiple choice)

Before each boss, the party answers 2 random questions from that floor's set of 3. Each correct answer takes 6 HP off the boss; a wrong answer shows the explanation and the fight still starts. In multiplayer, put the riddle on the projector, give each party one answer (keys 1–4 on any laptop in the party) and apply the bonus per party.

```json
{"q":"In C major, the vi chord is…","a":["A minor","A major","F major","G minor"],"x":"The 6th note of C major is A. Built from the scale, A–C–E is a minor chord."}
```

The first entry in `a` is always correct; the game shuffles the order.

| Floor | Question | Answer |
| --- | --- | --- |
| 1 | Which notes make a C major chord? | C – E – G |
| 1 | In C major, the vi chord is… | A minor |
| 1 | What makes a chord minor instead of major? | Its third is a half step lower |
| 2 | In C major, which chord is IV? | F major |
| 2 | The notes of A minor are… | A – C – E |
| 2 | I–vi–IV–V is famous from doo-wop songs of which decade? | The 1950s |
| 3 | How many bars long is a standard blues chorus? | 12 |
| 3 | Which chord arrives in bar 5 of a 12-bar blues in C? | F (IV) |
| 3 | Which chord arrives in bar 9? | G (V) |
| 4 | In C major, E minor is which Roman numeral? | iii |
| 4 | The notes of E minor are… | E – G – B |
| 4 | A bass line that repeats over and over is called a… | Ground bass |
| 5 | Why is the V chord in A minor E major? | The 7th is raised to G# so it pulls up to A |
| 5 | The notes of E major are… | E – G# – B |
| 5 | A minor scale with a raised 7th is called… | Harmonic minor |
| 6 | The Andalusian cadence is named after a region of which country? | Spain |
| 6 | In Am – G – F – E, what does the bass do? | Steps down: A, G, F, E |
| 6 | In A minor, G major is which numeral? | VII |
| 7 | Who wrote "Giant Steps," recorded in 1959? | John Coltrane |
| 7 | B, G and E♭ are each how far apart? | A major third |
| 7 | Before a new key, Giant Steps usually plays that key's… | V chord |

### World map (next content layer)

A node map of the circle of fifths, not free walking. Tap a node and the party walks there in about 2 seconds.

- **Major-key towns** sit around the circle (C, G, D, F, B♭…). Neighbouring towns are one sharp or flat apart.
- **Doors open with a dominant chord.** To travel to G, the party plays D (the V of G) on the beat. Moving between towns is modulation.
- **Each town has a relative-minor dungeon underneath** (A minor under C). The current Floors 5–6 live under C.
- **The Giant Steps Dragon guards a portal** that cuts across the circle in major thirds.
- **Quests are musical tasks:** fill in a missing third by ear, copy a hummed progression as a chart, open a bridge with a deceptive cadence (V–vi). No collecting items.

## MYP alignment

Use the game for formative evidence and practice; keep summative judgements on the MYP Arts criteria. Boss health and victory must never become a grade. They measure one performance against a timing window, and the criteria describe much more than that.

The current Arts guide (for use from September 2022) names four equally weighted criteria: A Investigating, B Developing, C Creating/Performing, D Evaluating. The Year 1 strands below are quoted from schools' published copies of the guide; check them against your school's copy.

| Criterion | Year 1 strand | Where it lives in the game | Evidence you collect |
| --- | --- | --- | --- |
| A Investigating | Investigate a movement or genre related to the statement of inquiry; describe an artwork or performance from it | Each boss is a genre. Defeating one unlocks a bestiary page: where and when it comes from, plus one listening example you choose. Riddles check the facts. | A two-sentence description per boss in the process journal |
| B Developing | Practically explore ideas to inform the development of a final performance | Novice → Adept → Master tiers; trying different parts; the Arranger editing tempo and voicings before a performance | Practice-log data (timing error over attempts) plus a short plan: "Our party will play Floor 3 at Adept because…" |
| C Creating/Performing | Create or perform an artwork | A class raid performed live, or a party performing its own progression as the Mimic | A recorded performance, marked with your rubric, not by boss health |
| D Evaluating | Appraise their own artwork or performance; reflect on their development as an artist | The end-screen reflection prompt; a replay graph of their own timing | Journal entries answering the prompt, using the graph as evidence |

### How MYP shapes the story

- **Global context: Orientation in space and time.** The dungeon is a journey through places and eras: 1950s doo-wop, Baroque canon, blues, Andalusian Spain, 1959 jazz. The Dungeon Master's opening line for each floor sets the time and place; the riddles check them.
- **Alternative context: Personal and cultural expression.** Add a pasillo floor in a minor key (i–iv–V7–i, in 3/4), and let students suggest progressions from music they know. The Mimic floor already turns their own composition into the boss.
- **Key concept: Communication.** Related concepts from the guide's list, such as structure, genre and composition.
- **Example statement of inquiry:** "Musicians communicate as a community when each part in a musical structure supports the whole." The Harmony bonus and the powers that protect the whole party make that statement into game mechanics.

### How MYP shapes actions

| Game action | ATL skill | Learner profile trait |
| --- | --- | --- |
| Hitting Harmony together; reviving a downed teammate | Social: collaboration | Caring |
| Calling the next chord as the Analyst | Communication | Communicator |
| Choosing a tier; practising before a boss | Self-management | Risk-taker (Master tier) |
| Riddle doors; predicting the V chord before a new key | Thinking: critical thinking | Thinker |
| End-screen reflection; replay graph | Self-management: reflection | Reflective |

Keep riddles and reflection short, under a minute each. They support time spent playing; they shouldn't replace it.

## Data logging

Log one row per judged note on the server, and export it as CSV after class. This is the evidence for Criteria B and D, and it is what a future study would need.

| Field | Example | Note |
| --- | --- | --- |
| `session` | 2027-01-14-6B | Date plus class |
| `student` | S07 | Pseudonymous code; keep the code-to-name key off the server |
| `party`, `role` | P3, third |  |
| `floor`, `tier` | 1, Novice |  |
| `ev`, `chord` | 17, Am | Chord index in the chart, chord symbol |
| `result` | made / miss / wrong |  |
| `err_ms` | -22 | Timing error after the laptop's calibration |
| `pc_played` | 4 | For wrong notes |
| `held` | 0.86 | Third only: fraction of the chord held |
| `harmony` | 1 | Party chord only |

If any of this data might go into a publication, get consent and ethics approval in place before the first logged session, not afterwards. Students and parents should know what is recorded.

## Local test plan

Work through these in order on your own network before any class. Each step has a pass condition.

1. **One machine, three tabs.** Run the server locally and open three tabs as root, third and fifth in one party. Pass: party chords and Harmony resolve correctly. All three tabs share one audio device, so this tests the logic, not the timing.
2. **Clock offset accuracy.** Two laptops on the local network. Schedule a click on both at the same server time and record the room with a phone. Pass: the two clicks are under 20 ms apart in the recording. Repeat with the laptops on battery and on the school network.
3. **Three laptops, one party.** Calibrate each laptop. Play Floor 1 Novice with the projector providing drums. Pass: a deliberately well-played run scores Harmony on most chords, and the boss health on the projector matches the clients.
4. **Projector audio delay.** Run Calibrate on the projector machine using the projector's speakers. Pass: the count-in on the projector sounds in time with clicks scheduled on a laptop.
5. **Two parties, one boss (raid).** Pass: boss HP = 200, both parties' damage shows, and one party leaving mid-song does not freeze the other.
6. **Failure cases.** Pull Wi-Fi from one laptop mid-song; close a tab; join late. Pass: the song continues for everyone else, the missing part is treated as misses, and a late joiner waits for the next song.
7. **Back-row check.** Stand at the back of your room. Pass: you can read the current chord and the party rows on the projector.

**Timing to log for each test:** round-trip time and offset samples per client, spread of `err` across parts per chord, and frame rate on your slowest laptop.

## Build order

1. **Single-laptop classroom test** with the reference build as it is. Gate: on Floor 1 Novice, trios make 60% or more of chords and talk to each other about notes.
2. **Split the file into modules** (table in Summary) with no behaviour changes. Gate: the same automated playthrough passes.
3. **Sync server, clock offset and shared start.** Gate: test-plan steps 1–2.
4. **Party chords, Harmony and party-wide powers.** Gate: test-plan step 3.
5. **Projector view.** Gate: test-plan steps 4 and 7.
6. **Data log and CSV export.** Gate: you can graph one student's timing error over a session.
7. **Raid mode.** Gate: test-plan steps 5–6.
8. **Bestiary pages and journal prompts** (Criteria A and D).
9. **World map,** then the Seventh and Drummer classes.

## Open questions

- [ ] Which grade for the first test: 6B, or an older MYP class that could also write charts?
- [ ] Speakers or headphones on student laptops? Speakers make the chord audible in the room but add delay and noise; headphones are tighter but split the ensemble.
- [ ] Do student devices allow Web MIDI and WebSocket connections to a server on the school network?
- [ ] Which listening example goes on each boss's bestiary page?
- [ ] Will any data go into a study? If so, start the consent process now.

## Sources

- [MYP Arts subject brief, IB](https://www.ibo.org/globalassets/new-structure/brochures-and-infographics/pdfs/myp-brief_arts_en.pdf)
- [MYP criteria by subject group (Arts: Investigating, Developing, Creating/Performing, Evaluating)](https://clp.psdschools.org/sites/clp/files/2024-02/MYP%20Assessment%20Criteria%20Chart.pdf)
- [MYP Arts Year 1 objectives, school copy of the guide](https://www.hillsboroughschools.org/cms/lib/FL50000635/Centricity/Domain/3161/Arts%20Year%201.pdf)
- [Arts Year 3 objectives including Criterion D strands](https://www.hillsboroughschools.org/cms/lib/FL50000635/Centricity/Domain/3161/Arts%20Year%203.pdf)
- [Arts guide criteria, for use from September 2022/January 2023 (school copy)](<https://media.surreyschools.ca/media/Default/frf/8755/Grade%209%20and%2010%20Arts%20Criterion%20(1).pdf>)
