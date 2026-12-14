# The exteriors in space: before and after, from fixed cameras

2026-12-14, `claude/space-exteriors-aaa`, [the hand-off](../../HANDOFF-space-exteriors.md). Every picture is `node scripts/space-exteriors-shots.mjs` (its header has each camera), 1,280 × 720, headless Chromium drawing in software: no frame time here says anything of a graphics chip. A view’s file is `<view>-before.jpg` and, once its structure is rebuilt, `<view>-after.jpg`, on High; `<view>-low-…` on Low.

## Before (main at 34242a0f)

| view | file | what it shows |
| --- | --- | --- |
| a generated station, whole | `station-before.jpg` | Tarae Yards (the universe’s own mining station): one generated mesh, soft edges, the rock a dark smear, no light of its own but the bay’s painted glow |
| its hangar mouth | `station-mouth-before.jpg` | the bay is a picture of an inside on a flat face behind a haze quad; chrome smears on the legs; crates with no seams |
| the same station on Low | `station-low-before.jpg` | another station: a hub, a torus and a post of primitives, with twelve box lamps |
| the Vault | `vault-before.jpg` | three plain brown tori and dot lamps round the phone |
| the Star Wars gate | `gate-before.jpg` | flat grey ring sections with no plating; the whole ring washed blue |
| the wreck field | `graveyard-before.jpg` | flat dark cylinders, cones and slabs, unlit |

The whole frame, the ship parked at the station (`renderer.info.render`): High 53 draw calls and 1,262,507 triangles; Low 47 and 116,989.
