# How a ship takes space light

The physics the light bench holds every real-time path to, with its sources: what a hull’s metal, paint and glass reflect, why light in space is harsh, and the exposure a camera would use. The numbers are code in `src/lib/light/physics.js` (tested); this page says where they come from. Written for the lighting lanes (direct light and materials, shadows and occlusion, environment and reflections) and the owner’s ask: “Use physics and lighting libraries and test heavily to see how metal and stuff should react to the universe”, and of the ships, “sometimes the outside of the ships look metallic and overly shiny and other times really white”.

## The light

- **One small bright source.** The Sun at 1 AU gives 1,361 W/m² (Kopp and Lean 2011, *Geophysical Research Letters* 38) and about 133,000 lux outside the air, from a disc 0.533° across (angular radius 4.65 mrad). Its disc’s luminance is about 1.6 × 10⁹ cd/m². The site’s unit puts the star’s full irradiance at `SUN` = 2.35 (`lib/three/pictureRules.js`); the disc’s radiance is then E / (π sin²θ), about 34,600 in that unit (`discOf`).
- **Almost no fill.** With no planet near, everything else in the sky (all the stars and the Milky Way, about 2 × 10⁻⁴ lux; Roach and Gordon, *The Light of the Night Sky*, 1973) is 29 stops under the sunlit side (`harshness`). A face turned from the star is black to a camera exposed for the sunlit side. This is why NASA’s pictures of the station and the shuttle have hard black shade, unless the Earth is under them.
- **A planet is the only fill.** A lit planet of Bond albedo A (Earth 0.30, the Moon 0.12, an icy moon up to 0.8; NASA planetary fact sheets) that fills a cone of half-angle α gives a face turned to it about sun · A · phase · sin²α (`planetIrradiance`, a Lambert sphere). From low orbit the Earth is 140° across: a fill of up to a quarter of the sun, blue, from below. The bench’s planet case puts a world 70° across under the ship.
- **Shadows are sharp.** The disc’s edge sets the penumbra: 2 · gap · tan θ, 9.3 mm for a wing a metre over the hull at 1 AU (`penumbraWidth`). A shadow in space is crisp at any distance a ship is seen from; softness in a picture is the shadow map’s filter, not the sun.

## The surfaces

All reflectances linear Rec. 709, three’s working space.

| surface | metal | F0 or albedo | roughness | source |
| --- | --- | --- | --- | --- |
| bare aluminium | 1 | F0 0.913, 0.922, 0.924 | 0.15 polished … 0.45 weathered | *Real-Time Rendering*, 4th ed., Table 9.2 (after Hoffman, SIGGRAPH 2015) |
| steel (iron) | 1 | F0 0.562, 0.565, 0.578 | 0.25 … 0.55 | same |
| stainless (iron and chromium) | 1 | F0 0.556, 0.561, 0.566 | 0.1 … 0.35 | same |
| titanium | 1 | F0 0.542, 0.497, 0.449 | 0.2 … 0.5 | same |
| gunmetal (blued steel) | 1 | F0 about 0.2 | 0.3 … 0.6 | magnetite, n ≈ 2.4, k ≈ 0.2 (Querry 1985); judged |
| white paint | 0 | albedo 0.8, F0 0.04 | 0.35 … 0.75 | RTR4 Table 9.1 |
| Imperial grey paint | 0 | albedo about 0.45 | 0.45 … 0.8 | RTR4 Table 9.1, judged |
| dark grey paint | 0 | albedo 0.1 | 0.4 … 0.8 | RTR4 Table 9.1 |
| canopy glass | 0 | F0 0.043 (n 1.52); polycarbonate 0.051 (n 1.585) | 0 … 0.05 | Fresnel at normal incidence |

- **Metalness is binary.** A real surface is a metal or it is not (Burley, “Physically Based Shading at Disney”, SIGGRAPH 2012, §5.2): a texel between is an edge, a few texels wide. A hull with metalness 0.2 to 0.4 everywhere is a half mirror no material is; under a dark sky it is darker than paint and under a bright one shinier, which is the owner’s “sometimes metallic and overly shiny and other times really white”.
- **Paint is a dielectric whatever is under it.** Painted aluminium is paint: F0 0.04, its colour its albedo, no metal in it. Chipped paint is a mask: paint where it holds, bare aluminium (metal 1, rough 0.3 to 0.5) in the chips.
- **A metal is never dark.** No measured metal reflects under about a fifth at normal incidence; a metal with a dark base colour is a black mirror in space, where there is nothing for it to reflect.
- **Albedo bounds.** No paint is over about 0.9 (fresh snow) or under 0.03 (charcoal). A base colour of pure black or pure white is never a painted part.
- **Glowing parts.** A signal lamp is about 10,000 cd/m², under a third of sunlit white paint at 1 AU (about 34,000): in full sun a lamp barely shows, and in shade it is the brightest thing on the hull. A drive’s plasma is far over the sunlit hull. A lamp’s emissive is set against the sunlit hull, never made to bloom in daylight.
- **Energy.** A rough metal loses light to a single bounce off its microfacets (a white rough metal under a white sky comes out grey); the light that scatters between facets puts it back (Kulla and Conty, “Revisiting Physically Based Shading at Imageworks”, SIGGRAPH 2017). Three puts it back for the environment’s light (Fdez-Agüera 2019) and not for a light’s; the reference does both.

## The camera

The site holds one exposure (`EXPOSURE`, Astra’s 0.84 on the unit where a white face square to the star is 1). Read as a camera’s saturation-based exposure, 1 / (1.2 · 2^EV), with the site’s sunlit white set to sunlit white paint’s 34,000 cd/m², it is EV 15.4 at ISO 100 (`ev100OfSite`): the photographer’s Sunny 16, a third of a stop under it. A camera exposed for the sunlit side of a ship in space is exactly where the site is; the shade, 29 stops down, is black. A real camera does not open up for the shade, and the site’s `METER` does not either.

## What follows for a real-time path

- One key, the star, at its strength and colour; no fill, ambient or hemisphere in space; the shade lit only by what is there (a planet, the sky’s cube, the ship itself).
- Metals as measured, paint as paint, metalness binary; an environment at an intensity of one, never boosted for a hull to “catch the stars”.
- Shadows as sharp as the map holds.
- The one exposure and film for every path: a ship is the same picture on the map, in battle, in the hangar and in a viewer.
