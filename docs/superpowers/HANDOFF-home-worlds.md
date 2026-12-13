# Hand-off: the home worlds’ air and faces

The hand-made fandom planets of the home systems, the stars of the universe map’s first screen, as the high-definition audit asked them to look: a film’s planet when one fills a third of the frame on high, a thin bright limb, a terminator with colour in it, seas that glint and land that does not. A lane of `HANDOFF-universe.md`’s area, kept apart so that page stays one read. The air scatters (2026-12-13); the faces and the station signs are next.

## The designs

- `research/2026-12-13-high-definition-audit.md`: the audit, and this lane’s row in its first wave.
- `architecture/universe.md`, the planets’ entry: how they are built, lit and given their near maps, and the air.
- `proofs/Proofs/AirScatter.lean`: the air’s curves (the sun’s airmass, the phases, the sun let through, the dusk), proved.

## Landed

What has landed here is recorded in [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **The faces.** A roughness for the worlds that have none (Music; Cybertron’s plating is one value), derived ahead from the maps each has, small and committed, with its bytes; the relief brought back toward 1 (it is 1.1 to 1.35 in `planets.js` and `planetSkins.js`) with a detail normal near; the cloud layers shaded toward the terminator; the swap from the standard to the near maps at twelve radii cross-faded (`nearMaps.js`, `planetMaps.js`’s `mapSwapper`).
- **`bigSign`** (`planets.js`): the stations’ signs in the house’s face (Archivo), drawn at the size they are seen and mipmapped, a thin lit edge in place of the glow stroke.
- Owed: frame times on a real chip (`scripts/perf-probe.mjs universeStress`). Everything here was seen in software GL only.
- Ozone was left out of the air: a thin band of colour at a limb this scale draws a pixel or two across, not worth a third extinction in every step.

## Checks

- `scripts/preview/planets.html?id=<world>&level=high&spin=0` (through `npx vite`): one world lit as the map lights it; `yaw`, `pitch` and `dist` (radii) aim the camera. The views this lane was judged from at 1440 × 900: parked `yaw=0.6&pitch=0.15&dist=2.6`, against the sun `yaw=2.05&pitch=-0.42&dist=3`, a crescent `yaw=1.3&pitch=0.05&dist=3.2`.
- `node scripts/twin-parity.mjs atmosphere`: the air on both renderers, the scattering cases among them (the parity line is 32 dB and under 2 % off).
- `cd proofs && lake build`: the air’s curves.

## The owner’s rules

- “Look really good and high-definition on the web”, not a web game of the 2010s (the audit’s ask, 2026-12-13).
- The 4,096 px maps stay ultra’s alone: 2K at most on desktop with a `-sm` copy (`health/RULES.md`, textures).
