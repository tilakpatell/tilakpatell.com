# The Death Star's planet data in a module of its own

**The Death Star's planet data in a module of its own** (2026-12-16, `claude/deathstar-planet-data`). `src/components/deathstar/Planets.jsx` exported two constants, `PLANET_AT` and `PLANETS`, under `react-refresh/only-export-components` disables. They moved verbatim to `src/components/deathstar/planetData.js` (no React), named in the Death Star's pack; `Planets.jsx` and `pages/DeathStar.jsx` import them from there. `lint-disables` 47 → 45, its budget lowered to 45. The tests under `src/components/deathstar` pass unchanged.
