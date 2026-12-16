# A ship's stand-in seen first, what's left

2026-12-16, the transitions lane. Done (#2956): the ride never copies a veiled stand-in; the galaxy veils a ship changed in flight; the planet flight shows the ship you fly only once its own model is on.

- The fleet's and the hunters' built stand-ins (`universe/glbFleet.js`, `hunters.js`, `capitalLight.js`) still fly until their models come, then the model takes over where they are. The owner's rule: the first thing seen is the real ship, or a lower cut of the same shape, maps and colour. Agree with the fleet's lane whether a ship waits unseen, or comes in only once its model is here.
- The Curve's own ship (`curve/scene.js`) keeps its veil 10 s at most, then shows the built stand-in.
- No test yet fails on a frame that draws a stand-in while its model is pending. One way: a dev hook that marks each built stand-in's root, and a browser check that reads every drawn frame's visible roots for one marked while its kind's model is loading.
- The 20 s fallback (`shipSwap.js`'s `VEIL_MS`) still shows the stand-in when a model is very slow. Decide whether a ship should wait longer, or come in under the veil's flare.
