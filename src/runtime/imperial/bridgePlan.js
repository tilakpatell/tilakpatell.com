// The Imperial-II bridge’s plan, as numbers: the one place every part of the bridge reads its
// geometry and its anchors from (./bridge.js the room, ./bridgeArch.js its hero architecture,
// ./capital/holoRules.js the tactical plot, and their tests). The bridge is the films’ command
// bridge alone: the Emperor’s holocomm is a chamber of its own (./holocommPlan.js).
// Pure: no three.js. Metres in the room’s own frame: x starboard, z aft, the command deck
// at y 0, the crew pits’ floor at y −1.7, the viewports on a circle of 9 m about the origin,
// forward of z 0.
//
//   BRIDGE_AT: the deck’s origin in the hull’s frame;  CLEAR: the room’s z aft of which the hull is
//     not drawn;  BRIDGE_ROOM: { size: [w, h, d], z } its box in the ship’s plan (./shipPlan.js)
//   PLAN: { walk, pit: { inner, outer, fore, aft, floor }, outline, hull, bounds, repeater, piett, plot }
//     outline: one pit’s rim on the starboard side ([|x|, z], the port pit its mirror)
//   VIEWPORTS: { radius, step, bays, sill, header, taper, middle, glass, struts: { radius, slope, foot, head } }
//     the nine bays;  PIT_WALL: { depth } how far the pits' wall consoles stand in from the outline
//   REPEATER, ENTRANCE: the lectern at the head of the walk and the aft double door
//   PIETT_POST: where the admiral stands at the glass;  BRIDGE_CREW: the watch’s posts
//   PLOT_TABLE: the tactical holotable’s place, radius and clearance (the plot’s own numbers are
//     ./capital/holoRules.js’s)
//   pitEdge(|x|) → the pit’s forward rim, z;  inPit(x, z);  bridgeFloor(x, z): the room’s walked
//     floor, less the repeater’s foot;  toSegment(p, a, b): a point’s distance from a segment
export const BRIDGE_AT = Object.freeze([0, 285, 498.5]);
export const CLEAR = -3.6;
// (the bridge runs from its windows at −12 to its door at +9.5 of its own origin)
export const BRIDGE_ROOM = Object.freeze({ size: Object.freeze([24, 4.3, 21.5]), z: -1.25 });

export const REPEATER = Object.freeze({ x: 0.74, z: -6.55, width: 0.62, top: 1.32 });
// The main entrance, aft: a double door whose leaves meet on the centre line at its plane (z 9.09,
// the face of the aft wall behind them) and slide apart 1.5 m each into the cabinets’ pockets. Its
// clear opening: half its width, its height.
export const ENTRANCE = Object.freeze({ plane: 9.09, travel: 1.5, half: 1.43, height: 3.12 });
export const PIETT_POST = Object.freeze({ x: -1.6, z: -6.9, radius: 0.3 });
export const PLOT_TABLE = Object.freeze({ at: Object.freeze([2.55, 0, -6.0]), radius: 0.7, clearance: 0.22 });

// The bridge’s watch (./deckCrew.js): one walking the command walk, one in each pit behind its
// consoles, a trooper each side of the door.
export const BRIDGE_CREW = Object.freeze([
  // (the walk's watch turns about at z 3.6, short of the Command walk's eye at z 5.48: he never walks
  // through whoever stands there)
  Object.freeze({ id: 'watch-walk', kind: 'officer', at: Object.freeze([0.52, 3.6]), beat: Object.freeze([Object.freeze([0.52, 3.6]), Object.freeze([0.52, -2.6])]) }),
  Object.freeze({ id: 'pit-port', kind: 'officer', at: Object.freeze([-4.7, 2.4]), y: -1.7, yaw: -Math.PI / 2 }),
  Object.freeze({ id: 'pit-starboard', kind: 'officer', at: Object.freeze([4.7, -0.4]), y: -1.7, yaw: Math.PI / 2 }),
  Object.freeze({ id: 'door-port', kind: 'trooper', at: Object.freeze([-2.4, 7.6]), yaw: 0 }),
  Object.freeze({ id: 'door-starboard', kind: 'trooper', at: Object.freeze([2.4, 7.6]), yaw: 0 }),
]);

export const PLAN = Object.freeze({
  walk: 1.06,
  pit: Object.freeze({ inner: 1.2, outer: 5.4, fore: -4.8, aft: 6.5, floor: -1.7 }),
  outline: Object.freeze([[1.2, -4.8], [3.9, -3.5], [5.4, -1.7], [5.4, 6.5], [1.2, 6.5]].map((p) => Object.freeze(p))),
  hull: 7.91,
  bounds: Object.freeze([-7.67, 7.67, -7.86, 8.05]),
  // (the repeater’s foot: half its width and 0.2 m, by 0.42 m fore and aft)
  repeater: Object.freeze({ at: Object.freeze([REPEATER.x, REPEATER.z]), half: Object.freeze([REPEATER.width / 2 + 0.2, 0.42]) }),
  piett: Object.freeze({ at: Object.freeze([PIETT_POST.x, PIETT_POST.z]), radius: PIETT_POST.radius }),
  plot: Object.freeze({ at: Object.freeze([PLOT_TABLE.at[0], PLOT_TABLE.at[2]]), radius: PLOT_TABLE.radius }),
});

// The viewports: nine bays 16° apart on a circle of 9 m, their glass from the sill to the header;
// an armoured strut on each shared edge, leaning as the bays’ trapezoids alternate. A bay’s glass is
// a trapezoid `taper` wider at one end than its middle, so the frame between two bays leans `taper`
// across the glass’s `glass` height either side of its middle (y `middle`): each strut follows that
// line (`slope` across per metre up), stands on the sill consoles’ crest (`foot`) and meets the header’s
// underside (`head`), its back far enough in from both bays’ frames to touch neither (`radius`).
export const VIEWPORTS = Object.freeze({
  radius: 9, step: (Math.PI * 16) / 180, bays: 9, sill: 0.86, header: 3.68,
  taper: 0.44, middle: 2.26, glass: 2.26,
  struts: Object.freeze({ radius: 8.745, slope: 0.88 / 2.26, foot: 1.04, head: 3.62 }),
});
// The crew pits’ walls: consoles stand `depth` in from every wall of the outline, from the deck’s lip
// to the pit’s floor; where two walls meet, each wall’s run stops short of the other’s face.
export const PIT_WALL = Object.freeze({ depth: 0.27 });

export const pitEdge = (ax) => (ax < 3.9 ? -4.8 + (ax - 1.2) * (1.3 / 2.7) : -3.5 + (ax - 3.9) * 1.2);
export function inPit(x, z) {
  const ax = Math.abs(x);
  return ax >= PLAN.pit.inner && ax <= PLAN.pit.outer && z <= PLAN.pit.aft && z >= pitEdge(ax);
}

// the room’s walked floor, and its repeater’s foot
export function bridgeFloor(x, z) {
  const ax = Math.abs(x);
  if (Math.hypot(ax, Math.min(0, z)) > PLAN.hull || ax > PLAN.bounds[1] || z > PLAN.bounds[3]) return false;
  const { at, half } = PLAN.repeater;
  if (Math.abs(x - at[0]) < half[0] && Math.abs(z - at[1]) < half[1]) return false;
  if (ax < PLAN.walk || z > 6.66 || ax > 5.56) return true;
  return z < pitEdge(ax) - 0.28;
}

export function toSegment(px, pz, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}

