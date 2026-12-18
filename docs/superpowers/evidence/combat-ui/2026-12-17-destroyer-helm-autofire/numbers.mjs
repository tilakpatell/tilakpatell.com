const { createServer } = await import(process.cwd() + '/node_modules/vite/dist/node/index.js');
const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const load = (p) => vite.ssrLoadModule(p);
  const { helmFor } = await load('/src/lib/capital/helm.js');
  const { hullOf, mapSpeed } = await load('/src/data/hulls.js');
  const { OPEN_SPACE, boostOf, cruiseOf, hullFlight, pulsedSpace, spawn, step } = await load('/src/components/universe/ship.js');
  const { CAMERA_FOLLOW, CHASE } = await load('/src/components/universe/flight.js');
  const { coreStats } = await load('/src/components/universe/ships/profiles.js');
  const deg = (r) => (r * 180) / Math.PI;
  const row = hullOf('destroyer');
  const core = coreStats('destroyer');
  const deep = pulsedSpace(OPEN_SPACE, core.pulse);
  const still = { ...spawn(null), x: 4e6, y: 3e5, z: -4e6, heading: 0, speed: 0 };
  const secs = (hull, input, goal) => {
    let ship = still;
    for (let i = 0; i < 30 * 900; i++) {
      ship = step(ship, { hull, tune: { core }, ...input }, 1 / 30, [], deep).ship;
      if (ship.speed >= goal * 0.98) return i / 30;
    }
    return Infinity;
  };
  const after = hullFlight('destroyer');
  const before = { ...after, drive: 1, helm: { ...after.helm, ...helmFor({ length: row.metres }) } };
  const out = {};
  for (const [name, hull, flown] of [['before', before, false], ['after', after, true]]) {
    const h = helmFor({ length: row.metres, flown });
    const cruise = cruiseOf({ core }, hull);
    const boost = boostOf({ core }, hull);
    out[name] = {
      'turnMax deg/s': +deg(h.turnMax).toFixed(3),
      'time to build the turn s': +h.timeToTurn.toFixed(3),
      'turnAccel deg/s2': +deg(h.turnAccel).toFixed(3),
      'accel m/s2 (row)': row.accel,
      'brake m/s2 (row)': row.brake,
      'drive (throttle accel and brake share)': hull.drive,
      'accel map u/s2 (row)': +mapSpeed(row.accel).toFixed(4),
      'brake map u/s2 (row)': +mapSpeed(row.brake).toFixed(4),
      'cruise map u/s': +cruise.toFixed(3),
      'boost map u/s': +boost.toFixed(3),
      '0->cruise s (98%)': +secs(hull, { throttle: 1 }, cruise).toFixed(2),
      '0->boost s (98%)': +secs(hull, { throttle: 1, boost: true }, boost).toFixed(2),
    };
  }
  console.table(out);
  console.log('CAMERA_FOLLOW', JSON.stringify(CAMERA_FOLLOW), 'CHASE', JSON.stringify(CHASE));
} finally {
  await vite.close();
}
