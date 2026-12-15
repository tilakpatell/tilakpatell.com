# Dot Matrix grows into a world of original genre zones on Astra’s ground, photoreal outside its retro district

## Context

`/dot-matrix` is a Game Boy island drawn grey and dithered to four greens, and the owner’s rules left how it is drawn undecided (`docs/health/RULES.md`, “Photoreal”). On 2026-12-15 the owner asked for it to become a gaming world and answered the first plan’s questions: Astra’s photoreal ground and sky everywhere, a retro district that keeps the dither, fewer and deeper zones (a frontier western, a Norse realm, a samurai field, a sci-fi battlefield in homage to Battlefront 2017, the retro square), each inspired by its genre without copying a game. Astra’s hosted per-pixel renderer takes 99–120 s to come up in software GL, so it cannot be the ground. [The design](../superpowers/specs/2026-12-15-dot-matrix-gaming-world-design.md) holds the long version.

## Decision

`/dot-matrix` stays its own page and engine. Its ground is Astra’s `terrainHeight`, read on the CPU through `src/lib/space/world.js` at one pinned address over a patch about 3 km square, sampled once into a grid, carved by the zones’ masks and drawn with the site’s photo scans in physically based materials under the shared picture. Each zone is a folder under `src/components/dotmatrix/zones/` registered through one tested registry. The four-green dither is drawn inside the retro district only. Every zone is the site’s own: inspired by a genre’s archetypes, mood, mechanics and setting, with no character’s likeness or name, logo, music, ripped asset or real map. Everything new stays behind `?gaming=1` until the zones are whole.

## Consequences

- Dot Matrix is decided: photoreal, with the retro district as its named art style.
- One ground serves every zone, so a zone adds masks and things on it, never a ground of its own.
- The grid costs a load once a visit (measured in the ground’s pull request); the walker and the drawing read the grid, not Astra.
- The zones can be built in parallel by another session once the registry is on `main`.
- Until `?gaming=1` comes off, the island as it is stays the default.

## Revisit when

Astra’s renderer comes up in a few seconds on a tablet; the grid’s load passes 3 s on the reference machine; or the owner asks for the city sandbox, which may need a larger patch.
