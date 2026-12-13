# Hogsmeade’s iron, with the street to reflect

2026-12-13, `claude/intelligent-goldberg-9onwi3` (pull request #1996). Every picture and number here is headless software GL’s (SwiftShader), 960 × 600, on high, Hogwarts’ `'nodes'` renderer (WebGPU on WebGL 2). The befores are this branch with `window.__tpNoShine` set, a dev-only switch that bakes nothing. They are the iron as `main` draws it: its old colour (0x23211f at metalness 0.6) and no environment. The afters are this branch: the new colour (0x5c5853 at 0.8) and the street baked by `hogsmeade/env.js`.

## How they were made

[shots.mjs](shots.mjs) starts its own dev server on port 5298 and reads the lamps from `hogsmeade/layout.js`. For each hour (13:00 and 21:00) and each side (before, after) it opens a new page, sets the hour (`H.time`), enters Hogsmeade (`H.room`) and takes two views:

- **post**: the lamp nearest the street’s middle, from 2.2 m short of it along the street and six tenths of its way out from the middle, 1.6 m up, looking at the post 1.7 m up;
- **street**: the view down the street.

`ONLY=before` or `ONLY=after` takes one side. The befores were taken with the old colour and the afters again once the colour had changed.

## The pictures

[post.jpg](post.jpg), left to right: 13:00 before and after, then 21:00 before and after (the lamp post, cropped and doubled).

- **13:00.** Before, the lantern’s roof and the post are flat black-olive cut-outs. After, the roof catches the sky’s grey-blue and the post reads as dark grey metal. The shaft stays dark: it faces the house fronts across the street, and dark iron mirrors them darkly.
- **21:00.** Nearly the same. The lantern’s frame catches its own glow a little more. The post stands against the lit window, and what it faces (the fronts behind the eye, a few lit panes) is dim.

[street.jpg](street.jpg): 13:00 on the left, 21:00 on the right; before above, after below. The right-hand lamp post is a shade greyer by day, and nothing else changes: only the iron wears the street.

## The numbers

Mean sRGB of a crop, the same pixels on both sides:

| crop | hour | before | after |
| --- | --- | --- | --- |
| the lantern’s roof (post view, 465, 80, 30 × 8) | 13:00 | 21, 19, 2 | 40, 44, 43 |
| the post’s shaft (post view, 470, 200, 16 × 230) | 13:00 | 29, 31, 3 | 30, 31, 9 |
| the post’s shaft | 21:00 | 21, 16, 15 | 21, 15, 15 |
| the right-hand post (street view, 656, 260, 8 × 110) | 13:00 | 52, 46, 33 | 58, 52, 40 |
| the right-hand post | 21:00 | 48, 39, 37 | 49, 40, 39 |

With the old colour, the environment alone moved the shaft from 29, 31, 3 to 32, 34, 3 and the street’s post from 52, 46, 33 to 54, 48, 36: at under 2 % back, the street was there and the iron could not show it.

**Draws:** 94 in the post view and 87 down the street, the same on both sides at both hours. The environment is a texture and adds no draw. It is baked again only when the hour moves a quarter or the snow moves 0.05, so most frames bake nothing. The bake’s own time was not measured here: software GL’s times say nothing of a real GPU’s.

**The street’s light** (`reflectAt(skyAt(hour, { snow }), { snow })`, linear):

| hour | snow | ground | fronts | windows |
| --- | --- | --- | --- | --- |
| 13:00 | 0 | 0.110, 0.112, 0.115 | 0.114, 0.111, 0.106 | 0.162, 0.063, 0.013 |
| 21:00 | 0 | 0.024, 0.028, 0.053 | 0.023, 0.025, 0.043 | 1.080, 0.423, 0.087 |
| 21:00 | 1 | 0.088, 0.102, 0.192 | 0.034, 0.036, 0.056 | 1.080, 0.423, 0.087 |

Not seen on a real GPU or a tablet.
