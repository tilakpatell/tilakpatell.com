// A world's sky as its own lane writes it, in the local frame of a place
// (+x east, +y up, −z north: src/tatooine/sky/suns.js's), turned into the
// engine's planet frame at any place on the globe, so the engine lights a
// whole planet with the very suns every other view of that world uses. The
// pole is the planet frame's +y (Astra's: latitude = asin y), longitude
// atan2(z, x).
//
// A place's local solar time runs ahead of the world's clock by its
// longitude, so one instant gives day on one side of the planet and night on
// the other, the same for every player.
//
// Pure (the sky's own function is handed in).
//
//   frameOf(up) → { up, east, north } (unit [x, y, z]; at a pole east is +x)
//   toPlanet(local, up) → [x, y, z]: a local-frame direction at the place whose radial is `up`
//   placeOf(up) → { latitudeDeg, longitudeDeg }
//   sunsAt(sunPositions, time, up) → the world's suns there: each the sky's own description with
//     `planet` added, its direction in the planet frame. sunPositions(time, { latitudeDeg }) is the
//     world's (Tatooine's src/tatooine/sky/suns.js); time { day, dayFraction, yearFraction } its clock's

export function frameOf(up) {
  const l = Math.hypot(up[0], up[1], up[2]);
  const u = [up[0] / l, up[1] / l, up[2] / l];
  // east = pole × up
  let e = [u[2], 0, -u[0]];
  const el = Math.hypot(e[0], e[1], e[2]);
  e = el < 1e-9 ? [1, 0, 0] : [e[0] / el, e[1] / el, e[2] / el];
  const n = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]];
  return { up: u, east: e, north: n };
}

export function toPlanet(local, up) {
  const { up: u, east: e, north: n } = frameOf(up);
  return [0, 1, 2].map((a) => local[0] * e[a] + local[1] * u[a] - local[2] * n[a]);
}

export function placeOf(up) {
  const { up: u } = frameOf(up);
  return { latitudeDeg: (Math.asin(Math.max(-1, Math.min(1, u[1]))) * 180) / Math.PI, longitudeDeg: (Math.atan2(u[2], u[0]) * 180) / Math.PI };
}

export function sunsAt(sunPositions, time, up) {
  const { latitudeDeg, longitudeDeg } = placeOf(up);
  const f = time.dayFraction + longitudeDeg / 360;
  const local = { ...time, dayFraction: f - Math.floor(f) };
  return sunPositions(local, { latitudeDeg }).map((s) => ({ ...s, planet: toPlanet(s.direction, up) }));
}
