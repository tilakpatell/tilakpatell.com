# The universe map’s sky wears the Star Wars galaxy’s look

## Context

The universe map’s band is the galaxy’s own shader split in two (`universe/sky/shaders.js`: at home, with no drift, it is the sky `galaxy/sky.js` bakes over Kashyyyk), but it was drawn deep (`setDeep(2)`): its faint glow taken to black and the whole of it dimmed to under half, so “the universe is a dark place” (PR #1311, and the owner’s ask then). Beside the galaxy’s sky it read as grey-blue smears of paint. The owner, 2026-12-06: “The sky in the star wars galaxy is better but i like the infinite universes and jump of the regular universe can u replace the regular painted sky and integrate how it moves and grows but with the star wars galaxys look.”

Measured in software GL at 1280 × 720 (`scripts/universe-check.mjs --quality high`), the shot’s mean red, green and blue: the old rim 9, 10, 13 before; heartward 99, 67, 41.

## Decision

`mapSky.js` draws the band as the galaxy does, `SKY_DEEP = 0`: its glow between, its warmth and its band’s own stars at the galaxy’s strength. Nothing of how it moves changes: the band still follows the ship, is made again on a cruise and behind a jump, its heart is a place to fly at, its regions’ gas, stars and far galaxies are still places.

## Consequences

The old rim 44, 49, 61 after; heartward 152, 112, 84, the gold of the galaxy’s Coruscant side. The sky adds no draw and no triangle (one uniform). The deep mode stays in the shader for anything that asks for it. What the galaxy has that the map still does not, on purpose: its three painted nebulae (the map’s nebulae are places, `universe/nebula/`), its painted far galaxies and the thin scatter of stars over the dark (every light on the map’s sky is a place, [the decision](2026-12-05-every-light-on-the-sky-is-a-place.md)), and Battlefront II’s panoramas (Kashyyyk, home’s vantage, has none in the galaxy either).

## Revisit when

The owner finds the map too bright to read a world or a station against, or wants the galaxy’s painted nebulae or star scatter too.
