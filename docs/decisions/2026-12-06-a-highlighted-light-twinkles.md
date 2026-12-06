# A highlighted light in the universe twinkles, the galaxy’s way

## Context

In the Star Wars galaxy, a system’s star with the nose on it (or a jump coming round to it) throbs, its cross of spikes flares, its core goes white past the bloom, and its name closes a ring round it whose glow beats (`galaxy/sky.js`’s beacons, `galaxy.css`’s `.galaxy-star[data-lock]`). The universe map held the same moment steady on purpose (`farStars.js`: “stars don’t pulse”): Glacia aimed at from home was a faint teal dot, and a system of the endless space round the ship showed nothing at all. The owner, 2026-12-06: “I like the twinkle sky in the star wars galaxy and how it looks make it similar in the universe but the universe remember is inifinite and has the sky changing and stuff etc.”, then “by twinkle i mean when you highlight a planet”. [The design](../superpowers/specs/2026-12-06-the-highlight-twinkles-design.md) has the long version.

The universe has no end and its sky is made again as the ship flies (a strip of a cube face a frame on a cruise, the whole band behind a jump, sectors loaded and let go), so a twinkle written into a star buffer would be lost or moved every time the buffer is.

## Decision

One point, `universe/sky/twinkle.js`, follows the highlighted light by its id: the light is found once as the highlight changes (a hand-made world, a system round the ship or a star of the sky from the aim’s own lists, else the places’ mark), its place copied, and each frame the point is put along the way to it from the camera. It draws the galaxy’s own beacon light (`lib/three/beaconLook.js`, which `galaxy/sky.js` now composes too, its picture unchanged) and the ring as a shader in the same point. It twinkles what the galaxy does: the light the nose is on, or the one a jump is coming round to. The landmarks, home and the stations never twinkle, and a galaxy keeps its own beat.

## Consequences

One draw and one point more while something is highlighted, none otherwise (Glacia aimed at: 31 draws and 56,281 points against 30 and 56,280 with the twinkle hidden; the Maw aimed at, no twinkle: 41 against 41). The hand-made worlds, the generated systems and the sky’s stars look the same when picked, whatever the sky is doing round them. The ring’s glow is fainter than the CSS one’s sums, because the map’s bloom spreads it and a glow as strong hazed the names in a shot; the deep-space wonders’ names stand a little higher over their worlds (`deepspace.js`’s `LABEL_GAP`) to keep clear of it. With reduced motion, and at the quality floor where the map stills, the throb and the ring’s beat are held at their middle; the galaxy’s beacon still throbs whatever the setting. There is no node twin, as the map’s sky and its stars have none. Seen in software GL only.

## Revisit when

The map’s sky gets a node renderer, the owner wants the landmarks or the galaxies to twinkle too, or a real chip shows the ring too faint or too strong under the bloom.
