# A person on foot: the pictures before, and the counts

The evidence for the on-foot figures’ lane ([the audit](../../../research/2026-12-14-a-person-on-foot-audit.md)): what the Universe’s on-foot scenes drew on 2026-12-14, before any change, so each change after it has a picture to stand beside. Each later pull request adds its `<view>-after.jpg` here, shot from the same camera.

Made in a cloud session: Chromium in software rendering (`--use-angle=swiftshader`), 1280 × 800, `?quality=high#/universe`. How each frame was reached is in the audit, “How it was looked at”. Frame times here say nothing of a real chip’s.

| the picture | the camera | what to look at |
| --- | --- | --- |
| `albuquerque-feet-before.jpg` | Albuquerque’s planet, the RV’s crew, looking down (`foot.look(0, 150)`, then 520 round), the page’s own elements hidden | no shadow under Walt, Jesse or the RV; cloth, skin and gloves shade alike |
| `albuquerque-shoulder-before.jpg` | the same landing, the game’s own camera, turned 120° | the lead cut at the knee under the prompts; the figures lit evenly under a low sun |
| `c137-feet-before.jpg` | C-137’s planet, the cruiser’s crew, looking down | Rick in a toon material, pale and see-through against the grass; no shadow |
| `c137-shoulder-before.jpg` | the same landing, the game’s own camera, turned 120° | Rick and Morty drawn flat; the prompts over the lead |
| `home-hall-before.jpg` | Home’s concourse, `node scripts/home-inside-check.mjs --station home --quality high --no-budget`, `hall-north` | the lead filling half the frame; the regulars with no contact shadow on the floor |

## The counts, 2026-12-14, High

Draw calls and triangles from `renderer.info` after the frame.

| the scene | calls | triangles |
| --- | --- | --- |
| Albuquerque’s planet, the RV’s crew | 115 | 400k |
| C-137’s planet, the cruiser’s crew | 147 | 732k |
| Albuquerque’s planet, the Falcon’s crew | 152 | 330k |
| Middle-earth’s planet, the Falcon’s crew | 219 | 271k |
| Home, the concourse (`hall-north`) | 116 | 260k |
| Home, the cantina (`cantina-north`) | 128 | 297k |
