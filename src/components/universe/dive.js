// The map's own dive into a planet (scene.js's dive(): E, the panel's Go in, the nav map), and its
// undoing. dive() flies the camera into the planet over DIVE_MS, the ship going in first, and the
// page goes to the world after it; it changes, and this keeps, what it changes:
//   state.dive    the dive itself (none before)
//   state.flight  the camera's flight over the overview, dropped for the dive (kept here, given back)
//   state.pose    the camera's pose, which each frame of the dive moves on from (`from`)
//   the model     the ship's model, drawn toward the planet while it is parked (its place, kept)
// What else dive() does needs no undoing: the power it cancels and the unique arms it clears were
// the visitor's to start again, the approach it drops was E's run-in that the press replaced, and the
// engine, the HUD, the aim and the lock follow the ship each frame once state.dive is gone (scene.js
// sets the engine back to rest itself where nothing flies).
// undive() is for coming back to the map before the world went up (pages/Universe.jsx's thaw): the
// page that left is the same page, and its dive must let go. A landing's dive (generated: the air's,
// landing/sceneLanding.js) is its own, and ends itself.
// Pure.
//
//   diveOf({ id, now, pose, flight, model }) → state.dive: { id, start, from, flight, model }
//     pose: state.pose ({ target, dist, pitch }); flight: state.flight; model: the model's [x, y, z] or null
//   undiveOf(dive) → { pose, flight, model } to put back, or null (no dive, or a landing's)

const copyPose = (p) => (p ? { ...p, target: [...p.target] } : p);

export function diveOf({ id, now, pose, flight = null, model = null }) {
  return { id, start: now, from: copyPose(pose), flight, model: Array.isArray(model) ? [...model] : null };
}

export function undiveOf(dive) {
  if (!dive || dive.generated) return null;
  return { pose: copyPose(dive.from), flight: dive.flight ?? null, model: dive.model ? [...dive.model] : null };
}
