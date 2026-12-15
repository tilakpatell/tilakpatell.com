# Keep the hull’s lighting independent of engine power

Compare the same Ultra angle at rest and cruise in the [engine sequence](../../evidence/sheets-2026-12/engines.jpg). The casings, painted alloy and service galleries brighten together, even where a panel lies outside the exhaust light. At fixed exposure the three materials have a colour atlas driving emission and their measured emission strength changes from 0.45 to 2.97 alongside the engine cores.

Check hullFill in src/lib/three/imperial.js and the glow selection in shipModelsCore.js. Restrict the power response to the illuminated apertures, check how their light reaches nearby panels, then check all five cameras at idle, cruise and boost on both levels. Preserve detail in the bells and the shadow on the underside.

At the 400 × 225 close stern camera, the count above 248/255 in Rec. 709 display luma was 0, 8,385 and 12,234 on Ultra at idle, cruise and boost. On Low the counts were 0, 7,686 and 7,686. Compare the missing gradation inside the bright discs on both levels.
