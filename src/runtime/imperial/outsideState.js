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
  given = { sun: normal(outside.sun ?? STANDING.sun), world };
}
