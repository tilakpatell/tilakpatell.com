# The main belt’s follow-ups

- The shot poses `belt` and `belt-sun` (`poses.js`) and the rock views (`scripts/lib/rock-views.mjs`) still aim at the old home belt’s place round Earth. Move them into the main belt, at the density’s fullest.
- `layout.js`’s `BELT` still describes the old home ring: the overview frame, `flight.js`’s fit and several tests read it. Retire it or make it the main belt’s numbers.
- The node renderer’s twin (`beltNodes.js`) has no main belt.
- The far band’s brightness was judged from software drawings only. Judge it on a real GPU, from Earth and from Mars.
- Ceres, Vesta and Pallas wear their shape models (the belt’s big bodies, #3065), but in one flat colour: Dawn’s albedo maps of Ceres (Occator’s bright spots) and Vesta would give them their faces. The baker carries shape, not colour, so this needs a colour map of its own beside the baked maps.
- Hygiea is a sphere in its colour: the one model found (12,800 triangles, no stated source) was neither measured nor fine enough. It is nearly a sphere (Vernazza et al. 2020), so a measured model, when found, changes little but its surface.
