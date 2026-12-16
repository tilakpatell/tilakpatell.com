# Rick’s cruiser keeps its colour at full burn, and the RV’s jets glow in its own pods

2026-12-16, `claude/engines-flight`. With [the X-wing from the chase seat](2026-12-16-the-x-wings-thrust-reads-from-the-chase-seat.md).

- Rick’s cruiser (`rickmorty/cruiserPlasma.js`, `heat`): the sculpted plasma is untouched in shape, shader and colour. Its six layers add, so at the cruise and the boost the jet was flat white from the can half way down it. Over a drive of 0.6 the sheath now takes a third of the rest: the violet and the cyan stay, and the thrust is said by the jet’s length, width and flow.
- The RV (`HERO_NOZZLES.rv`, `shipModelsCore.js`): its two jets are on the bank, mapped to the open ring at the end of each pod in its own file (x -0.301, radius 0.047; `heroMounts.test.js` holds all three cuts). The stand-in’s flat orange disc over each mouth is gone; the glow is on the pod’s own inside. The file has no emissive, so the colour is the rocket’s temperature.
- Not done: the RV’s flame is still `engines.js`’s square sparks, the plumes’ step; the cruiser’s two glow sprites and its one point light are as they were ([what is left](../../left/universe-flight/every-engine-onto-one-system.md)). Looked at on software GL only.
