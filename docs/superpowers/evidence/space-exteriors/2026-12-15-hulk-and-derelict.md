# A giant’s hulk and a fight’s derelict: the old and the new

2026-12-15, `claude/structures-hulks-main` (the structures lane’s fault 5c). A giant’s hulk (`things/gargantuans.js`), now `places/shipWrecks.js`’s `dreadnought`, and a fight’s derelict stood in (`events/playFights.js`), now the wreck field’s frigate, are both built through `wrecks.js`’s `wreckMesh`. They are drawn as the map draws them in space by `scripts/preview/station-kit.html?prop=hulk|derelict`, with the film at its one exposure, one hard key, the sky’s own light in the shade, and no fill. The old hulk is main’s grey cylinder with its ribs and glowing boxes. The old derelict is the built stand-in on Low and, from Mid up, Meshy’s `derelict.glb`, put back from main’s history for the picture alone. Each is a station’s size in the preview. Near and far are the views of [the small things’ sheet](2026-12-15-mines-cache-buoy-engine.md); close looks along the ship’s back at the scale it has beside the ship.

Every frame is the canvas’s own 3,840 × 2,160, held to that size by `node scripts/station-props-shots.mjs --kinds hulk,derelict`. Each is saved under a megabyte by lowering its JPEG quality, never its size. The numbers are in [`props-numbers.json`](props-numbers.json). There is no graphics chip here: Chromium drew in software, and no time on this page says anything of a chip.

## What the pictures say

- **The hulk.** The old hulk is a tube with lit dots. The new one is a capital ship broken amidships: a long prow, a bridge and three gun houses on its back, and its stern drifted off line with the engines. Its weathered plating lies on its plates, and nothing on it is lit. It stays in the capsule its solid and its far image already were (the test holds that), so it is long and slim.
- **The derelict.** The new frigate wears the kit’s 4K weathered maps and takes the key’s shadow across itself. Meshy’s old model had the busier broken outline (ribs bared along its length, a tall superstructure); the kit’s reads boxier. That is [left](../../left/space-exteriors/wrecks-broken-up-like-the-old-derelict.md).
- **A try that was taken back.** A first try put the plating at a world repeat of four units, so a panel would be a ship’s panel however big the hull is. At a derelict’s size that tiled the map into small squares across the plates it is built of. Both ships are back on the plan’s own repeat (the kit’s `TILE`, as the field’s wrecks are), and these pictures are of that.

## What it costs

Nothing new is downloaded: the maps are the hull’s sets, shared with the stations and the field. `derelict.glb` (1,233,316 bytes) is gone, so the warm list is 2.9 MB where it was 4.1. A giant’s hulk is 11,798 triangles at Ultra and 2,018 at Low, where the old one was 788, at most one giant drawn at a time. It takes a draw a material, five where it was two. The derelict is 8,668 at Ultra and 1,548 at Low, against 12,000 for Meshy’s model and 104 for the Low stand-in. No frame time was measured.

## Old

- [`props-hulk-near-ultra-old.jpg`](props-hulk-near-ultra-old.jpg), a giant’s hulk, near, the whole ship, Ultra: 788 triangles (JPEG quality 92, 227,760 bytes)

  ![a giant’s hulk, ultra, old](props-hulk-near-ultra-old.jpg)

- [`props-hulk-far-ultra-old.jpg`](props-hulk-far-ultra-old.jpg), a giant’s hulk, far, eight of its sizes off, Ultra: 788 triangles (JPEG quality 92, 187,175 bytes)

  ![a giant’s hulk, ultra, old](props-hulk-far-ultra-old.jpg)

- [`props-hulk-close-ultra-old.jpg`](props-hulk-close-ultra-old.jpg), a giant’s hulk, close, along its back at its own scale, Ultra: 788 triangles (JPEG quality 92, 171,975 bytes)

  ![a giant’s hulk, ultra, old](props-hulk-close-ultra-old.jpg)

- [`props-hulk-near-low-old.jpg`](props-hulk-near-low-old.jpg), a giant’s hulk, near, the whole ship, Low: 788 triangles (JPEG quality 92, 227,760 bytes)

  ![a giant’s hulk, low, old](props-hulk-near-low-old.jpg)

- [`props-hulk-far-low-old.jpg`](props-hulk-far-low-old.jpg), a giant’s hulk, far, eight of its sizes off, Low: 788 triangles (JPEG quality 92, 187,175 bytes)

  ![a giant’s hulk, low, old](props-hulk-far-low-old.jpg)

- [`props-hulk-close-low-old.jpg`](props-hulk-close-low-old.jpg), a giant’s hulk, close, along its back at its own scale, Low: 788 triangles (JPEG quality 92, 171,975 bytes)

  ![a giant’s hulk, low, old](props-hulk-close-low-old.jpg)

- [`props-derelict-near-ultra-old.jpg`](props-derelict-near-ultra-old.jpg), a fight’s derelict stood in, near, the whole ship, Ultra: 12,000 triangles (JPEG quality 92, 310,883 bytes)

  ![a fight’s derelict stood in, ultra, old](props-derelict-near-ultra-old.jpg)

- [`props-derelict-far-ultra-old.jpg`](props-derelict-far-ultra-old.jpg), a fight’s derelict stood in, far, eight of its sizes off, Ultra: 12,000 triangles (JPEG quality 92, 188,659 bytes)

  ![a fight’s derelict stood in, ultra, old](props-derelict-far-ultra-old.jpg)

- [`props-derelict-close-ultra-old.jpg`](props-derelict-close-ultra-old.jpg), a fight’s derelict stood in, close, along its back at its own scale, Ultra: 12,000 triangles (JPEG quality 92, 361,796 bytes)

  ![a fight’s derelict stood in, ultra, old](props-derelict-close-ultra-old.jpg)

- [`props-derelict-near-low-old.jpg`](props-derelict-near-low-old.jpg), a fight’s derelict stood in, near, the whole ship, Low: 104 triangles (JPEG quality 92, 194,626 bytes)

  ![a fight’s derelict stood in, low, old](props-derelict-near-low-old.jpg)

- [`props-derelict-far-low-old.jpg`](props-derelict-far-low-old.jpg), a fight’s derelict stood in, far, eight of its sizes off, Low: 104 triangles (JPEG quality 92, 180,924 bytes)

  ![a fight’s derelict stood in, low, old](props-derelict-far-low-old.jpg)

- [`props-derelict-close-low-old.jpg`](props-derelict-close-low-old.jpg), a fight’s derelict stood in, close, along its back at its own scale, Low: 104 triangles (JPEG quality 92, 57,483 bytes)

  ![a fight’s derelict stood in, low, old](props-derelict-close-low-old.jpg)

## New

- [`props-hulk-near-ultra-new.jpg`](props-hulk-near-ultra-new.jpg), a giant’s hulk, near, the whole ship, Ultra: 11,798 triangles (JPEG quality 92, 320,517 bytes)

  ![a giant’s hulk, ultra, new](props-hulk-near-ultra-new.jpg)

- [`props-hulk-far-ultra-new.jpg`](props-hulk-far-ultra-new.jpg), a giant’s hulk, far, eight of its sizes off, Ultra: 11,798 triangles (JPEG quality 92, 181,170 bytes)

  ![a giant’s hulk, ultra, new](props-hulk-far-ultra-new.jpg)

- [`props-hulk-close-ultra-new.jpg`](props-hulk-close-ultra-new.jpg), a giant’s hulk, close, along its back at its own scale, Ultra: 11,798 triangles (JPEG quality 92, 643,974 bytes)

  ![a giant’s hulk, ultra, new](props-hulk-close-ultra-new.jpg)

- [`props-hulk-near-low-new.jpg`](props-hulk-near-low-new.jpg), a giant’s hulk, near, the whole ship, Low: 2,018 triangles (JPEG quality 92, 285,674 bytes)

  ![a giant’s hulk, low, new](props-hulk-near-low-new.jpg)

- [`props-hulk-far-low-new.jpg`](props-hulk-far-low-new.jpg), a giant’s hulk, far, eight of its sizes off, Low: 2,018 triangles (JPEG quality 92, 180,373 bytes)

  ![a giant’s hulk, low, new](props-hulk-far-low-new.jpg)

- [`props-hulk-close-low-new.jpg`](props-hulk-close-low-new.jpg), a giant’s hulk, close, along its back at its own scale, Low: 2,018 triangles (JPEG quality 92, 588,768 bytes)

  ![a giant’s hulk, low, new](props-hulk-close-low-new.jpg)

- [`props-derelict-near-ultra-new.jpg`](props-derelict-near-ultra-new.jpg), a fight’s derelict stood in, near, the whole ship, Ultra: 8,668 triangles (JPEG quality 92, 495,147 bytes)

  ![a fight’s derelict stood in, ultra, new](props-derelict-near-ultra-new.jpg)

- [`props-derelict-far-ultra-new.jpg`](props-derelict-far-ultra-new.jpg), a fight’s derelict stood in, far, eight of its sizes off, Ultra: 8,668 triangles (JPEG quality 92, 197,259 bytes)

  ![a fight’s derelict stood in, ultra, new](props-derelict-far-ultra-new.jpg)

- [`props-derelict-close-ultra-new.jpg`](props-derelict-close-ultra-new.jpg), a fight’s derelict stood in, close, along its back at its own scale, Ultra: 8,668 triangles (JPEG quality 84, 782,252 bytes)

  ![a fight’s derelict stood in, ultra, new](props-derelict-close-ultra-new.jpg)

- [`props-derelict-near-low-new.jpg`](props-derelict-near-low-new.jpg), a fight’s derelict stood in, near, the whole ship, Low: 1,548 triangles (JPEG quality 92, 465,142 bytes)

  ![a fight’s derelict stood in, low, new](props-derelict-near-low-new.jpg)

- [`props-derelict-far-low-new.jpg`](props-derelict-far-low-new.jpg), a fight’s derelict stood in, far, eight of its sizes off, Low: 1,548 triangles (JPEG quality 92, 194,871 bytes)

  ![a fight’s derelict stood in, low, new](props-derelict-far-low-new.jpg)

- [`props-derelict-close-low-new.jpg`](props-derelict-close-low-new.jpg), a fight’s derelict stood in, close, along its back at its own scale, Low: 1,548 triangles (JPEG quality 84, 749,007 bytes)

  ![a fight’s derelict stood in, low, new](props-derelict-close-low-new.jpg)
