# The Star Destroyer’s paint keeps the file’s level

On 2026-12-15, `claude/destroyer-paint-his` took a session’s two numbers out of the hull’s paint layer (`src/lib/three/hullSurface.js`): the gain of 1.54 on the owner’s albedo, with its knee and ceiling, and the ±3 % warm or cool lean of a field ([the decision](../../../decisions/2026-12-15-the-hulls-paint-keeps-the-files-level.md)). The owner: “if I made it dont change things”. The fields’ tone, the grime, the roughness and a hit’s mark stay, each a multiplier round one. `hullSurface.test.js` fails if a gain, a ceiling or a lean comes back.

Left: the hull is under-lit on the map (a key of 2.35 where his viewer’s was 5.15); that is the map’s light to answer, for every ship.
