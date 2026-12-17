# The X-wing’s thrust reads from the chase seat

2026-12-16, `claude/engines-flight`. After [the engines’ bank](2026-12-15-the-engines-bank-the-glow-on-the-bells-own-faces-and-a-light-a-nozzle.md): on the map the bank’s level rose with the throttle and the picture from behind did not change.

- Why: each nozzle’s mouth was at z 5.52, half a metre inside the model’s pipe, which ends at z 5.98. The pipe’s last faces, the ones seen from the chase seat, were outside the nozzle and took no glow; they mirrored the sky.
- `HERO_NOZZLES.xwing` (`shipModelsCore.js`): mouth at z 5.98, 0.24 in radius, 3.7 radii deep (the file’s engine layer ends at z 5.111). `heroMounts.test.js` holds both cuts of the file inside it. The model is as the owner made it; no part is hidden or recoloured.
- `bank.follow(material, idle, full)` (`engineBank.js`): the file’s part across each mouth (`xwingEngineGlowTrans`) follows the thrust from 0.15 to 1.8 in its own colour, and no longer mirrors the sky.
- `nozzleGlow.js`: a face inside the lip and below the mouth is the bell’s inside whichever way it faces.
- `gain` 9 on the X-wing. Measured on the stage, Ultra, software GL, 1,280 px, bell centre / rim / hull beside: rest 0.06 / 0.02 / 0.003; cruise 0.49 / 0.19 / 0.04; boost 0.78 / 0.33 / 0.12, with bloom only at boost.
- `scripts/engine-clip.mjs`: one sheet a ship of ten moments of a flight (rest, throttle up, cruise, boost, let go, out), for acceleration against deceleration.
- Not done: the Falcon from the chase seat, Rick’s cruiser, the RV ([what is left](../../left/universe-flight/every-engine-onto-one-system.md)); no picture from a real chip yet.
