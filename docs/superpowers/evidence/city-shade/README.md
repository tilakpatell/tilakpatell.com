# Cities on Astra: the light and materials pass, evidence

The Cities on Astra lane’s answer to the owner, 16 Dec 2026 (“Look at lighting and stuff in the Star destroyer interior compared to the runtime world it’s ass … FIX IT”): the city’s light and materials, `src/astra/city/shade.js`, with each roof’s plant as real boxes (`roofs.js`). Before and after from the same two poses, drawn by `scripts/city-shot.mjs` in this container’s software GL (SwiftShader), 1280 x 720: not GPU frames. A flat plane with the shot’s own air, not yet Astra’s.

## Before (`claude/city-bake` @d4700a020, redrawn 2026-12-16)

- `2026-12-16-before-mid-1630.png`: `node scripts/city-shot.mjs --kind mid --alt 180 --back 900 --pitch -0.22 --hour 16.5`. Boxes with a printed window grid, one grey light, no roof plant.
- `2026-12-16-before-mid-2100.png`: the same pose at `--hour 21`. Black boxes with lit squares, streets as yellow dots.

## After (`claude/city-shade`)

- `2026-12-16-after-mid-1630.jpg`: the same pose and hour, `--ss 2` (four rays a pixel). Facades by style with recessed windows, brick, stone, render and curtain walls, roofs with their plant and its shadows, coping, stains and photovoltaic rows, the sky by single scattering, air thinning with height.
- `2026-12-16-after-mid-2100.jpg`: the same pose at `--hour 21`, `--ss 2`, wet 0.75 (the default after dark). Rooms lit by the hour’s share (homes a window at a time, offices a floor’s zone), the city’s glow on its air, wet streets mirroring the city, lamps by the inverse square, red lights on masts, exposure about eleven stops over the day frame.
- `2026-12-16-after-close-1630.jpg`, `2026-12-16-after-close-2100.jpg`: closer, `--alt 45 --back 260 --pitch -0.05`, `--ss 2`, to show what the far pose filters away: window reveals in the sun’s shadow, frames and mullions, string courses, rooms behind the glass, blinds, wear under sills.

The after frames are JPEG at quality 93 (their grain makes a PNG over the 1 MB a committed file may weigh). Each took 77 to 92 s in software GL at four rays a pixel (nine districts, 293,647 table rows, 17.9 MB of float texture). On a GPU the owner’s desktop draws them: the PICTURE REQUEST in the lane’s comment on #2900 asks for these poses at 3840 x 2160.

## What is still wrong, plainly

- Every building is still a box with set-backs: the facade is drawn on it, not modelled. No kit, no scanned material, no trees, no traffic at the street: those are the lane’s fifth step.
- The far city past the nine districts is a mean tone and a noise of lights, not districts (the lane’s third step).
- It is not inside Astra: no planet curve, no Astra air, no terrain under it (the fourth step).
