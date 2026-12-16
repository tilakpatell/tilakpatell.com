# 2026-12-16: glaciers on Kora, by the base ground's slope

Kora (`u1:mw:0:6`, a nitrogen ice world, r 3,377 km), `relief,landforms`, at a point where its ground falls 11 degrees over 400 m. Hillshades of `terrainHeight` under a sun 22 degrees up: old (#3056, `46bcc62e6`) left, new (#3096) right; 300 m across above, 3 km below. ![Kora, old against new](2026-12-16-kora-glaciers-old-new.jpg)

- **Why the first cut showed nothing.** The relief's own slope on an ice world is near zero: its amplitude is 11 to 37 m at its 6 km octave. The slope ice flows down is the base ground's and the large craters' walls. With that slope (`terrainHeight`'s `baseSlope`, a centred difference over 200 m), the ice flows, and old and new differ.
- **300 m:** transverse crevasses across the fall line, and where it steepens past 12 degrees an icefall's second set along it. Old: the flat sheet with sastrugi and one ridge.
- **3 km:** ice flowing off a large crater's wall cracks all round it. The hillshade draws every form at full strength at 6 m a pixel, so the slots alias; the shader fades a form under two pixels.
- **Cost.** CPU: 26 to 32 µs a height sample on Kora before, 31 to 36 µs after (two runs each, noisy): four base heights an ice sample. Shader: four base heights (`trHeight`) once a pixel, at its first march step inside the relief's bound, on ice worlds only; its frame time on a graphics chip is the picture session's to measure.
- **The checklist's bars** (second difference, 400 random points) are unchanged at 12.9 cm at 1 m and 86 cm at 8 m: a tenth of Kora's ground falls more than 4 degrees over 400 m, so few random points land on a glacier.
