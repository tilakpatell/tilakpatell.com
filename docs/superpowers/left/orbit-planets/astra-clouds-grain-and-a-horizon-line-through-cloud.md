# Astra clouds: grain at a cloud's edge, and a line at the horizon through cloud

Seen at 640 x 360 in software GL under `clouds` with a still camera and 24 frames of history, among cloud tops at 2.5 km with the sun 8 degrees up (`scripts/astra-clouds-shots.mjs`, an earlier `low-sun-away`):

- **Grain.** A cross-hatched grain stays on cloud edges and on sky beside them. The march is jittered by .96 of a step each frame (`air.js`, `within`) and the resolve holds the past inside this frame's range of marches (`cloudpass.js`, `clipRange`), so where the range is wide the noise is kept. Wanted: measure it at 3,840 px on the owner's GPU first (it may be under a pixel there); if it shows, narrow the range by the marches' variance instead of their extremes.
- **A line at the horizon.** A thin level line crosses the cloud where the ground behind it ends and the sky begins. Cloud in front of both should be continuous: look at the resolve's depth weights (`like`) between a ground march and a sky march when what they let through is near nothing, and weigh by what gets through rather than by depth alone.
