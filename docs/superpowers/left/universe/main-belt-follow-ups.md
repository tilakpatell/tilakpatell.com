# The main belt’s follow-ups

- `layout.js`’s `BELT` still describes the old home ring: the overview frame, `flight.js`’s fit and several tests read it. Retire it or make it the main belt’s numbers.
- The node renderer’s twin (`beltNodes.js`) has no main belt.
- The far band’s brightness was judged from software drawings only. Judge it on a real GPU, from Earth and from Mars.
- Vesta wears its shape in one flat colour. Dawn’s HAMO mosaic of it is in the same USGS archive as Ceres’ (`Vesta_Dawn_FC_HAMO_Mosaic_Global_74ppd`, 357 MB). But Dawn’s Vesta maps use the “Claudia” longitudes, which are offset from the IAU frame its shape model is in: check the offset against a named crater before adding it to `scripts/body-albedo.mjs`’s `MOSAICS`. Pallas has no global map from a mission.
- Hygiea is a sphere in its colour: the one model found (12,800 triangles, no stated source) was neither measured nor fine enough. It is nearly a sphere (Vernazza et al. 2020), so a measured model, when found, changes little but its surface.
