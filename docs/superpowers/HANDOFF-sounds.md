# Hand-off: the sounds of the universe and its ships

A lane across the universe map, the galaxy and the cockpits: what the ships, the fight, the crew and the places sound like. The players are `src/components/universe/sounds.js` (engines, shots, voices, arrivals), `fightSounds.js` (the fight in space), `recordings.js` (pure: which recording for what), `uniqueSounds.js` (the skill tree’s guns), `cataclysm/sounds.js` (the planet powers) and `src/components/cockpit/sounds.js`; the recordings are `public/audio/engines/` and `public/audio/clips/`, each credited in its README; the made sounds of the rest of the site are `src/lib/sfx.js`. Today the X-wing’s and the Falcon’s engines (long runs, each with its old loop to fall back on) and boosts, the jump to hyperspace, a TIE and a TIE Interceptor going past, Chewie, the X-wing’s and the Falcon’s cannons, the hunters’ guns (a TIE’s, an X-wing’s, a Y-wing’s, a vulture droid’s, an ARC-170’s) and a Star Destroyer’s turbolasers, a ship blown up, a bolt on your shields, your ship going up and Artoo are the films’ own; a portal opening and the RV’s engine catching (as you climb in, and after a crash) are the shows’. Rick’s cruiser’s engine, the RV’s running engine and the rest are stand-ins or made in Web Audio.

## The designs

- `../decisions/2026-12-09-the-fight-sounds-as-the-films.md`: why the fight and Artoo are the Star Wars SFX Archive’s recordings, each over the sound made before it, in space only, and how each cut was told without listening.
- `../decisions/2026-12-09-each-hunter-its-gun-and-the-long-engines.md`: each hunter’s own gun, told from the archive’s shared effects; why every TIE keeps the one cannon; the engines’ long runs, each with its old loop as `was`; the shows’ portal and the RV’s start, and why the cruiser’s and the RV’s engines stay.
- `../../public/audio/clips/README.md`: where every clip came from, and where in the archive’s files each of the fight’s was cut.
- `../../public/audio/engines/README.md`: the engines, and how a loop is laid out (three periods, the middle one played).

## Landed

What has landed here is recorded in the universe’s record, [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for “sounds” rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **Listen.** No session can: every cut of the fight’s and Artoo’s was chosen by its spectrogram, and only the TIE’s cannon was matched against a labelled clip. On a real machine with sound on, fly the X-wing and the Falcon into a fight on `/universe`, and in the galaxy as the Empire, and listen to each shot, hit and blast and to Artoo’s lines, to a portal opening and to the RV starting as you climb in (`node scripts/sounds-check.mjs` plays them all in a row). A wrong cut is a new cut from the same archive file (the clips’ README gives the second), its row in `src/lib/clips.js` unchanged.
- **Rick’s cruiser’s engine and the RV’s, the shows’ own.** The cruiser’s engine is Kenney’s `spaceEngine_000`, the RV’s a car’s idle off Myinstants (the show’s is a Fleetwood Bounder’s big V8). Myinstants, 101 Soundboards’ boards of the show and the Internet Archive have nothing of the cruiser’s (2026-12-10), and the official Breaking Bad clips mirrored there (“The RV” compilation, “Más”, the pilot’s) have the RV starting but never running steadily without score or a voice over it; YouTube refuses a cloud session. A session on the owner’s computer, or a clip the owner supplies, is the way; each goes in as a new loop with the old as its `was`.
- **The guns no file tells apart.** Slave I’s file holds its seismic charges (28.7 s and 33.8 s) but no cannon that can be told from the rest, and the archive has no A-wing gun and no Jedi starfighter’s that stands out, so Fett keeps the made zap, an A-wing fires the X-wing’s and a Jedi starfighter the ARC-170’s. A labelled clip that lands in the file (slid along it, its spectrum correlated at each step, as the turbolasers’ were) settles each.
- **Each hunter’s own scream.** Only the TIEs’ go past with their own; the archive has the vulture droid’s, the ARC-170’s, the Y-wing’s and the A-wing’s fly-bys (the first sounds in each file) for `flybySound`.
- **The site’s own made sounds.** `src/lib/sfx.js`, nearly 2,000 lines, wants splitting by what it plays (the universe’s hand-off, “One feel”); flying a planet and a star’s heat have no sound of their own yet (the same hand-off).

## Checks

- `npx vitest run src/components/universe/recordings.test.js src/lib/clips.test.js`: Artoo’s phrases sit in the sprite with silence between, a line picks the mood it names first, the same line the same phrase; each ship’s and each faction’s cannon is a clip the site has, every Star Wars side in the galaxy fires one, a ship’s own gun only for a side that fires the films’; a Star Wars capital ship fires turbolasers; the Interceptor screams its own; every clip’s file is there (the portal’s and the RV’s start among them).
- `node scripts/sounds-check.mjs` against the dev server: every recording decodes whole and loud enough, each engine run is its three periods whole and wraps without a click (its jump under eight times its median step), every sound is heard through the master output, the made zap is no louder, no page error; its numbers are each sound’s loudest RMS (a fly-by’s over its whole pass), beside the sounds they stand over.

## The owner’s rules

- “make the sounds better for the universe and the ships and accurate to the shows/movies by taking it from youtube clips and stuff etc.” (2026-12-09).
- A new sound is added, never swapped (the universe’s hand-off, “The owner’s rules”): a recording goes over the sound made before it, which plays if the recording won’t.
