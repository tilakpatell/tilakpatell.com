# Engines dim by combat damage

2026-12-16, `claude/engines-damage`, on [the RV’s rocket at its gas’s temperature](2026-12-16-the-rvs-rocket-burns-at-its-gass-temperature.md).

- The bank (`engineBank.js`) takes what is left of each nozzle: `dim(index, share)`, or `damaged(health)` for all of them by `dimsOf` (each as bright as the health; under 0.25 the last bell dark). In the shader (`nozzleGlow.js`’s `uBankDim`) a nozzle under 0.5 stutters, catching and dropping out a few times a second, and its light on the hull goes with its glow. A copy of the model (the fleet’s) keeps its own.
- The ship you fly reads `struck.damage().engines` each frame (`scene.js`, through `shipExhaust.js`’s `damaged`). For the combat lane, `shipModelsCore.js` exports `nozzlesOf(kind)`: a flown ship’s nozzles in the bank’s order.
- Held by `engineBank.test.js`. Looked at on software GL only: an X-wing at 0.2 health reads dim and stuttering, its bloom gone. No engine has yet been seen on a real GPU.
- Not done: the part the X-wing’s file lays across each mouth follows the whole bank, so a dark bell still shows its card; the fleet’s ships are not yet told their damage.
