# Hand-off: the home worlds’ air and faces

The hand-made fandom planets of the home systems, the stars of the universe map’s first screen, as the high-definition audit asked them to look: a film’s planet when one fills a third of the frame on high, a thin bright limb, a terminator with colour in it, seas that glint and land that does not. A lane of `HANDOFF-universe.md`’s area, kept apart so that page stays one read. The air scatters, and the faces and the stations’ signs answer the light (2026-12-13).

## The designs

- `research/2026-12-13-high-definition-audit.md`: the audit, and this lane’s row in its first wave.
- `architecture/universe.md`, the planets’ entry: how they are built, lit and given their near maps, and the air.
- `proofs/Proofs/AirScatter.lean`: the air’s curves (the sun’s airmass, the phases, the sun let through, the dusk), proved.

## Landed

What has landed here is recorded in [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- Owed: frame times on a real chip (`scripts/perf-probe.mjs universeStress`). Everything here was seen in software GL only.
- The near set’s normal, roughness and cloud maps still swap at once (only the colour map is cross-faded: the one whose change the eye catches); the Office and Caribbean seas’ glint wants checking on a real screen against the sun.
- Ozone was left out of the air: a thin band of colour at a limb this scale draws a pixel or two across, not worth a third extinction in every step.

## Checks

- `scripts/preview/planets.html?id=<world>&level=high&spin=0` (through `npx vite`): one world lit as the map lights it; `yaw`, `pitch` and `dist` (radii) aim the camera. The views this lane was judged from at 1440 × 900: parked `yaw=0.6&pitch=0.15&dist=2.6`, against the sun `yaw=2.05&pitch=-0.42&dist=3`, a crescent `yaw=1.3&pitch=0.05&dist=3.2`.
- `node scripts/twin-parity.mjs atmosphere`: the air on both renderers, the scattering cases among them (the parity line is 32 dB and under 2 % off).
- `cd proofs && lake build`: the air’s curves.

## The owner’s rules

- “Look really good and high-definition on the web”, not a web game of the 2010s (the audit’s ask, 2026-12-13).
- The [site’s native texture rule](../decisions/2026-12-14-native-texture-detail.md) applies to the home worlds too. Keep the best source maps for capable desktops and offer smaller versions for lower settings.
