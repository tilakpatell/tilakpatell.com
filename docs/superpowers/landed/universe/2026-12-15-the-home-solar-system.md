# The home Solar System

2026-12-15, `codex/home-solar-system`. The arrival and the overview in `src/components/universe/arrival/parks.js` and `flight.js` frame Earth and the Sun together. The station ring stays at Earth. The home chart in `NavMap.jsx` and `chart/` opens on the Sun with eight planetary paths, ten destinations including the Moon and a separate view for the six stations.

`solarSystem.js`, `worldsNow.js` and `worldCarry.js` share UTC positions and orientations with `solarGoals.js`, `ship.js`, navigation and saved visits. The Sun’s projection and the distance law have [a proof](../../../stack/lean/SolarView.md). The [decision](../../../decisions/2026-12-15-the-home-solar-system.md) describes the frame and compression. Against Astronomy Engine at J2000, 2026-12-15 and 2040-01-01 the JPL heliocentric directions differed by at most 0.145°. Earth’s subsolar longitude agreed within 0.007° on three reference dates.

`scene.js`, `solarLimb.js`, `solarDraw.js`, `solarRings.js` and `planets.js` draw the Sun at its apparent size, Earth with its cloud composite fixed to the globe, and the remaining bodies with the existing solar maps on approach. Checked all eight added bodies in software WebGL and the chart at 1440 × 900, 1024 × 768, 768 × 1024 and 900 × 598. Hardware frame times were not measured.
