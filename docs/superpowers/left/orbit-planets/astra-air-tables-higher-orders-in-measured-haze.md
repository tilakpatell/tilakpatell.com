# Astra's air tables: the higher orders of scattering in the measured haze

With the measured aerosol (`src/astra/aerosol.js`, 0.12 on an Earth-like world), light scattered more than once is most of the low sky.

**Measured against the path tracer** (`src/astra/tests/air-reference.mjs`'s `makeMC`, 30,000 paths a channel, eye 2 m):
- near the horizon it is 2.5 times the single-scattered light at noon (2° up toward the sun: 0.244 against 0.098);
- it is 20 times at sunset looking away (0.0082 against 0.0004).

**What the tables give.** `src/astra/airtables.js`'s `Psi`, Hillaire 2020's second order with an isotropic phase, scaled by 1/(1 − f) for the orders above, gives 55 to 85 % of it there. The sky toward the horizon at a low sun reads 0.55 to 0.83 of the traced sky (0.82 at noon toward the sun, 2° up), and 0.41 to 0.47 just below the horizon toward the sun. Looking down from 60 km over a bright ground, red reads 0.51. `tests/air-tables.mjs` holds these measured worsts, so a loss fails.

**Ruled out:**
- the table's quadrature: 24 × 24 directions and 60 steps change the worst from 2.48 to 2.49;
- delta-scaling the haze's forward peak in the table: the worst goes from 2.42 to 2.33, and some cases get worse.

**Tried, not yet adopted: iterating the orders over the table** (2026-12-16, a scratch build).
- Orders 3 to 8 came each from the last order's field at its own point, with the ground giving back albedo × that field.
- The worst ratio went from 2.48 to 2.30, and the horizon away from the sun gained 0.10 to 0.16 (sunset away 2° up: 0.57 to 0.73; noon toward 2° up: 0.82 to 0.93).
- But noon looking 20° up away from the sun overshot, 1.11 to 1.26 (the ground's light counted again in the higher orders, which Hillaire's f leaves out), and toward the sun nothing changed (0.64 to 0.66). That is the forward lobe's share.

**Tried again, 2026-12-16 afternoon** (scratch builds against `tests/air-reference.json`):
- **Iterated orders with the ground's light kept to the second order:** worst 2.42 to 2.36, the day's ground views' worst 1.72 to 1.59. Noon is unchanged, and sunset away 2° up goes 0.58 to 0.63. It is a small gain without the overshoot.
- **The same with the ground's light in every order:** worst 2.25, the day's ground worst 1.48, but noon looking 20° up away from the sun overshoots to 1.24.
- **The second order's first scattering given the real phase** (Rayleigh plus the haze's 0.84 lobe, the sun into each direction): no gain, and noon toward the sun 2° up falls from 0.83 to 0.75.
- **So the gap is the last step:** the light scattered more than once is turned toward the viewer as if evenly every way (`Psi` has no direction), while in a measured haze it is forward-peaked round the sun. Toward the sun the tables read 0.65 to 0.83 whatever the orders.

**To try, in order:**
1. Iterate the orders over the table, as tried above, with the ground's light kept to the second order as Hillaire's f keeps it.
2. Give `Psi` a direction where the view meets it: a forward share scattered toward the viewer with the haze's phase at a reduced g (the octave approach used for clouds; Wrenninge), the rest isotropic, the share fitted to the path tracer toward and away from the sun.
3. Or a sky-view table per frame (Hillaire's), whose second order carries the view's own phase.

Each is measured against `tests/air-reference.json` and the test's bounds tightened to what it reaches.
