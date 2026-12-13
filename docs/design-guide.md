# Music theory RPG + rhythm game build guide

Dec 12, 2026 · @Nicolas

## Verdict

All the pieces of this game exist separately, but nobody has combined them into a classroom theory game you can use. Worth building, but only if you build it from the inside out: the chord-on-the-beat loop first, the RPG and 3D world last.

- **Is there a point?** Yes. Open-source rhythm engines exist (Bemuse, YARG) and so do chord trainers (Chord Nebula, aQWERTYon). None of them asks students to make a harmonic decision under time pressure, together. That missing piece is your game.
- **Should you fork something?** Not for the first version. A chord-on-the-beat prototype is roughly 300–500 lines in one HTML file. Learning Bemuse's React/Pixi codebase or YARG's Unity project would cost more than writing that file with an AI coding tool. Borrow their ideas (timing windows, chart formats, input handling), not their code.
- **The biggest risk is the RPG.** Character menus, stats and quests take the most time to build and teach the least theory. They also slide into the badge-style gamification you already find lame. Below, the roles are redesigned so each one changes *what you play*, not what you collect.
- **Giant Steps is a great final boss and a terrible first level.** Plan on 5–6 easier bosses before it (see Boss quests).
- **What to do first:** build the 40-minute spike (next sections) in one evening and test it on your school laptops this week. If students won't play it for 20 minutes, nothing else in this plan matters.

## What already exists

Use these as references, or as things to play in class right now, while your own build catches up.

| Project | What it is | Platform / license | How to use it |
| --- | --- | --- | --- |
| [Bemuse](https://github.com/bemusic/bemuse) | Web rhythm game that plays BMS charts; React, Redux, PixiJS | Browser, AGPL-3.0 | Study its timing windows and Web MIDI/gamepad input. If you host a modified version, AGPL requires you to publish your source. |
| [YARG](https://github.com/YARC-Official/YARG) | Guitar Hero-style game: five-fret guitar, drums (plastic or e-kit), vocals, pro guitar | Unity/C#, downloaded, LGPL-3.0 | Works with your USB e-drum kit now. Too heavy to fork for a theory game. |
| [midistar](https://github.com/jeremy-collette/midistar) | Falling-notes game: play any MIDI file with a computer keyboard or MIDI instrument | Desktop, free | A quick melody-reading day with no build needed. |
| [Chord Nebula](https://github.com/yottanami/chord_nebula) | Web trainer for major/minor chords, inversions and progressions, with a game mode | Browser + MIDI keyboard | Reference for chord-checking feedback. |
| [aQWERTYon](https://www.musedlab.org/aqwertyon) | NYU MusEDLab's computer-keyboard instrument: rows play scales, columns play chords, so there are no wrong notes | Browser | The model for chord input on a laptop keyboard. Can be a class activity as-is. |
| [Colla Parte](https://yonam.itch.io/colla-parte) | Game-jam rhythm game: two players split one 61-key MIDI keyboard by octave | Windows download | Proof that several players can share one MIDI keyboard. |
| [CadenzaVR](https://github.com/CadenzaVR/cadenza) | Open-source WebXR rhythm game built on A-Frame/Three.js; keyboard, taiko and trombone modes | Browser, open source | Reference for the Three.js world. |
| [tonal](https://www.npmjs.com/package/tonal) | JavaScript theory library: notes, intervals, chords, scales, keys | npm / CDN | Turns chord symbols into pitch classes for your chord checker. [midi-chords](https://github.com/fheyen/midi-chords) shows live chord naming over Web MIDI. |

One constraint to plan around: per [MDN](https://developer.mozilla.org/docs/Web/API/Web_MIDI_API), the Web MIDI API does not work in every major browser and requires HTTPS. Safari is the usual gap, so test on the browsers your students actually have before relying on MIDI. Computer-keyboard input works everywhere.

## The 40-minute spike: "Chord Crew"

One HTML page, one pop progression, groups of three, where each student plays one note of every chord on the beat. It tests the single idea everything else depends on: **a chord is a team.**

**What to build (one evening):**

- A scrolling lane of chord blocks for I–V–vi–IV in C (C, G, Am, F), at 80 bpm with one chord every 4 beats, under a simple drum-and-bass backing track.
- Three roles per chord: **Root**, **Third**, **Fifth**. Each student's screen shows only their note name for the next chord (C, E or G for C major).
- Input: computer keyboard, using the common DAW layout (A W S E D F T G Y H U J = C to B). Each student plays one key per chord, which avoids the keyboard-ghosting problem (see Risks).
- Sound: each note sounds only if it is hit on time. A missing third leaves a hollow fifth, so the group *hears* what is missing. That audible gap is the main feedback, not the score.
- Score: the percentage of chords the whole team completed. No individual leaderboard.
- Simplest setup: three laptops that each run the same page, started together on a shared count-in. If your sync layer is ready, use it; if not, "3, 2, 1, go" is accurate enough at 80 bpm with long chords.

**Lesson plan:**

1. **0–5 min:** Play 20 seconds of a current I–V–vi–IV song. Ask: how many different chords? (Answer: four.)
2. **5–12 min:** Show that a triad is three notes stacked in thirds. Assign Root/Third/Fifth in trios.
3. **12–25 min:** Play rounds. Rotate roles every round so everyone plays each part.
4. **25–32 min:** "Ear round": the note names disappear and only the chord symbol shows, so students work out their own note.
5. **32–37 min:** Boss round: same progression at 110 bpm, two beats per chord.
6. **37–40 min:** Exit ticket: "Write the three notes of F major. Which one did you play?"

**Signs it worked:**

- Most trios complete at least 60% of chords at 80 bpm by the end.
- Students talk to each other about notes ("you missed the A") without being prompted.
- Most exit tickets spell F–A–C correctly.

If the first two don't happen, change the loop before building anything else.

## Design principle: one loop, not two games

An "RPG plus rhythm game" usually becomes two games glued together: a menu game wrapped around a reflex game. Students learn the reflex and skip the menus. The fix is to let the RPG layer change only the musical task inside one loop:

**Hear → Decide → Play on time → Hear the result**

- **Theory lives in Decide.** If students can succeed by reacting to colored lanes, they are learning to react to colors, not theory. Every level should require a decision, such as which note, which chord comes next, or where we are in the key.
- **Time pressure lives in Play.** That gives you the steady-beat work you want.
- **Feedback lives in Hear.** Wrong or missing notes should sound wrong or missing. Use the score only as a summary.
- **Progression = musical vocabulary, not stats.** Leveling up unlocks new material: triads → seventh chords → secondary dominants → modulation. Use no HP bars or XP. A student's "level" is literally what they can play.

Check every feature with one question: does this change what the student hears, decides or plays? If not, cut it or postpone it.

## Roles, condensed

Seven roles become four playable party roles, with the other three moved elsewhere. Each role is a different verb on the same chart, so a party of four mixed-ability students can play one song together.

| Role | Absorbs | What you do in a song | Theory it trains | Input |
| --- | --- | --- | --- | --- |
| **Performer** | performer | Play the written notes or chord on time | Chord spelling, voicing, steady beat | QWERTY, MIDI keys, e-drums |
| **Analyst** | theorist | See the chart early and call the next chord as a Roman numeral; correct calls reveal it for the party | Function, key, cadence | Number keys 1–7 or a few buttons |
| **Improviser** | improviser | Given the chord, choose your own notes; scored on chord tones landing on strong beats | Chord tones vs. passing tones | QWERTY or MIDI |
| **Arranger** | composer + teacher | Between rounds, write or edit the chart the party plays next: progression, voicing, tempo | Composition, form, voice leading | Chart editor |

**Where the other three go:**

- **Musicologist** belongs in the history world (Three.js section). Exploring there unlocks songs and bosses, so the walkthrough feeds the rhythm game instead of competing with it.
- **Teacher** becomes the Arranger's support powers: slowing tempo, turning on hints, or simplifying a voicing for a teammate. Peer teaching happens through the chart.
- **Researcher** is you, not a role. It is the data log described under Components.

The Analyst role matters most for theory. Without it, the game teaches reading and reflexes. With it, someone at the table is always thinking about function.

## Core mechanics

### Judging a chord

- **Group note-ons into one attempt.** Treat notes that arrive within about 50 ms as one chord, because nobody hits three keys at exactly the same time. Tune this number on real students.
- **Compare pitch classes, not exact notes.** A C-major attempt passes if {C, E, G} are all present, in any octave. Doubled notes are fine. Wrong pitch classes cost partial credit, not a full miss.
- **Use generous timing windows for 11-year-olds.** Start with about ±120 ms for "hit" and ±60 ms for "tight", then narrow them by level. Log the actual timing error in milliseconds whatever the window.
- **Score inversions only once taught.** Add bass-note checking later as its own skill ("play it in first inversion").

### Input ladder

1. **Function keys:** one key per Roman numeral (1–7). Tests function and timing only.
2. **One note per player (QWERTY):** the Chord Crew spike. Tests spelling, shared across a team.
3. **Whole chord (QWERTY or MIDI):** one player builds the full triad or seventh chord.
4. **Voicing (MIDI):** voice leading counts, e.g. common tones held and smallest movement scored higher.
5. **E-drums:** a rhythm-section role for your kit; it locks the groove and triggers the backing track's fills.

### Co-op modes

- **Split chord:** root/third/fifth/seventh across 3–4 players. The chord completes only if everyone hits their note, so the team is responsible together.
- **Call and response:** the Analyst calls the numeral, then the Performers play it on the next downbeat.
- **Relay:** each player owns one section of the form (verse, chorus, bridge), which teaches form.
- **Rhythm section:** drums plus bass-root player plus chord player. This is closest to a modern band.

### Difficulty dials

You can change these independently: tempo, chord rate (one per bar vs. one per beat), vocabulary (triads → 7ths → extensions), lookahead (how early the next chord appears), and what the screen shows (note names → chord symbol → Roman numeral → nothing, which is ear mode). Moving down the last dial is where students learn the most theory.

## Boss quests

A boss is a progression that adds one new skill, played in phases that speed up or strip away help. The boss's "attacks" are musical events, such as a key change, a borrowed chord or a faster chord rate. The party survives by recognizing each event and playing through it.

| Boss | Progression | New skill | Start tempo |
| --- | --- | --- | --- |
| Four-Chord Hydra | I–V–vi–IV | Triads, major vs. minor | 80 bpm, 1 chord/bar |
| Pachelbel's Loop | I–V–vi–iii–IV–I–IV–V (public domain) | Longer progressions, bass line motion | 70 bpm |
| Twelve-Bar Golem | 12-bar blues, I7–IV7–V7 | Dominant 7ths, form | 90 bpm |
| Andalusian Serpent | i–VII–VI–V | Minor keys, the major V in minor | 90 bpm |
| Pasillo Spirit (optional, local) | An Ecuadorian pasillo in minor, i–iv–V7–i | 3/4, harmonic minor | 100 bpm in 3 |
| Circle Wyrm | ii–V–I chains moving down in fifths | ii–V–I, 7th chords, voice leading | 100 bpm |
| **Giant Steps** | Coltrane changes: three key centers a major third apart (B, G, E♭) | Fast modulation, V–I into distant keys | 60–80 bpm, rising |

### Giant Steps as the final boss

The original runs at roughly 280–290 bpm, with chords changing every one or two beats. No middle schooler beats that, and few adults do. Design it in phases:

1. **Phase 1: the three homes.** Only the tonic chords (Bmaj7, Gmaj7, E♭maj7), played slowly as shell voicings (third + seventh). The Analyst's job is to name which home key the music is in.
2. **Phase 2: the doorways.** Add the V7 chord before each tonic. The boss "teleports" between keys, and the party has to hear the move coming.
3. **Phase 3: full changes,** still slow, with ii–V–I's in all three keys.
4. **Phase 4: tempo ramp.** Speed up 10 bpm per successful chorus. The class record tempo becomes the leaderboard, a shared goal rather than individual ranking.

Copyright note: chord progressions generally can't be copyrighted, but melodies and recordings can. Ship your own backing tracks over the changes, not the original recording or the melody, and check this with someone qualified before publishing anything publicly.

## Component build guide

Build nine components as separate modules, each with its own test page, so you or an AI coding tool can work on one without breaking the others. Multiplayer sync and audio rendering are yours. These specs define what those layers have to deliver.

| # | Component | Job | Suggested tech | Done when |
| --- | --- | --- | --- | --- |
| 1 | Clock | One source of truth for musical time; everything is scheduled and judged against it | AudioContext.currentTime with a lookahead scheduler; your server offset for multiplayer | A metronome runs 10 minutes with no audible drift, and two laptops click together |
| 2 | Chart format | A song as data: tempo, meter, chord events, role parts | Plain JSON (below); tonal expands chord symbols into notes | A student can hand-write a chart in 10 minutes |
| 3 | Input layer | Turns QWERTY, Web MIDI, gamepad and e-drums into one stream of {player, pitch, time} | Key events, Web MIDI, Gamepad API; timestamps converted to the audio clock | A latency calibration screen (tap along to clicks) saves an offset per device |
| 4 | Judge | Groups notes into attempts, checks pitch classes and timing, scores team chords | Pure functions, unit-tested | Recorded test inputs give the expected scores |
| 5 | Audio | Backing track plus player sounds; plays only the notes that were hit | Your current tools (Tone.js, Faust, etc.) | A missed third is clearly audible |
| 6 | Highway | Shows upcoming chords per role and lookahead | Canvas 2D or PixiJS; leave Three.js for later | Stays at 60 fps on your weakest school laptop |
| 7 | Roles | A config that changes what the highway shows and what the judge expects | Role definitions as data | Adding a role means writing config, not new code |
| 8 | Map / progression | Unlocks chord vocabulary and bosses | A simple node map; save to localStorage or your server | Unlocks match the vocabulary ladder |
| 9 | Data log | Records every attempt: student, chord, timing error, missing notes | CSV/JSON export | You can chart one student's timing error over a term |

Component 9 is the researcher role. Design it now, even if it is basic, so a later formal study can use the data without rebuilding the game. Check consent requirements before collecting anything identifiable.

### Chart format sketch

```json
{
  "title": "Four-Chord Hydra",
  "bpm": 80, "meter": [4, 4], "key": "C major",
  "events": [
    { "bar": 1, "beat": 1, "chord": "C",  "roman": "I",  "dur": 4 },
    { "bar": 2, "beat": 1, "chord": "G",  "roman": "V",  "dur": 4 },
    { "bar": 3, "beat": 1, "chord": "Am", "roman": "vi", "dur": 4 },
    { "bar": 4, "beat": 1, "chord": "F",  "roman": "IV", "dur": 4 }
  ],
  "roles": { "split": ["root", "third", "fifth"] }
}
```

Store chord symbols, not note lists. The game works out the notes, voicings and role parts, so one chart serves every input mode and difficulty.

### Working with an AI coding tool

- Give it one component and its "done when" test per session, never "build the game".
- Have it write the Judge as pure functions with tests first. That is the part where silent bugs would hurt students.
- Commit the spike as-is, then refactor it into these modules. Don't design the architecture before students have played anything.

## Music history walkthrough (Three.js)

Build it as a museum hallway where every room unlocks a boss or song, not as an open world. Walking simulators take a lot of work, and 11-year-olds wander. The value is in the room content and the link back to playing, not in the 3D.

**Each room holds the same four things:**

1. A short listening clip that plays as positional audio, fading in as you approach (Three.js PositionalAudio).
2. Three short facts on objects in the room: a poster, a record, an instrument.
3. One playable artifact, such as a jukebox that plays the room's characteristic progression or groove.
4. A door that unlocks the matching boss in the rhythm game.

| Room | Characteristic idea | Unlocks |
| --- | --- | --- |
| Blues | 12-bar form, dominant 7ths | Twelve-Bar Golem |
| Early rock and roll | I–IV–V, backbeat | Drum role |
| Doo-wop / 60s pop | I–vi–IV–V | Pachelbel's Loop |
| Funk | One-chord vamp; the groove carries the song | Rhythm-section mode |
| Jazz club | ii–V–I, swing | Circle Wyrm, then Giant Steps |
| Hip-hop | Sampling and loops | Arranger chart editor |
| 2000s–now pop | I–V–vi–IV everywhere | Four-Chord Hydra |
| Latin American room | Pasillo, cumbia, reggaeton (dembow) | Pasillo Spirit; new grooves |

**Tech notes:**

- A-Frame (built on Three.js, used by CadenzaVR) is faster for rooms and click-targets than raw Three.js. Drop to Three.js when you need custom effects.
- Use PointerLockControls with WASD, plus a click-to-teleport mode for students who struggle with first-person controls.
- Build one room in grey boxes first and test whether students read anything in it before modeling more.

**On AI-written content:** AI can generate these rooms quickly, but popular music history is full of confident myths (who "invented" a style, first-recording claims). Check every fact against a source you would accept from a student. Kids will quote the game back to you as truth.

## Build order

Each step has a gate: a classroom result you need before moving on. If a gate fails, fix that step before building further.

1. **Spike (one evening):** Chord Crew, one HTML file, QWERTY, one progression.
   - Gate: test on school laptops for key ghosting and audio lag, then run one 40-minute class.
2. **Split-chord co-op across laptops:** your sync layer, or a shared count-in.
   - Gate: trios complete 60%+ of chords at 80 bpm.
3. **Chart format and student authoring:** students write a chart for a song they like.
   - Gate: a student chart plays without your help.
4. **Full-chord input with MIDI keyboard:** input ladder steps 3–4.
   - Gate: the judge's scores match your own ear on 20 recorded attempts.
5. **Analyst and Improviser roles.**
   - Gate: students can name the next chord's function before it arrives.
6. **First three bosses** (Hydra, Pachelbel, Golem).
   - Gate: students ask to play again.
7. **Data log and progression map.**
   - Gate: you can see each student's weakest chord.
8. **Giant Steps boss.**
9. **One history room** in grey boxes.
   - Gate: students read the room and open its door to a boss.
10. **More rooms, art, polish.**

Steps 1–3 are enough for a semester of class use. Everything after that is optional.

## Risks and open questions

**Risks:**

- **Keyboard ghosting.** Many laptop keyboards drop some three- or four-key combinations. That is why the spike uses one key per player. Test whole-chord QWERTY mode on your actual hardware before promising it.
- **Audio latency.** Budget laptops and Bluetooth speakers can add 100+ ms. Without a calibration step, the game will mark students as late when they are on time, which teaches the wrong beat.
- **Web MIDI support.** It is missing in some browsers and needs HTTPS (see What already exists).
- **Scope.** The RPG map and 3D world can take months and add little theory. Keep them behind the gates.
- **Reflex vs. understanding.** Students can get good at the game without learning theory. Test transfer off-screen: can they spell the chord on paper or a real keyboard, or name it by ear?
- **Copyright.** Use progressions and your own backing tracks; don't distribute commercial recordings.

**Open questions for you:**

- [ ] Which grade first: 6B (fast feedback, your homeroom) or older MYP students who could also help build charts?
- [ ] One device per student, or shared laptops? This decides whether split-chord co-op is local or networked.
- [ ] Class-only, or also home play? Home play needs hosting, accounts and a privacy decision.
- [ ] Is this a classroom tool only, or also a study? If a study, plan the data log and consent before step 7, not after.
