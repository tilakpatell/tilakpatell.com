# The video presets’ Low and Mid rows: before and after

2026-12-14, `claude/photoreal-video-rows`. `src/lib/video.js`’s Low and Mid presets stop turning passes off and name the smaller amounts the light code gained in #2494 (shadows `least` and `low`, the bounce `least` and `low`, reflections `quarter` and `third`, volumetric light and fog `least` and `less`), with anti-aliasing, contact and cloud shadows, bloom, the flare, the rays, motion blur and aberration on at every level.

| pair | route | what to look at |
| --- | --- | --- |
| `yavin-low-before.jpg`, `yavin-low-after.jpg` | `#/galaxy/yavin/surface` at `?quality=low&software=on&calibrate=off` | the same picture, and that is the finding. 10.8 % of pixels differ by more than 16 of 255, all of it the grass and the motes having moved between two shots; no pass appears. On software WebGL the surface draws on the node renderer over WebGL 2 with its own `small` gate deciding Low (`src/components/galaxy/surface/scene.js:236`), so the rows have nothing to turn on here |

What the rows change is the chain a world builds when it hands `rt.video` to the game light on a WebGPU device, which SwiftShader loses in a cloud container. That picture, Low beside Ultra at the same camera, is owed from a machine with a graphics chip: `?measure&quality=low` and `&quality=ultra` on a galaxy surface, and a screenshot of each.

Hoth’s surface is Battlefront’s own engine and is left out.
