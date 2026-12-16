# A planet's haze is the measured aerosol, not a polar air on every world

## Context

Astra's air held an aerosol column of 0.010 + 0.04 × haze: 0.016 on an Earth-like world. That is a South Pole's air (0.012 to 0.025 at 500 nm; Shaw 1982, as cited in Holben et al.'s AERONET work), and every world had it. A clear day saw 175 km. The far land kept its contrast to the horizon and met the sky in a line.

Measured in a software frame from 60 m at dawn: the sky's last row toward the sun read 102 to 107 and the first row of ground 46, a step of 55 % in one row, and the farthest ground was the darkest. The old value had no source. The owner's standing rule asks for haze and layered distance fog, as a photograph has them (`docs/health/RULES.md`, "Photoreal").

## Decision

The `air` switch takes the measured aerosol (`src/astra/aerosol.js`):
- **The column** is 0.03 + 0.6 × haze: 0.12 on an Earth-like world, the global mean mid-visible aerosol optical depth (MACv2, Kinne 2019; 0.13 in MAC-v1, Kinne et al. 2013).
- **Where it lies.** It is three fifths cleaner over snow (polar sites, 0.02 to 0.08), and grows up to 1.7 times in damp air (hygroscopic growth; Hänel 1976, Kotchenruther et al. 1999).
- **Its colour** is an Ångström exponent of 1, since MAC-v1 splits the mean column almost evenly between fine and coarse particles.

The tables, their path-traced reference, the march, and the flight's dome, sky and closed-form air all take the same column.

## Consequences

- **What it sees.** A clear Earth-like day sees about 45 km at the ground (a real clear day sees 30 to 60), and polar air about 90. The far land melts into the haze, and far hills go blue.
- **Noon.** Overhead, the noon sky stays within 2 % of the old picture and as blue. Toward the horizon it is 1.15 to 1.27 times as bright: paler, as a hazy horizon is. The noon sky light falls from 3.6 to 2.3 times as blue as red.
- **Other worlds.** Mars's haze of 0.51 gives a column of 0.34, within what its rovers measure between storms.
- **The baseline.** With the switch off nothing changes (the a9405ee baseline).
- **The galaxy's orbit shell** (`src/components/galaxy/astraShell.js`, which no live lane holds) takes the same column, held by its own test. **One old copy remains**, in the lava lane's `src/astra/basalt.js`, until its owner takes the column.
- **Not taken:** a near-ground haze layer of its own over the old column. It would leave the sun's light and the sky's tables to a cleaner air than the one drawn.

## Revisit when

- The owner's GPU pictures show the horizon too pale or the far land too soon lost.
- A world needs its haze by season or place beyond snow and damp.
- The aerosol's phase moves from g 0.84 to MACv2's mean of 0.7. That re-traces the reference again, and is a step of its own.
