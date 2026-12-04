# Generated skies: how other space games and tools make one, and what the map’s sky takes

Date: 2026-12-03. Written for `docs/superpowers/specs/2026-12-03-the-sky-is-where-you-are-design.md`, after the owner asked for the sky to be generated for each place and pointed at open repositories and games’ code. No line of anyone’s code is in this repository: the design takes techniques, and each licence is noted.

## What was read

| Source | What it does | What the design takes |
| --- | --- | --- |
| [`wwwtyro/space-3d`](https://github.com/wwwtyro/space-3d) (Unlicense; its noise is Gustavson’s, MIT) | A seed makes a whole sky. Each nebula has numbers of its own from the seed’s stream: a scale (0.25 to 0.75), a colour, a strength, a falloff (3 to 6) and an offset into the noise. Its gas is one noise pushed through itself six times (each pass’s answer moves the next pass’s question), then `density ^ falloff` as its alpha. Layers are laid over one another, and the sky is drawn once into six faces. | **A region’s gas is numbers from its seed**, not a picture: how many bodies, how big, how warped, how hard-edged, which colours. And the falloff power: the same noise reads as haze at 3 and as filaments at 6. |
| [Pioneer Space Sim](https://github.com/pioneerspacesim/pioneer), `src/Background.cpp` and `src/galaxy/Galaxy.cpp` (GPL 3: ideas only) | The stars behind you are the real systems of the sectors round you, out to about nineteen sectors: each one’s brightness is its luminosity over the square of its distance. The rest are random and squashed toward the disc. How thick the galaxy is at a place comes from a density map with a fall away from its plane. | **The sky is filled from what is really near**, the same rule the map’s far stars already keep (`farStars.js`). The gas now keeps it too, and thins away from the plane as Pioneer’s disc does. |
| [Gaia Sky’s generated galaxies](https://gaiasky.space/news/2025/galaxy-generation/) (2025) | A galaxy in channels: stars, glowing hydrogen, gas, dust and the bulge, each with its own spread. | **Channels.** The band and its heart, the regions’ gas and the dust are worked out apart and put together at the end, so each has its own cost and its own rate of change. |
| [Nebula Forge](https://nebulakit.itch.io/nebula-forge) (a product page, no source) | A gas volume marched from a camera inside it: ridged noise for filaments and sheets, dust that blocks what is behind it by how much of it the light crosses (Beer–Lambert), a quick preview and a slow fine render. | **Gas is marched, and dust takes light by its depth**, as `universe/nebula/shaders.js` already does for the map’s nebulae. And the split of a cheap picture now from a fine one made over time. |

## What was looked for and not found

- **Elite Dangerous.** It is widely said to draw each system’s sky from its galaxy while a jump plays. The pieces found ([Frontier’s note on the Stellar Forge](https://cms.zaonce.net/en-GB/node/1232), [80 Level’s](https://80.lv/articles/generating-the-universe-in-elite-dangerous/)) say the sky shifts with where you are and say nothing of how. The design below does that all the same; it is not a copy of a method anyone published.
- **Galvan, Ortega and Rishe’s** paper on a marched sky drawn into a cube in real time: its address answered 404.
- No open three.js or WebGL project was found that draws a sky from a generated universe round a moving ship. The parts exist apart; the joining is this design’s.

## What the map’s sky takes, in one place

1. A region’s gas is generated from the region’s own numbers, in the world, and is the same on every machine.
2. The sky at a place is that gas marched from the place: near gas big and bright, far gas small and faint, dust in front taking the blue first.
3. It is made over many frames into a small cube and made again as the ship moves, whole behind a jump’s flash.
4. What must be sharp is resolved every frame at the screen’s pixels; what is soft by nature is what is stored.
