# What the original Claude chat asked for

Source: claude.ai conversation **“Music theory RPG rhythm game”**, 16 messages, 2026-12-12. Read via the logged-in headed browser, not reconstructed from the repo.

## The arc

1. **Initial ask:** a video game for teaching music theory that mixes RPG roles (composer, theorist, performer, improviser, musicologist, teacher, researcher) with a Guitar Hero-like rhythm game; online or downloaded; multiple co-op players; boss quests such as Giant Steps; a 40-minute spike; a 3JS music-history walkthrough.
2. **“Yeah go ahead and build it”:** Claude built the single-page Chord Crew spike.
3. **“Give me sprites. SVGs are good evidently. Make it feel more story/video game”:** SVG band, bosses, dialogue.
4. **“More 8 bit dnd, less 2010s middle school webapp”:** PICO-8 palette, pixel party, Dungeon Master, chiptune.
5. **“Okay so 16 bit? Looks cool! What about different levels?”:** Claude explained it was still 8-bit, then built seven floors and three tiers, Giant Steps as final.
6. **“What else do you recommend from a video game design standpoint? … a map and movement between with quests and keys (chords and keys). Considerations for actual raid parties. Root gets a bass and pattern powers. Third gets like crescendo level ups or something like string swells.”:** Claude proposed the circle of fifths as the world map, dominant-chord doors, musical quests, Root/Third/Fifth powers, Harmony bonus, raid design, and no individual leaderboards.
7. **“Yes then write up the spec … Consider the MYP ib … Some multiple-choice quizzes”:** Claude added Root/Third/Fifth powers, riddle doors, 21 questions, reflection prompt, and the development spec with MYP alignment.
8. **“Package it up please”:** zip with game, net client, server, simulator, content JSON, docs.

## What was actually built

- Single-file `public/index.html`: roles, chiptune, pixel art, seven bosses, seven floors, three tiers, riddle doors, three class powers, reflection, local progress.
- `public/net.js`: clock sync/shared start/hit reports; **never wired into the game**.
- `server/server.js`: reference sync server; combines hits into party chords, Harmony, shared boss, CSV log.
- `server/sim.js`: fake projector + two parties; simulated run succeeds.
- Content/docs: floors, 21 quiz questions, development spec, design guide, README.

## What was requested but not built

- A real **circle-of-fifths map** with towns, relative-minor dungeons, dominant-chord doors, and a Giant Steps portal. The current “Dungeon map” is a horizontal strip of seven floor cards.
- **Movement/quests/keys** beyond the floor strip. The spec describes the world map as the “next content layer”.
- **Cross-laptop party/raid** and **projector view**: `net.js` exists but is not connected; the game judges each laptop separately.
- **Podium leaderboard** and **automatic grading**: never mentioned in the Claude chat; these are new.
- **Garota de Ipanema** and **tactus/web-Link work**: not part of the Claude chat; these come from the broader project stack.
- **16-bit art**: Claude said 16-bit would need more art and recommended testing 8-bit in the room first. The 16-bit version was never built. The user has now rejected the NES/8-bit look in favour of SNES/Genesis/PS1.

## Important corrections for the rebuild

- The current game is **8-bit/NES**, not 16-bit. The user’s “16-bit didn’t work” refers to that look; the target is now SNES/Genesis/PS1.
- The game does **not** talk to `server/server.js`.
- The projector `#projector` view described in the spec does not exist.
- The MYP section warns that boss health and victory must never become a grade. Any auto-grade must be a proposal with evidence, not a gradebook write.
