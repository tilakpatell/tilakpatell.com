# Astra water: depth colour, Fresnel of the real sky, foam at the shore, swash and wet sand

After the FFT sea is drawn, the water lane's next slices (coordination issue #3001), each behind `sea-spectrum` and each with before-and-after pictures from `scripts/astra-water-proof.mjs`:
- **Depth colour.** Absorption and scattering by the water's own coefficients over the depth to the bed (`oceanColor`'s `depth`), so shallows read turquoise over sand and deep water dark. Today, seen from 1 km and 20 m, the shallows read as bare sand and the deep water as flat grey (the `before` run). The references: `docs/superpowers/evidence/astra-water/references/sts080-742-070.jpg` and `iss026e005121.jpg`.
- **Fresnel against the sky's radiance.** Use the air lane's sky (`air.js`'s tables) per reflected ray, not a two-colour sky.
- **Foam.** On crests, from the Jacobian with decay. At the shore, from the depth against the wave height (H/d ≈ 0.78).
- **Swash, and wet sand drying back.** The tide is already in `nav.js`'s `tides`: at pelara-ocean's noon it is −3.4 m, baring hundreds of metres of flats. The sand the swash ran over darkens and shines, then dries over minutes.
- **Rivers and lakes.** Their surfaces, current and foam, drawn where the land's fields put them (`drainage`, `streams`, `lakes`, the geology bake's drained area). The interface was proposed in the water lane's claim on #3001 (comment 7774611216) and is still to be agreed there.
