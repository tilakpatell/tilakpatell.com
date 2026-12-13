# The universe map’s sky takes the Star Wars galaxy’s dark, its scatter of stars and its twinkle

## Context

[Since 2026-12-06](2026-12-06-the-universe-sky-wears-the-galaxys-look.md) the map’s band is drawn at the galaxy’s strength, but three things kept the galaxy’s look off it. The thin scatter of faint stars `galaxy/sky.js`’s `LOOK_FRAG` lays over the dark had been taken out (“a star out there is a system”). The map’s lens has a toe (`post.js`’s `MAP_LENS`, `[0.002, 0.012]`) that took everything under about 3 % grey to black: the sky shader’s blue-black between the stars (a luminance of about 0.005) and the faintest stars over it with it; the galaxy’s lens has none. And the far places (`farStars.js`) were drawn with no twinkle and thin spikes on only the very brightest, where the galaxy draws another system as a beacon, a hot point in a glare with a cross of spikes (`lib/three/beaconLook.js`), and its stars waver (`lib/three/starLook.js`).

The owner, 2026-12-09: “I like how stars and worlds look with the twinkle in star wars galaxy and the background is more spacey and stuff. Can we make it in the main universe like that.”

Measured in software GL at 1280 × 720 (`scripts/universe-check.mjs --quality high`), the empty sky’s median colour: the galaxy over Tatooine 9, 12, 21; the map at `overview` 4, 5, 12, and at `between` 4, 5, 12.

## Decision

- The thin scatter comes back, `LOOK_FRAG`’s at its own strength (`sky/index.js`’s `LOOK.scatter`, 0.16, the `SCATTER` define in `sky/shaders.js`), held to where there is a band (`uBand`): out between the galaxies there is none. These stars are the galaxy’s own, too faint to be places; a star the nose can be put on is still a system (`sky/starField.js`).
- The lens’s toe takes only what is darker than that dark: `MAP_LENS.toe` `[0.0005, 0.004]`. The sky’s blue-black and the scatter come through as drawn; a black darker still, the bloom’s veil over it, goes to black as before.
- A far place is the galaxy’s beacon (`beaconLight`, its focus never turned up: `sky/twinkle.js` draws over the one aimed at), and every far place and speck twinkles by the sky’s shimmer (`lib/space/starSky.js`’s `SHIMMER`, a seed each by its place in the draw, `twinkleSeed`), held still under reduced motion (`update`’s `live`). A disc keeps still.

## Consequences

The empty sky’s median after: 10, 14, 24 at `overview`, 10, 12, 23 at `between`, the galaxy’s blue-black. The far places read as the galaxy’s other systems do, a cross of spikes in a glare (`far-rim`). No draw, no triangle and no texture added: a few lines in the sky’s and the far stars’ shaders and one uniform. The Rick and Morty sector is on the same map, so its sky is the same. What the galaxy keeps that the map still does not: its painted nebulae and far galaxies (the map’s are places) and Battlefront II’s panoramas.

## Revisit when

The owner finds the map too bright to read a world against, or the twinkle busy in flight.
