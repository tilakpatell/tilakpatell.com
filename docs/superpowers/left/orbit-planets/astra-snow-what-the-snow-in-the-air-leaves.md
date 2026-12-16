# Astra snow: what the snow in the air leaves

From `claude/astra-snow-air` (2026-12-16), in the order to take them:

1. Hoth's fall and wind are a fixed mean with gusts (`snowAirRules.js`'s `AIR`), not the forecast's: piece 3 drives them, with clear, overcast and storm days, from `src/lib/space/forecast.js`.
2. The spindrift stands on the ground under the camera, not under each grain: on a slope it floats or sinks. A small height chart round the camera (as `liquidContact.js` rasterises its bed) would put each grain on its own ground.
3. Flakes are not shadowed: under the ship or a cliff they keep the sun's light. A tap of the sun's shadow map in the vertex stage would darken them.
4. White on white: the spindrift barely shows against sunlit snow at 5 m. Real drift reads by the shade it throws and by hiding the ground's texture; a veil that takes the ground's contrast down (a screen-space lift toward the drift's colour, scaled by its depth) would read.
5. Generated snow worlds keep `weather.js`'s fall (the galaxy's flat points); they could wear this one instead.
