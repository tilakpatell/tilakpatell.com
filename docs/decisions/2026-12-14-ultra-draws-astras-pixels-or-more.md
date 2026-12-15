# Ultra draws Astra’s pixels, or more

## Context

The owner, 2026-12-14: “make everything on astra level for the worlds (EXACTLY FOR BASELINE unless its better)”, and of resolution, “ideally 4k is the best or higher”. The parity audit’s pipeline 5: Astra’s Ultra mode draws min(4096 / long edge, max(1.8, devicePixelRatio × 1.25)) device pixels a CSS one, 3840 px on the long edge on the cards it names (an RTX 4090, 5080, 5090 or 6000), and nothing past 4096 px a side (`astra:src/main.js:76`, `src/render.js:114, 192`). The site’s Ultra row was the screen’s own ratio, at least 1.5, at most 2 (`src/lib/device.js`).

| screen | Astra’s Ultra | the site before | the site now |
| --- | --- | --- | --- |
| 1920 × 1080 at 1× | 3456 × 1944 | 2880 × 1620 | 3456 × 1944 |
| the same, an RTX 5090 | 3840 × 2160 | 2880 × 1620 | 3840 × 2160 |
| 2560 × 1440 at 1× | 4096 × 2304 | 3840 × 2160 | 4096 × 2304 |
| a 14-inch MacBook Pro, 1512 × 982 at 2× | 3780 × 2455 | 3024 × 1964 | 3780 × 2455 |
| 3840 × 2160 at 1× | 4096 × 2304 | 5760 × 3240 | 5760 × 3240, the site’s, which is more |
| a 5K Retina display, 2560 × 1440 at 2× | 4096 × 2304 | 5120 × 2880 | 5120 × 2880, the site’s, which is more |

## Decision

Ultra’s ratio is the most of the site’s row, Astra’s Ultra and, on a card Astra names, 3840 on the long edge: `src/lib/resolution.js` (pure, tested), read by the runtime’s ratio (`src/runtime/quality.js`, from the window’s size and the card’s name) and by `src/lib/device.js`’s `pixelRatio` for a scene with a renderer of its own. It may pass the row’s most of 2; only a module’s own cap and the chip’s longest side hold it. High, Mid and Low are left: Astra’s Auto is min(1.4, devicePixelRatio) × its scale and its Eco 0.73, each under the site’s row on every screen.

## Consequences

- A 1080p monitor on Ultra draws 1.44 times the pixels it did, 1.78 times on a card Astra names; a Retina laptop 1.56 times. Dearer, on the level a strong card is given and that sheds effects, never pixels, when it runs late.
- A world that draws its sharpness itself (the universe map) keeps its canvas at the screen’s pixels and draws its scene at this ratio inside its finish, under its own cap of 2.
- Checked in a browser with `?measure` at Ultra on a 1280 × 720 window (software WebGL): the flight’s drawing buffer went from 1920 × 1080 to 2304 × 1296, and the map’s scene to 2304 × 1296.
- Not taken from the audit: a Sharpness other than 100 % still replaces the level’s least instead of scaling it. `src/runtime/quality.js` says that is meant (“a sharpness they picked is taken as given”) and the settings panel’s Render resolution row describes it so; changing it is the panel’s lane’s call.
- Not done: Astra’s separate 4K mode (3840 on the long edge whatever the window) as a setting. Sharpness at 200 % reaches it on a 1080p monitor; a named mode is owed with the settings panel.
- Not measured on a graphics chip: what Ultra’s frame costs at these sizes.

## Revisit when

A real chip’s `?measure` block shows a card Auto gives Ultra cannot hold these sizes, or the owner asks for the 4K mode by name.
