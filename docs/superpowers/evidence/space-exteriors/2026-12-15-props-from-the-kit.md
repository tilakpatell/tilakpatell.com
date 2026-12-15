# The small things in space built from the kit: the old and the new

2026-12-15, `claude/structures-mines` (the structures lane’s fault 5b). The minefield’s mine (`universe/mineHull.js`), a treasure signal’s cache and the work sites’ buoy and towed engine (`universe/things/kitProps.js`), drawn as the map draws them in space by `scripts/preview/station-kit.html?prop=<kind>`: the map’s film at its one exposure, one hard key and the sky’s own light in the shade, the key’s shadow (4,096 on Ultra, 512 on Low), no fill and no ambient. The old ones are the shapes they replaced as `main` drew them before this branch (`&old=1`: the grey crate, the spiked ball Meshy’s mine stood in for from Mid up, and the lathed buoy and engine with their emissive skins and glowing rings). Each prop’s longest side is a station’s size in the preview, so a close view is its plating at the scale it has in flight.

Every frame is drawn at native 3,840 × 2,160, the scene’s own target and the canvas both checked by the capture, which fails when either is smaller; nothing is enlarged. Each file is the canvas’s own pixels as a JPEG whose quality, never its size, came down until it was under the megabyte a file under `docs/` may be. Made by `node scripts/structure-prop-shots.mjs`; the numbers in [`props-numbers.json`](props-numbers.json). There is no graphics chip here: Chromium drew in software, 6 to 15 seconds a frame, and no time on this page says anything of a chip; a software frame shows the maps and the shadow but not a chip’s filtering of the 4K maps at a grazing angle.

The reference for the materials is the grime sheet’s NASA photographs of the ISS and Mir ([the grime sheet](2026-12-15-grime.md)): these things wear the same weathered hull materials, at the lattice’s things’ grime (`GRIME.thing`, 0.8; the towed engine a wreck’s, 1.4).

## Old: the shapes they replaced

- [`props-mine-whole-ultra-old.jpg`](props-mine-whole-ultra-old.jpg), the minefield’s mine, whole, under a hard sun from behind, Ultra (JPEG quality 92, 212,891 bytes)

  ![the minefield’s mine, ultra, old](props-mine-whole-ultra-old.jpg)

- [`props-cache-whole-ultra-old.jpg`](props-cache-whole-ultra-old.jpg), a treasure signal’s cache, whole, under a hard sun from behind, Ultra (JPEG quality 92, 180,898 bytes)

  ![a treasure signal’s cache, ultra, old](props-cache-whole-ultra-old.jpg)

- [`props-buoy-whole-ultra-old.jpg`](props-buoy-whole-ultra-old.jpg), a work site’s navigation buoy, whole, under a hard sun from behind, Ultra (JPEG quality 92, 279,443 bytes)

  ![a work site’s navigation buoy, ultra, old](props-buoy-whole-ultra-old.jpg)

- [`props-engine-whole-ultra-old.jpg`](props-engine-whole-ultra-old.jpg), a salvage tug’s towed engine, whole, under a hard sun from behind, Ultra (JPEG quality 92, 265,065 bytes)

  ![a salvage tug’s towed engine, ultra, old](props-engine-whole-ultra-old.jpg)

## New: built from the kit

- [`props-mine-whole-ultra-new.jpg`](props-mine-whole-ultra-new.jpg), the minefield’s mine, whole, under a hard sun from behind, Ultra (JPEG quality 92, 476,792 bytes)

  ![the minefield’s mine, ultra, new](props-mine-whole-ultra-new.jpg)

- [`props-mine-close-ultra-new.jpg`](props-mine-close-ultra-new.jpg), the minefield’s mine, close, its plating at its own scale, Ultra (JPEG quality 92, 837,938 bytes)

  ![the minefield’s mine, ultra, new](props-mine-close-ultra-new.jpg)

- [`props-mine-whole-low-new.jpg`](props-mine-whole-low-new.jpg), the minefield’s mine, whole, under a hard sun from behind, Low (JPEG quality 92, 560,254 bytes)

  ![the minefield’s mine, low, new](props-mine-whole-low-new.jpg)

- [`props-cache-whole-ultra-new.jpg`](props-cache-whole-ultra-new.jpg), a treasure signal’s cache, whole, under a hard sun from behind, Ultra (JPEG quality 92, 408,649 bytes)

  ![a treasure signal’s cache, ultra, new](props-cache-whole-ultra-new.jpg)

- [`props-cache-close-ultra-new.jpg`](props-cache-close-ultra-new.jpg), a treasure signal’s cache, close, its plating at its own scale, Ultra (JPEG quality 92, 950,957 bytes)

  ![a treasure signal’s cache, ultra, new](props-cache-close-ultra-new.jpg)

- [`props-cache-whole-low-new.jpg`](props-cache-whole-low-new.jpg), a treasure signal’s cache, whole, under a hard sun from behind, Low (JPEG quality 92, 408,919 bytes)

  ![a treasure signal’s cache, low, new](props-cache-whole-low-new.jpg)

- [`props-buoy-whole-ultra-new.jpg`](props-buoy-whole-ultra-new.jpg), a work site’s navigation buoy, whole, under a hard sun from behind, Ultra (JPEG quality 92, 444,409 bytes)

  ![a work site’s navigation buoy, ultra, new](props-buoy-whole-ultra-new.jpg)

- [`props-buoy-close-ultra-new.jpg`](props-buoy-close-ultra-new.jpg), a work site’s navigation buoy, close, its plating at its own scale, Ultra (JPEG quality 92, 771,323 bytes)

  ![a work site’s navigation buoy, ultra, new](props-buoy-close-ultra-new.jpg)

- [`props-buoy-whole-low-new.jpg`](props-buoy-whole-low-new.jpg), a work site’s navigation buoy, whole, under a hard sun from behind, Low (JPEG quality 92, 410,272 bytes)

  ![a work site’s navigation buoy, low, new](props-buoy-whole-low-new.jpg)

- [`props-engine-whole-ultra-new.jpg`](props-engine-whole-ultra-new.jpg), a salvage tug’s towed engine, whole, under a hard sun from behind, Ultra (JPEG quality 92, 464,429 bytes)

  ![a salvage tug’s towed engine, ultra, new](props-engine-whole-ultra-new.jpg)

- [`props-engine-close-ultra-new.jpg`](props-engine-close-ultra-new.jpg), a salvage tug’s towed engine, close, its plating at its own scale, Ultra (JPEG quality 92, 932,182 bytes)

  ![a salvage tug’s towed engine, ultra, new](props-engine-close-ultra-new.jpg)

- [`props-engine-whole-low-new.jpg`](props-engine-whole-low-new.jpg), a salvage tug’s towed engine, whole, under a hard sun from behind, Low (JPEG quality 92, 395,060 bytes)

  ![a salvage tug’s towed engine, low, new](props-engine-whole-low-new.jpg)

## What was changed after looking

The first close views at Ultra showed the cache’s sides and the mine’s shells flat and soft: they were on the `worn` and `dark` sets, which carry no panel lines at that scale. Both are on the panelled `plating` set now (the cache in its olive, the mine’s shells a lighter graphite), and the close views show the seams, rivets and access panels at their own scale.

## What it costs

Nothing is downloaded that the map did not fetch already: the maps are the hull’s sets, shared with the stations and the lattice’s things. Meshy’s `mine.glb` (412,784 bytes) is gone from the warm list and the repository. A mine is one instanced draw a material (four: plating, worn, dark and the lamps) for the whole field, where it was one plus the lamps; the cache, the buoy and the engine are a draw a material each (at most four), where each was one or two. No frame time was measured: there is no graphics chip here.
