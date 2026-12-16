# Astra weather: the ground stays wet after rain and dries slowly

**Astra weather: the ground stays wet after rain and dries slowly** (2026-12-16, `claude/astra-rain-wetness`). The world generation checklist's line 7: rain that darkens and wets the ground until it shines. Astra's ground already darkens, smooths and shines by `uSoak` (`cover.js`, `shader.js`), but `render.js` gave it the instant's rain and dried it linearly in 45 s of wall clock, so a shower's end dried the land at once.

- `src/astra/wetness.js` (pure, tested in `tests/wetness.mjs`): `stepWetness`, dW/dt = rain·(1 − W)/150 s − W·(1 + 1.5·sun + wind/6 m/s)/2400 s, the drying × 0.08 below freezing, solved exactly over each step. Heavy rain soaks dry ground in about five minutes; twenty minutes of still grey weather leaves it half wet; sun and wind dry it sooner.
- `src/astra/render.js`, under the `weather` switch: the ground's `uSoak` is this wetness (the sun's height through the climate's cloud, the climate's wind and temperature), started afresh on a new world; a mudslide's soaking as before. Off, as it was.
- Puddles in hollows and ripples where rain lands are the ground's own layers (Astra ground up close, `cover.js`); they read the same `uSoak`. Not yet seen in a picture.
