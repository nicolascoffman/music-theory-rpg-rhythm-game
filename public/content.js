// Game content as plain data: presets, floors, tiers, riddles, bestiary and reflection options.
// Pure: no DOM. Attaches to globalThis.CC.content (classic <script> in the browser, side-effect import in tests).
(() => {
// Presets for the Dungeon Master select. `id` names the stage art in art.js.
const GAROTA = 'Fmaj7 Fmaj7 G7 G7 Gm7 Gb7b5 Fmaj7 Gb7b5  Fmaj7 Fmaj7 G7 G7 Gm7 Gb7b5 Fmaj7 Fmaj7  Gbmaj7 Gbmaj7 B7 B7 F#m7 F#m7 D7 D7  Gm7 Gm7 Eb7 Eb7 Am7 D7b9 Gm7 C7b9  Fmaj7 Fmaj7 G7 G7 Gm7 Gb7b5 Fmaj7 Gb7b5'.split(/\s+/);
// Forty bars, A A B A, one chord a bar. The Real Book reading that ~/Projects/score/web/bossa.js transcribes
// (test/garota.test.js checks the two agree). Chords only: no melody, no lyrics, no recording.
const FORM = { title: 'Garota de Ipanema', key: 'F', rows: [['A', 8], ['A', 8], ['B', 8], ['B', 8], ['A', 8]], bars: GAROTA };

const PRE = [
 { id: 'hydra', n: 'The Four-Chord Hydra: I–V–vi–IV', k: 'C', c: 'C G Am F' },
 { id: 'wraith', n: 'The Doo-wop Wraith: I–vi–IV–V', k: 'C', c: 'C Am F G' },
 { id: 'canon', n: 'The Canon Golem: Pachelbel', k: 'C', c: 'C G Am Em F C F G' },
 { id: 'blues', n: 'The Twelve-Bar Golem: blues', k: 'C', c: 'C C C C F F C C G F C G' },
 { id: 'naga', n: 'The Andalusian Naga: i–VII–VI–V', k: 'Am', c: 'Am G F E' },
 { id: 'moth', n: 'The Minor Mothkin: i–iv–V–i', k: 'Am', c: 'Am Dm E Am' },
 { id: 'giant', n: 'The Giant Steps Dragon: Coltrane changes', k: 'B', c: 'B D G Bb Eb Eb Am D G Bb Eb F# B B Fm Bb Eb Eb Am D G G C#m F# B B Fm Bb Eb Eb C#m F#' },
 { id: 'garota', n: 'Garota de Ipanema: 40-bar bossa form (encore)', k: 'F', c: GAROTA.join(' ') },
 { id: 'mimic', n: 'The Mimic: your own chords', k: '', c: '' }];

const TIERS = [{ n: 'Novice', disp: 'notes', win: 'wide', d: 0, listen: true }, { n: 'Adept', disp: 'chord', win: 'normal', d: 16, listen: true }, { n: 'Master', disp: 'roman', win: 'tight', d: 32, listen: false }];
const WIN_MS = { wide: 150, normal: 110, tight: 70 };

// Eight floors in teaching order. `node` is where the floor sits on the circle-of-fifths map.
const FLOORS = [
 { p: 0, node: 'C', bpm: 80, bpc: 4, loops: 4, skill: 'major and minor triads' },
 { p: 1, node: 'C', bpm: 84, bpc: 4, loops: 4, skill: 'the vi chord, doo-wop order' },
 { p: 3, node: 'C', bpm: 96, bpc: 4, loops: 2, skill: 'twelve-bar form' },
 { p: 2, node: 'C', bpm: 72, bpc: 4, loops: 3, skill: 'an eight-chord loop and iii' },
 { p: 5, node: 'Am', bpm: 84, bpc: 4, loops: 4, skill: 'minor key and its sharp 7th' },
 { p: 4, node: 'Am', bpm: 92, bpc: 4, loops: 4, skill: 'falling bass, major V in minor' },
 { p: 6, node: 'portal', bpm: 60, bpc: 2, loops: 2, skill: 'three keys a major third apart' },
 { p: 7, node: 'F', bpm: 88, bpc: 4, loops: 1, skill: '7th chords, ii–V and a bridge', encore: true }];

// Boss names and Dungeon Master lines, by stage id.
const STAGES = {
 hydra: { n: 'The Four-Chord Hydra', place: 'Hydra cavern', l: ['Torchlight flickers. From the dark comes a sound you have heard on every radio: I, V, vi, IV…', 'Four heads. Four chords. Cut one off and it grows back!', 'Only a party playing root, third AND fifth can drown me out.'] },
 wraith: { n: 'The Doo-wop Wraith', place: 'The empty ballroom', l: ['A cold wind. In an empty ballroom, a slow dance from the 1950s is still playing…', 'Ooo-wee-ooo… I, vi, IV, V is my spell.', 'Sing it back to me in tune and on time, or dance with me forever.'] },
 blues: { n: 'The Twelve-Bar Golem', place: 'The clockwork hall', l: ['A clock-faced giant sits by the door, humming the blues. Twelve hours. Twelve bars.', 'Twelve bars. Three chords. I have ticked here for a hundred years.', 'Know where my changes fall, bar 5 and bar 9, or be crushed.'] },
 canon: { n: 'The Canon Golem', place: 'The canon library', l: ['Shelves spiral up into the dark. The same bass line is written on every page, over and over…', 'Eight chords, forever. Pachelbel built me.', 'Keep the beat steady, or my pages scatter your groove to dust.'] },
 moth: { n: 'The Minor Mothkin', place: 'The moonlit grove', l: ['Moonlight falls through the branches. Wings whisper.', 'I fly by minor-key moonlight: i, iv, V, i.', 'My V chord burns brightest. Miss its sharp note and I put out your torch.'] },
 naga: { n: 'The Andalusian Naga', place: 'The Andalusian courtyard', l: ['A tiled courtyard, a fountain, a guitar somewhere. With every step, a chord drops lower.', 'i, VII, VI… and the sting of V! Down, down you go.', 'My last chord is major, even in a minor key. Do not miss its sharp.'] },
 giant: { n: 'The Giant Steps Dragon', place: 'The Giant Steps portal', l: ['The deepest chamber. The air shimmers. Three keys glow in the dark: B, G and E-flat.', 'I leap between three kingdoms faster than any mortal. B! G! E-flat!', 'Hear each V chord coming, or be lost between keys forever. My heads are my three keys.'] },
 garota: { n: 'The Ipanema Tide', place: 'The Ipanema night street', l: ['The sea is quiet. Streetlamps hum along the sidewalk, and a bossa nova rhythm drifts in with the tide…', 'Forty bars. A, A, B, A. I rise and fall, but the form always comes home.', 'Hear the ii–V coming and the wave resolves. Lose your place and the tide takes your chart.'] },
 mimic: { n: 'The Mimic', place: 'The treasure room', l: ['A treasure chest sits alone in the room. Your own chords are carved on its lid…', 'Surprise! I am the progression YOU wrote.', 'Let us see if your party can play what you composed.'] }};

// Bestiary page (criterion A): where and when, what to listen for, and one style-choice question per floor.
// The first answer is the correct one; the game shuffles. The teacher picks the listening example.
const BEST = [
 { where: 'Pop and rock radio, 1990s to today.', listen: 'The same four chords carry hundreds of different tunes.', q: 'Where would you hear I–V–vi–IV most?', a: ['Pop and rock radio', 'Medieval chant', 'Gamelan', 'Bebop'] },
 { where: 'Doo-wop vocal groups, United States, 1950s.', listen: 'Slow bass voice on the root, high voices floating on the vi chord.', q: 'Which style is built on I–vi–IV–V?', a: ['1950s doo-wop', 'Baroque fugue', 'Flamenco guitar', 'Techno'] },
 { where: 'The blues, grown in the US South in the early 1900s.', listen: 'Bars 1 to 4 stay on I. The change to IV in bar 5 is the signature.', q: 'Where did the twelve-bar form grow up?', a: ['The blues', 'Gregorian chant', 'Opera arias', 'Marching band marches'] },
 { where: 'Baroque Europe, around 1680; Pachelbel\'s Canon is the famous case.', listen: 'A ground bass that never leaves, with new tunes stacked on top.', q: 'Which period does the eight-chord loop come from?', a: ['The Baroque', 'The Romantic era', 'Bebop', 'Reggaeton'] },
 { where: 'Classical, tango and film music in minor keys.', listen: 'The V chord is major: the raised 7th pulls up to the tonic.', q: 'Which music leans on the raised 7th in a minor key?', a: ['Classical, tango and film drama', 'Doo-wop', 'Gamelan', 'Marching band marches'] },
 { where: 'Flamenco and Spanish guitar, Andalusia, Spain.', listen: 'A falling bass line: A, G, F, E, then the door slams shut.', q: 'Where is the Andalusian cadence at home?', a: ['Flamenco and Spanish guitar', 'Barbershop', 'Country ballads', 'Baroque fugue'] },
 { where: 'Jazz, 1959: John Coltrane\'s recording of Giant Steps.', listen: 'The key jumps by major thirds. Hear the V chord announce each jump.', q: 'Which style is Giant Steps?', a: ['Jazz', 'Doo-wop', 'Flamenco', 'Baroque'] },
 { where: 'Bossa nova, Brazil, late 1950s and 1960s.', listen: 'A gentle, steady beat; the bass moves chord to chord and ii–V keeps turning the corner.', q: 'Where is Garota de Ipanema from?', a: ['Brazilian bossa nova', 'Doo-wop', 'Delta blues', 'Baroque'] }];

const QUIZ = [
 [{ q: 'Which notes make a C major chord?', a: ['C – E – G', 'C – Eb – G', 'C – F – A', 'C – E – A'], x: 'A major triad is root, major third and fifth: C, E and G.' },
  { q: 'In C major, the vi chord is…', a: ['A minor', 'A major', 'F major', 'G minor'], x: 'The 6th note of C major is A. Built from the scale, A–C–E is a minor chord.' },
  { q: 'What makes a chord minor instead of major?', a: ['Its third is a half step lower', 'Its root is lower', 'Its fifth is higher', 'It has four notes'], x: 'Only the third changes: E in C major, Eb in C minor.' }],
 [{ q: 'In C major, which chord is IV?', a: ['F major', 'G major', 'D minor', 'E minor'], x: 'Count up four notes from C: C, D, E, F. IV is F major.' },
  { q: 'The notes of A minor are…', a: ['A – C – E', 'A – C# – E', 'A – D – E', 'A – C – F'], x: 'A minor uses C natural as its third. C# would make A major.' },
  { q: 'I–vi–IV–V is famous from doo-wop songs of which decade?', a: ['The 1950s', 'The 1920s', 'The 1980s', 'The 2010s'], x: 'Doo-wop groups of the 1950s used it so often it is called the "doo-wop progression."' }],
 [{ q: 'How many bars long is a standard blues chorus?', a: ['12', '8', '16', '4'], x: 'That is why it is called the twelve-bar blues.' },
  { q: 'In a 12-bar blues in C, which chord arrives in bar 5?', a: ['F (IV)', 'G (V)', 'C (I)', 'A minor (vi)'], x: 'Bars 1 to 4 stay on I, then bar 5 moves to IV.' },
  { q: 'In a 12-bar blues in C, which chord arrives in bar 9?', a: ['G (V)', 'F (IV)', 'C (I)', 'D minor (ii)'], x: 'Bar 9 is the V chord, the most tense moment before coming home.' }],
 [{ q: 'In C major, E minor is which Roman numeral?', a: ['iii', 'ii', 'vi', 'V'], x: 'E is the 3rd note of C major, and the chord is minor, so lowercase iii.' },
  { q: 'The notes of E minor are…', a: ['E – G – B', 'E – G# – B', 'E – A – B', 'E – G – C'], x: 'G natural is the minor third above E. G# would make E major.' },
  { q: 'A bass line that repeats over and over, like in Pachelbel\'s Canon, is called a…', a: ['ground bass', 'cadence', 'modulation', 'syncopation'], x: 'A ground bass is a repeating bass pattern that the music is built on.' }],
 [{ q: 'Why is the V chord in A minor E major, not E minor?', a: ['The 7th note is raised to G# so it pulls up to A', 'Composers just like happy chords', 'E minor does not exist', 'The bass plays it'], x: 'Raising G to G# makes a leading tone a half step below A, which pulls the music home.' },
  { q: 'The notes of E major are…', a: ['E – G# – B', 'E – G – B', 'E – A – B', 'E – G# – C'], x: 'E major has a major third, G#.' },
  { q: 'A minor scale with a raised 7th note is called…', a: ['harmonic minor', 'natural minor', 'major', 'pentatonic'], x: 'Harmonic minor raises the 7th to make a strong V chord.' }],
 [{ q: 'The Andalusian cadence is named after a region of which country?', a: ['Spain', 'Ecuador', 'Italy', 'Brazil'], x: 'Andalusia is in southern Spain, where this pattern is heard in flamenco.' },
  { q: 'In Am – G – F – E, what does the bass line do?', a: ['Steps down: A, G, F, E', 'Leaps up by fifths', 'Stays on A', 'Steps up: A, B, C, D'], x: 'Each chord root is one step lower than the last.' },
  { q: 'In A minor, G major is which Roman numeral?', a: ['VII', 'V', 'iv', 'III'], x: 'G is the 7th note of A natural minor, and the chord is major: VII.' }],
 [{ q: 'Who wrote "Giant Steps," recorded in 1959?', a: ['John Coltrane', 'Miles Davis', 'Charlie Parker', 'Duke Ellington'], x: 'Saxophonist John Coltrane wrote it and recorded it in 1959.' },
  { q: 'B, G and Eb are each how far apart?', a: ['A major third', 'A perfect fifth', 'A half step', 'An octave'], x: 'B down to G, G down to Eb, Eb down to B: each is a major third.' },
  { q: 'Before jumping to a new key, Giant Steps usually plays that key\'s…', a: ['V chord', 'IV chord', 'vi chord', 'iii chord'], x: 'D before G, Bb before Eb, F# before B: each new key is announced by its V chord.' }],
 [{ q: 'Garota de Ipanema runs 40 bars. Which form does it follow?', a: ['A A B A', 'A B A B', 'A B C D', 'A A A A'], x: 'Eight bars of A twice, a sixteen-bar B, then A once more: 8 + 8 + 16 + 8 = 40.' },
  { q: 'A ii–V is a minor 7th chord moving to…', a: ['a dominant 7th a fourth higher', 'the chord next to it on a piano', 'a faster tempo', 'the same chord again'], x: 'In F, Gm7 (ii) then C7 (V) leads home to Fmaj7. Bossa and jazz turn this corner constantly.' },
  { q: 'In the key of F, Gm7 is which Roman numeral?', a: ['ii', 'vi', 'V', 'iii'], x: 'G is the 2nd note of F major and the chord is minor, so lowercase ii.' }]];

// Structured reflection (criterion D). No free text: the team picks, and the game checks the picks against the run.
const REFLECT = {
 change: [['timing', 'Our timing'], ['notes', 'Our notes'], ['listen', 'How we listened'], ['part', 'Who played which part'], ['same', 'Nothing yet']],
 plan: [['slow', 'Practise slower'], ['listen', 'Listen to the boss first'], ['swap', 'Swap parts'], ['tier', 'Try a harder tier'], ['repeat', 'Play it again']] };
const REFL = ['What did you listen for to stay together with your party?', 'Which chord was hardest for you, and what made it hard?', 'What will you change in your next attempt?', 'How did your note change the sound of the chord?', 'When did your party sound best? What were you doing differently?'];

const norm = x => String(x).trim().split(/[\s,|]+/).join(' ');
// Which floor (0-based) a chord set and key belong to, or -1 for a custom chart.
const floorOf = (chords, key) => FLOORS.findIndex(f => norm(PRE[f.p].c) === norm(chords) && PRE[f.p].k === String(key).trim());

const T = globalThis.CC ||= {};
T.content = { PRE, TIERS, WIN_MS, FLOORS, STAGES, BEST, QUIZ, REFLECT, REFL, FORM, norm, floorOf, floorName: i => STAGES[PRE[FLOORS[i].p].id].n };
})();
