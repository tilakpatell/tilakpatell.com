# A very large sphere’s layered material

2026-12-16, `claude/sphere-detail-material`. `src/lib/three/sphereDetail.js`’s `SphereDetailMaterial` is drawn alone in `scripts/preview/sphere-detail.html`: a sphere of radius 1, the Moon’s own colour map (`public/textures/solar/moon-1k.webp`) as its macro layer, the hull kit’s plating set as its tiling detail at a panel of 1/400 of the radius, and one hard key with no fill. Each frame is the canvas’s own 3,840 × 2,160 in software GL. The Moon and the plating are only a test pair: the material lays whatever it is handed.

- [`sphere-detail-whole-ultra.jpg`](sphere-detail-whole-ultra.jpg), whole, Ultra: the macro map alone reads, since every octave of the detail is faded where a repeat is under a few dozen pixels.

  ![whole, Ultra](sphere-detail-whole-ultra.jpg)

- [`sphere-detail-near-ultra.jpg`](sphere-detail-near-ultra.jpg), 0.06 of a radius off the surface, Ultra: the first octave comes in.

  ![near, Ultra](sphere-detail-near-ultra.jpg)

- [`sphere-detail-close-ultra.jpg`](sphere-detail-close-ultra.jpg), 0.008 off, Ultra: both octaves, the plates and their seams under the key.

  ![close, Ultra](sphere-detail-close-ultra.jpg)

- [`sphere-detail-close-low.jpg`](sphere-detail-close-low.jpg), 0.008 off, Low: the macro map alone, as Low reads it.

  ![close, Low](sphere-detail-close-low.jpg)

Its cost (`sphereDetailCost`) is texture reads per pixel over the macro map: 18 on Ultra (three maps, three planes, two octaves), 9 on High, 6 on Mid (no roughness-metal map), none on Low. It needs one program per level and map set, and one draw, the sphere’s own. The first draw in the browser found `normalScale` undeclared where the material has no normal map of its own; the detail’s bend is its own uniform now (`bend`).

What this test pair shows that a caller must choose: at 1/400 of a radius, the plating at the near view repeats visibly as small dimples. A body this size wants a panel set made for it, or a coarser `panel` on its first octave.
