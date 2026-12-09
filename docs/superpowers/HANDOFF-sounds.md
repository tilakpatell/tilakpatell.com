# Hand-off: the sounds of the universe and its ships

A lane across the universe map, the galaxy and the cockpits: what the ships, the fight, the crew and the places sound like. The players are `src/components/universe/sounds.js` (engines, shots, voices, arrivals), `fightSounds.js` (the fight in space), `recordings.js` (pure: which recording for what), `uniqueSounds.js` (the skill tree’s guns), `cataclysm/sounds.js` (the planet powers) and `src/components/cockpit/sounds.js`; the recordings are `public/audio/engines/` and `public/audio/clips/`, each credited in its README; the made sounds of the rest of the site are `src/lib/sfx.js`. Today the X-wing’s and the Falcon’s engines and boosts, the jump to hyperspace, a TIE going past, Chewie, the X-wing’s and the Falcon’s cannons, the hunters’ TIE and X-wing cannons, a ship blown up, a bolt on your shields, your ship going up and Artoo are the films’ own. Rick’s cruiser’s engine, the RV’s, the portal opening and the rest are stand-ins or made in Web Audio.

## The designs

- `../decisions/2026-12-09-the-fight-sounds-as-the-films.md`: why the fight and Artoo are the Star Wars SFX Archive’s recordings, each over the sound made before it, in space only, and how each cut was told without listening.
- `../../public/audio/clips/README.md`: where every clip came from, and where in the archive’s files each of the fight’s was cut.
- `../../public/audio/engines/README.md`: the engines, and how a loop is laid out (three periods, the middle one played).

## Landed

What has landed here is recorded in the universe’s record, [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for “sounds” rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **Listen.** No session can: every cut of the fight’s and Artoo’s was chosen by its spectrogram, and only the TIE’s cannon was matched against a labelled clip. On a real machine with sound on, fly the X-wing and the Falcon into a fight on `/universe`, and in the galaxy as the Empire, and listen to each shot, hit and blast and to Artoo’s lines (`node scripts/sounds-check.mjs` plays them all in a row). A wrong cut is a new cut from the same archive file (the clips’ README gives the second), its row in `src/lib/clips.js` unchanged.
- **Rick’s cruiser, the RV and the portal, the shows’ own.** The cruiser’s engine is Kenney’s `spaceEngine_000`, the RV’s a car’s idle off Myinstants (the show’s is a Fleetwood Bounder’s big V8), and `portalSound` is made, though `portal-gun.mp3` is the show’s (listen first: it may be the gun’s shot alone). Myinstants, 101 Soundboards and the Internet Archive had nothing of the shows’ for them on 2026-12-09, and YouTube refuses a cloud session; a session on the owner’s computer, or a clip the owner supplies, is the way.
- **Longer engine loops.** The X-wing’s loop is 0.85 s and the Falcon’s 3.45 s; the archive’s `Rebel/X-Wing` has a steady run from 75 to 92 s and `Rebel/Millenium Falcon` one from 83 to 144 s. A swap is the owner’s call, by ear: the owner chose the present ones.
- **Each hunter its own gun.** A TIE Interceptor’s scream (the archive’s `Imperial/TIE Interceptor`) for `flybySound('interceptor')`; the vulture droids’ and the ARC-170s’ cannons (the archive’s `Separatist` and `Republic` folders) for `recordings.js`’s `hunterFire`; the capital ship’s turbolasers (`Imperial/Star Destroyer`).
- **The site’s own made sounds.** `src/lib/sfx.js`, nearly 2,000 lines, wants splitting by what it plays (the universe’s hand-off, “One feel”); flying a planet and a star’s heat have no sound of their own yet (the same hand-off).

## Checks

- `npx vitest run src/components/universe/recordings.test.js src/lib/clips.test.js`: Artoo’s phrases sit in the sprite with silence between, a line picks the mood it names first, the same line the same phrase; each ship’s and each faction’s cannon is a clip the site has; every clip’s file is there.
- `node scripts/sounds-check.mjs` against the dev server: every recording decodes whole and loud enough, every sound is heard through the master output, the made zap is no louder, no page error; its numbers are each sound’s loudest RMS, beside the sounds they stand over.

## The owner’s rules

- “make the sounds better for the universe and the ships and accurate to the shows/movies by taking it from youtube clips and stuff etc.” (2026-12-09).
- A new sound is added, never swapped (the universe’s hand-off, “The owner’s rules”): a recording goes over the sound made before it, which plays if the recording won’t.
