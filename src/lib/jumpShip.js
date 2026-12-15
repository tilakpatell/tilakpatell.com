// The ship a jump takes with it: the universe map leaves here a way to the
// ship it flies (universe/scene.js), and the jump’s overlay takes a copy of
// it into hyperspace as the ship rides through a great portal
// (hyperspace3d/scene.js’s ride). A getter, not the model: the map changes
// ship, mounts its model over the stand-in and frees it as it goes, so the
// overlay asks for whatever is flown at the moment it starts. Pure: no
// three.js and no React; the map and the overlay meet here as they do in
// lib/shipReady.
//
// setJumpShip(get) → undo   get() → { object, engines, kind?, portal?, look? } | null, where
//   `object` is the ship’s pivot (nose along −z, its parts in the units
//   they’re built at, the pivot itself scaled), `engines` the places its
//   exhaust leaves, [[x, y, z], …] in that pivot’s own frame, `kind` the ship
//   it is (its exhaust's colour and spool: lib/flight/exhaustSpec.js), and `portal`,
//   where the page draws the portal it’s leaving by, `{ t, frame }`: its
//   clock in seconds and where it shows (the Curve’s, curve/portalDraw.js’s
//   onScreen), for its crossing home to take it up; and `look`, what
//   the page lights its ship with, `{ lights, sky }`: its lights (else the
//   overlay takes those at the top of the ship’s scene) and the sky its
//   metal reflects (a picture), for the crossing to light and show the ship
//   as the page did (hyperspace3d/rideLook.js). undo() clears
//   it only while it is still the one set, so a map gone after another has
//   come takes nothing of the newer one’s.
// jumpShip() → { object, engines, portal?, look? } | null   (a getter that throws is none)

let getter = null;

export function setJumpShip(get) {
  const own = typeof get === 'function' ? get : null;
  getter = own;
  return () => {
    if (getter === own) getter = null;
  };
}

export function jumpShip() {
  try {
    return getter?.() ?? null;
  } catch {
    return null;
  }
}
