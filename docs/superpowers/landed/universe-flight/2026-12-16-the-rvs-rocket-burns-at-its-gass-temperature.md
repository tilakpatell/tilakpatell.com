# The RV’s rocket burns at its gas’s temperature, and its bank follows its throttle

2026-12-16, `claude/engines-plumes`, on [the RV’s jets in its own pods](2026-12-16-ricks-cruiser-keeps-its-colour-at-full-burn-and-the-rvs-jets-glow-in-its-own-pods.md).

- A bug: the RV’s exhaust handle was made before its file had loaded, so `bankOf` found nothing and the bank was never told the thrust. Its pods glowed at cruise (36%) at rest, at boost and with the engines out, and the sparks and the wake still ran. `engines.js` now looks again every half second until a handle has its bank (`bind`); `engine-clip.mjs` on the RV reads 8% at rest, 36% at cruise, 100% at boost, 6% four seconds after shutdown.
- The flame (`engines.js`’s raymarched volume) burns at its gas’s temperature, a blackbody’s (`engineKinds.js`’s `temperatureAt`: 1,500 K at idle, 2,400 K at cruise, 3,300 K at boost), not the stand-in’s flat `#ffb060`, and is as long as `plumeAt` gives a rocket in the air round it (5 nozzle radii in vacuum, 16 at sea level, by the thrust).
- The square sparks and the wake are gone from every ship on the bank (`shipExhaust.js`): no engine kind leaves a trail.
- Held by `engineBanked.test.js` (a bank made after its handle is found, the flame’s colour is the blackbody’s). Looked at on software GL only; no engine has yet been seen on a real GPU.
- Not done: heat shimmer and the ground under it ([what is left](../../left/universe-flight/every-engine-onto-one-system.md)).
