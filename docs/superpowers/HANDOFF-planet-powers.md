# Hand-off: the planet powers and the space physics

A lane of the universe map (`src/components/universe/cataclysm/`): each crew’s planet power in flight (Luke’s Force lift, Han and Chewie’s baradium payload, Rick’s planet vaporiser, Walt and Jesse’s planet magnet), used from the attack sight B opens, and the physics a disturbed generated world follows from then on: its star’s pull on a faster clock, the Roche line, worlds meeting, shards, heat, moons; and a sun the vaporiser blows, its worlds thrown by the blast (a nova, or for a blue giant a supernova). It plays end to end on the map: the sight, the press, the act, the burst, the crater, the crew’s word, the tile, a world falling into its star, a sun gone nova and its remnant. Open work in the universe as a whole is in [its hand-off](HANDOFF-universe.md); this lane’s is here.

## The designs

- `specs/2026-12-08-planet-powers-design.md`: what was asked, the four powers, the physics and its numbers, the expanse’s hook, what it looks like, what is tested.
- `../decisions/2026-12-08-generated-worlds-leave-the-clock.md`: why a struck world leaves the shared clock for this visitor alone, and on a faster clock.
- `specs/2026-12-09-attack-sight-and-dying-stars-design.md`: the attack sight, the vaporiser on suns, the nova and the supernova and their numbers, the Meshy textures, and how each power and its rock look (“Rounder, and each power its own look”).
- `../decisions/2026-12-09-b-opens-the-attack-sight.md`: why the first press opens the sight and the second fires.

## Landed

What has landed here is recorded in the universe’s record, [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for “planet powers” rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **Online.** Another pilot sees the shared clock: a world you moved or broke is so for you alone. Sharing a disturbed world needs the online layer to carry `cosmos.js`’s records (`save()` is already a plain, small object).
- **A landing on a moved world.** A world knocked loose is drawn and solid where the physics has it, and the landing dives into it there; its surface page is the world’s own, as if it were still on its orbit. A world gone has no landing.
- **The far discs of a moved world** follow `disturb.place` (`discs.js`); a world’s orbit line on the nav map does not yet show a loose world’s path.
- **A gone star in the far sky.** A star blown is hidden near (`near.js`) and as a disc (`discs.js`), but its speck in the sky layer past the discs (`universe/sky/`) still shines; the chart still shows it. Both want `cosmos.suns()`’s gone ids.
- **A binary’s companions** are untouched by its primary’s nova and stay drawn and lit; the blast could take them as it does a world.
- **A blast mid-run is not kept.** A reload during a blast keeps the star gone (`suns.save()`) and its worlds where they were last saved; the blast’s front, and the worlds it had yet to reach, are not.

## Checks

- `npx vitest run src/components/universe/cataclysm src/components/expanse/scene`: the powers’ uses and clocks, the physics (orbits, knocks, the star, the tides, collisions, shards, heat, moons, saves), a star heated and blown and its blast (`suns.test.js`, `stars.test.js`), its drawing (`novae.test.js`), the beam and the sparks (`beam.test.js`, `sparks.test.js`), the aim, the sight (`sight.test.js`), the tile and its aimed mark, the lines, a power played (`play.test.js`: the sight opened and shut, the payload flown in and set off, the beam’s heat, a sun blown by Rick’s beam, a press with no world), and the expanse’s hook (a heated star swelled, a gone one hidden).
- `cd proofs && lake build`: `Proofs/Nova.lean`, the blast’s rules (`stars.js`).
- `OUT=<dir> node scripts/cataclysm-check.mjs [--ship falcon|cruiser|xwing|rv] [--quality mid|low] [--touch]` with the dev server up: each crew opens the sight on a generated world in E:1,0 (its mark and card on the screen) and fires from it (the falcon’s rock thrown Meshy’s shapes from mid up, the stone on the low tier), the use spent, the sight refusing when none are left and shut by Cancel, a world sent into its star, and Rick’s beam on a sun till it goes nova and its worlds are thrown; its pictures looked at. `--touch` is a tablet (1180 × 820, touch): the tile shown in the thumbs once a world is aimed at, clear of the other buttons, tapped to open the sight, the card clear of the thumbs and its Fire tapped. Edit no source file while it runs: the dev server reloads the page and every wait fails.

## The owner’s rules

- 2026-12-08: “Make it so our really powerful weapons and stuff for every character in the universe can also affect the generated planets lke a planet vaporizor or planet magent or something and there is a proper fully animated amazing effect for when things crash into the planets or when planets hit planets/suns and it affects the orbits and other things making everythign feel connected. Same with craters and stuff etc.”
- 2026-12-08: “these are limited use and make it so they need a long time to recharge also the planet damage can naturally occur if they are losing orbit or get flung out or something etc. basicallt space physocs”
- 2026-12-09: “Make it so if we press b or something thats in the powers section the gui comes for the attack gui. Make pr and merge also make the planet destroyer affect suns as well and if it blows up a sun it affects the planets and if its a supermassive sun it blows up in a massive supernova. Use meshy for textures we don't have”
- 2026-12-09: “Make the planet destruction adn the animation of the laser and shit better”
- 2026-12-09: “mskr it look bettter it looks too polygony. Make all the weapons and abilities look good”: nothing a power draws shows its facets (a sphere or a tube has the sides to stay round filling the view), and each power has a look of its own beyond a glow.
- 2026-12-09, through the coordinating session: “they have meshy for models and making detailed models and stuff instead of polygon stuff”; then “Yes do whatever is needed with meshy”: what a visitor sees up close is a Meshy model, not a shape built in code. Here that is the rock a broken world throws (Meshy’s chunk, shard and slab from mid up; the house stone only on the low tier and till they’re in); what the powers draw beyond it is light.
