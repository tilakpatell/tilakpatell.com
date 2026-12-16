# The TIEs’ panels mirror a black sky

Left by the ships’ light lane, 2026-12-16. Not started in code.

`public/models/imperial/tie-fighter.glb` as read from its own JSON and by `node scripts/light/audit.mjs`: the wings are one material, `solar` (34 % of the ship), with a base colour map, a normal map and a metal and roughness map under a metallic factor of 1, so its metalness is the map’s: 0.26 on the mean, 49 % of its texels between 0.1 and 0.9, which no surface is. Where the map says metal the panel is a mirror, and in space it mirrors black. `trim` (47 %) is pure black paint, base colour 0, 0, 0: darker than charcoal, so no light shows its shape. `lamps` (8 %) is 22 % half metal. `viewport` is glass at roughness 0.05.

What a solar panel is: dark cells under glass, a dielectric (metal 0, F0 about 0.04, roughness 0.2 to 0.3), in a painted frame. So on the paths the map draws a TIE in (`glbFleet.js`, which holds its roughness at 0.7 at most, and `lightImperial`): read the wing’s metal map as paint or metal (a step at a half) or as paint outright, and lift `trim` to dark grey paint (albedo about 0.1, the research page’s row). It is the file’s reading that changes, at load, with the reason stated in the pull request; the file and its maps stay. The other six TIE kinds beside it in `public/models/imperial/` want the same audit first.

The bench cannot see this: its reference draws the same file, so the TIE on the map reads 0.97 of it. The audit (`src/lib/light/plausible.js`) is the test, and a desktop picture the proof.
