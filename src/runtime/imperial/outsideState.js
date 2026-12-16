// What is outside the ship, as its windows show it: the sun's direction and
// the world the ship stands off, in the ship's own frame (bow −z, up +y).
// Whoever opens the decks says where the ship is with `setOutside` (the
// galaxy by the system boarded in, the map's flight by what lies round the
// hull); the rooms' windows and their sunlight read `outsideNow()`, so the
// glass shows what is really there. Until it is told, the ship stands where
// the tour has always put it: in orbit off a blue, clouded world.
//
//   STANDING: the tour's own orbit (pure data)
//   outsideNow() → { sun: [x, y, z], world: { dir: [x, y, z], radius, sea, cloud, air } | null }
//     sun and dir are unit vectors toward each; radius is the world's angular
//     radius seen from the ship (the sine of it); colours are linear RGB
//   setOutside(outside | null)   a partial is laid over STANDING; a world of null is open space
//   normal(v) → the unit vector (pure)
//   outsideOf({ ship: { at, yaw }, body: { r }, sun, swatch, air }) → an outside for setOutside (pure)
//     a system as the galaxy keeps it: its world of radius r at the origin,
//     the ship at `at` turned by `yaw` about +y (both in the system's units),
//     the way to its sun, the world's overall colour and its air's ('#rrggbb').
//     The world is then where it truly lies from the ship, at its true angular size.

export const normal = ([x, y, z]) => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

export const STANDING = Object.freeze({
  sun: Object.freeze(normal([-9, 6, -30])),
  world: Object.freeze({
    dir: Object.freeze(normal([0.31, -0.706, -1])),
    radius: 0.605,
    sea: Object.freeze([0.02, 0.065, 0.16]),
    cloud: Object.freeze([0.8, 0.91, 1]),
    air: Object.freeze([0.25, 0.53, 1]),
  }),
});

let given = null;

export function outsideNow() {
  return given ?? STANDING;
}

export function setOutside(outside) {
  if (!outside) {
    given = null;
    return;
  }
  const world = outside.world === null ? null : { ...STANDING.world, ...outside.world, dir: normal(outside.world?.dir ?? STANDING.world.dir) };
  given = { sun: normal(outside.sun ?? STANDING.sun), world };  // (a new object each time it is told: a room that reads it each frame sees that it changed)
}

const linear = (hex) => {
  const n = parseInt(String(hex).replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => (c / 255) ** 2.2);
};
// a direction of the system's frame in the ship's: the ship's yaw undone
const aboard = ([x, y, z], yaw) => {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [x * c - z * s, y, x * s + z * c];
};

export function outsideOf({ ship, body, sun, swatch, air } = {}) {
  const yaw = ship?.yaw ?? 0;
  const out = { sun: sun ? normal(aboard(sun, yaw)) : STANDING.sun, world: null };
  const at = ship?.at;
  const far = at ? Math.hypot(...at) : 0;
  if (!body?.r || !(far > body.r)) return out;
  const ground = swatch ? linear(swatch) : STANDING.world.sea;
  out.world = {
    dir: normal(aboard([-at[0], -at[1], -at[2]], yaw)),
    radius: body.r / far,
    // (the world's own colour in its shade and its lit bands; its air at the limb)
    sea: ground.map((c) => c * 0.55),
    cloud: ground.map((c) => Math.min(1, c * 1.5 + 0.08)),
    air: air ? linear(air) : STANDING.world.air,
  };
  return out;
}
