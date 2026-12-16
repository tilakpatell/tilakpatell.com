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

**To try, in order:**
1. Iterate the orders over the table, as tried above, with the ground's light kept to the second order as Hillaire's f keeps it.
2. Give the second order the haze's forward lobe, the phase between the sun and each direction of the inner integral.
3. Keep a forward share of `Psi` along the sun for the view's own scattering.

Each is measured against `tests/air-reference.json` and the test's bounds tightened to what it reaches.
