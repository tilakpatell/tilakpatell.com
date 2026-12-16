# Astra's ground: the waterline, the height cache and the shimmer re-measured

Three lines of the ground lane's hand-over of 2026-12-15 that were not started.

- **The waterline in the site's flight ground.** Wet darkening above the water level in `src/lib/three/groundLook.js` (the `uWet` lines), keyed on `spec.water.level`, the band never narrower than a pixel: `max(uWet.y, 3 * fwidth(vGround.y))`. Agreed with the sea lane: `shore.js` stays foam only. <!-- planet flight -->
- **The height cache** (`cache` in `src/astra/elevate.js`'s list, with no code behind it): the near ground's heights kept between frames, so the march and the walker stop asking `terrainHeight` for the same points. It needs a sampler; the count of samplers a program may hold on a tablet is the thing to measure first.
- **The shimmer at 2 km.** The judge's first numbers (83, 69 and 55% over Pelara's jungle, taiga and forest) came from a measure that aligned by whole pixels and counted one-level rounding as detail; both are corrected in `scripts/lib/photoreal.mjs` (`shimmerExcess`). Whether any shimmer is left, and whether it is the relief's octaves, the rivers' banks or the cover, is for the judge's survey to say with the corrected measure, layer by layer: `--elevate` none, `relief`, `relief,drainage` at `pelara-jungle`, 2 km, noon.
