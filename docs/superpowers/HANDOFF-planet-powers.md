# Hand-off: the planet powers and the space physics

A lane of the universe map (`src/components/universe/cataclysm/`): each crew’s planet power on B in flight (Luke’s Force lift, Han and Chewie’s baradium payload, Rick’s planet vaporiser, Walt and Jesse’s planet magnet), and the physics a disturbed generated world follows from then on: its star’s pull on a faster clock, the Roche line, worlds meeting, shards, heat, moons. It plays end to end on the map: the press, the act, the burst, the crater, the crew’s word, the tile, a world falling into its star. Open work in the universe as a whole is in [its hand-off](HANDOFF-universe.md); this lane’s is here.

## The designs

- `specs/2026-12-08-planet-powers-design.md`: what was asked, the four powers, the physics and its numbers, the expanse’s hook, what it looks like, what is tested.
- `../decisions/2026-12-08-generated-worlds-leave-the-clock.md`: why a struck world leaves the shared clock for this visitor alone, and on a faster clock.

## Landed

What has landed here is recorded in the universe’s record, [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for “planet powers” rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **Online.** Another pilot sees the shared clock: a world you moved or broke is so for you alone. Sharing a disturbed world needs the online layer to carry `cosmos.js`’s records (`save()` is already a plain, small object).
- **A landing on a moved world.** A world knocked loose is drawn and solid where the physics has it, and the landing dives into it there; its surface page is the world’s own, as if it were still on its orbit. A world gone has no landing.
- **The far discs of a moved world** follow `disturb.place` (`discs.js`); a world’s orbit line on the nav map does not yet show a loose world’s path.

## Checks

- `npx vitest run src/components/universe/cataclysm src/components/expanse/scene`: the powers’ uses and clocks, the physics (orbits, knocks, the star, the tides, collisions, shards, heat, moons, saves), the aim, the tile and its aimed mark, the lines, a power played (`play.test.js`: the payload flown in and set off, the beam’s heat, a press with no world), and the expanse’s hook.
- `OUT=<dir> node scripts/cataclysm-check.mjs [--ship falcon|cruiser|xwing|rv] [--touch]` with the dev server up: each crew’s power used on a generated world in E:1,0, the use spent, the refusal when none are left, and a world sent into its star; its pictures looked at. `--touch` is a tablet (1180 × 820, touch): the tile shown in the thumbs once a world is aimed at, clear of the other buttons, and tapped for every press.

## The owner’s rules

- 2026-12-08: “Make it so our really powerful weapons and stuff for every character in the universe can also affect the generated planets lke a planet vaporizor or planet magent or something and there is a proper fully animated amazing effect for when things crash into the planets or when planets hit planets/suns and it affects the orbits and other things making everythign feel connected. Same with craters and stuff etc.”
- 2026-12-08: “these are limited use and make it so they need a long time to recharge also the planet damage can naturally occur if they are losing orbit or get flung out or something etc. basicallt space physocs”
