# The main belt’s follow-ups

- The shot poses `belt` and `belt-sun` (`poses.js`) and the rock views (`scripts/lib/rock-views.mjs`) still aim at the old home belt’s place round Earth. Move them into the main belt, at the density’s fullest.
- `layout.js`’s `BELT` still describes the old home ring: the overview frame, `flight.js`’s fit and several tests read it. Retire it or make it the main belt’s numbers.
- The node renderer’s twin (`beltNodes.js`) has no main belt.
- The far band’s brightness was judged from software drawings only. Judge it on a real GPU, from Earth and from Mars.
- Ceres, Vesta, Pallas and Hygiea are plain spheres in their colour. Dawn’s maps of Ceres and Vesta would give them their faces.
