// The Emperor's holocomm chamber, as numbers: the one place the chamber is walked, lit, entered and
// framed by (./holocomm.js the room, ./palpatineRules.js the call, ./shipPlan.js its place in the
// hull, ./shipWalk.js its door, and their tests). Pure: no three.js. Metres in the chamber's own
// frame, which is the Blender export's (public/models/imperial/interior/holocomm-chamber.glb, glTF +y up): its
// door in the west wall (−x), the HoloNet dais east of the middle, the entry landing at y 0, the
// recessed pit at y −0.9, the ceiling's peak at y +5.9; the inner faces of its walls at ±6.
//
//   MODELS: the three files the chamber and its call load (the room, the Emperor, Vader's clips)
//   HOLOCOMM_ROOM: { size: [w, h, d], sink }   its box in the ship's plan: wall to wall, pit to peak;
//     `sink`: how far its lowest floor lies under its origin (the landing)
//   ANCHORS: the export's named empties, as it has them (holocomm.js reads the file's own and falls
//     back to these): door_in, emitter_mount, kneel_mark { at, yaw }, cam_wide and cam_kneel
//     { at, look }. yaw as the tour counts it (0 looks to −z; forward is (−sin yaw, −cos yaw)), so
//     the kneel mark's −π/2 faces +x, the dais; `look` a camera anchor's way (its local −y: Blender's
//     camera axis on an exported empty)
//   aimOf(cam) → [x, y, z]   where a camera anchor's look passes over the dais's middle
//   DOOR: { plane, half, height, travel, edge, leaves }   the vestibule's sliding pair (its leaves the
//     export's VestibulePanel_* nodes, slid along z), its plane, clear opening and walked apron
//   LANDING, STAIR, PIT, DAIS, ALCOVE: the floor's parts: the landing's edge, the five risers' run
//     (0.18 m rise, 0.34 m tread) and width, the pit's floor, the dais's keep-out round its middle
//     (its plinth's 1.66 m radius and a margin), the Meditation Sphere's alcove on the landing
//   BOUNDS: [left, right, front, rear]   the walked floor's box (inside the walls, the door's apron
//     apart); CORNER: how far out the corners' pilasters begin
//   floorY(x, z) → y   the walked floor's height: 0 on the landing, a smooth ramp down the stair,
//     −0.9 in the pit (a walker's eye follows it)
//   walkable(x, z) → bool   on the landing, the stair or the pit; never over the landing's 0.9 m
//     ledge, onto the stair's sides, into the dais, the alcove or the walls
//   inPit(x, z) → bool   on the pit's floor
//   HOLOCOMM_FIXTURES: the lamps' rows (./deckLamps.js): cool light off the wall slits and the
//     stair's strips, the emitter's bounce off the dais, a rim in the alcove; no ambient and no
//     hemisphere light. The Emperor's own spot is the hologram's (./palpatineHolo.js), a row of its
//     own: HOLO_SPOT

export const MODELS = Object.freeze({
  room: 'models/imperial/interior/holocomm-chamber.glb',
  emperor: 'models/imperial/interior/palpatine-holocomm.glb',
  kneel: 'models/imperial/interior/vader-holocomm-anims.glb',
});

export const HOLOCOMM_ROOM = Object.freeze({ size: Object.freeze([12, 6.8, 12]), sink: 0.9 });

const v3 = (x, y, z) => Object.freeze([x, y, z]);
export const ANCHORS = Object.freeze({
  door_in: v3(-5.2, 0, 0),
  emitter_mount: v3(1.2, -0.58, 0),
  kneel_mark: Object.freeze({ at: v3(-0.8, -0.9, 0), yaw: -Math.PI / 2 }),
  cam_wide: Object.freeze({ at: v3(-4.85, 2.05, 1.65), look: v3(0.92, -0.27, -0.285) }),
  cam_kneel: Object.freeze({ at: v3(-2.15, -0.05, 0.68), look: v3(0.904, 0.384, -0.186) }),
});
export function aimOf({ at, look }) {
  const t = (ANCHORS.emitter_mount[0] - at[0]) / look[0];
  return at.map((v, i) => v + look[i] * t);
}

// The vestibule's two leaves meet on the door's middle line at x −6.76 and slide 0.78 m each along
// the wall; the walked floor runs on to the plane while they stand open.
export const DOOR = Object.freeze({ plane: -6.76, half: 0.78, height: 2.66, travel: 0.78, edge: 1.41, leaves: 'VestibulePanel_' });

export const LANDING = Object.freeze({ y: 0, edge: -3.35 });
export const STAIR = Object.freeze({ top: -3.45, foot: -1.9, width: 1.3, rise: 0.18, tread: 0.34, risers: 5, sides: 1.7 });
export const PIT = Object.freeze({ y: -0.9, from: -3.05 });
export const DAIS = Object.freeze({ at: Object.freeze([1.2, 0]), radius: 1.66, clearance: 0.22 });
export const ALCOVE = Object.freeze({ x: -3.05, z: -1.95 });
// (a walker's shoulder off the walls' ribs, which stand 0.41 m proud of them, and out of the corners'
// pilasters, which fill each corner from 4.89 m out)
export const BOUNDS = Object.freeze([-5.35, 5.35, -5.35, 5.35]);
export const CORNER = 4.65;

const clamp01 = (t) => Math.max(0, Math.min(1, t));
export function floorY(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
  if (x <= STAIR.top) return LANDING.y;
  if (x >= STAIR.foot || Math.abs(z) > STAIR.width) return PIT.y;
  // (the treads' noses joined: one even slope a walker's eye rides, no step to jolt it)
  return LANDING.y + (PIT.y - LANDING.y) * clamp01((x - STAIR.top) / (STAIR.foot - STAIR.top));
}
export const inPit = (x, z) => x >= STAIR.foot || (x >= PIT.from && Math.abs(z) >= STAIR.sides);
export const clearOfDais = (x, z) => Math.hypot(x - DAIS.at[0], z - DAIS.at[1]) >= DAIS.radius + DAIS.clearance;

export function walkable(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const [left, right, front, rear] = BOUNDS;
  if (x < left || x > right || z < front || z > rear) return false;
  if (Math.abs(x) > CORNER && Math.abs(z) > CORNER) return false;
  // the landing, less the Meditation Sphere's alcove on its north side
  if (x <= LANDING.edge) return !(x <= ALCOVE.x && z <= ALCOVE.z);
  // the stair, between its handrails
  if (x < STAIR.foot && Math.abs(z) <= STAIR.width) return true;
  // the pit, clear of the dais
  if (inPit(x, z)) return clearOfDais(x, z);
  // (the landing's ledge and the stair's sides: a drop of 0.9 m, never walked)
  return false;
}

// (linear RGB: a cool slate-blue off the slits, a little warmer on the obsidian, the emitter's ice blue)
const SLIT = Object.freeze([0.36, 0.56, 0.86]);
const RIM = Object.freeze([0.5, 0.62, 0.84]);
const EMIT = Object.freeze([0.42, 0.7, 1]);
// a lamp at a wall slit or a pair of them, standing off the ribs so it grazes them and throws no hot spot
const slit = (id, x, z, power, reach = 8.5) => Object.freeze({ id, kind: 'glow', at: [x, 2.15, z], size: [0.06, 2.35], colour: SLIT, power, reach });
export const HOLOCOMM_FIXTURES = Object.freeze([
  // the east wall's two pairs of slits, behind the dais
  slit('slit-east-north', 4.6, -2.1, 12, 9),
  slit('slit-east-south', 4.6, 2.1, 12, 9),
  // the north and south walls' slits, over the pit and over the stair
  ...[-1, 1].flatMap((s) => {
    const side = s < 0 ? 'north' : 'south';
    return [slit(`slit-${side}-east`, 2.1, s * 4.6, 11.5, 9), slit(`slit-${side}-west`, -2.1, s * 4.6, 10, 9)];
  }),
  // the west wall's slits either side of the door, over the landing
  slit('slit-west-north', -5.2, -2.9, 5, 6),
  slit('slit-west-south', -5.2, 2.9, 5, 6),
  // the strips on the stair's edges: over the risers, and behind the one who kneels, on his back and shoulders
  ...[-1, 1].map((s) => Object.freeze({ id: `stair-${s < 0 ? 'north' : 'south'}`, kind: 'glow', at: [-2.3, -0.1, s * 1.35], size: [1.3, 0.02], colour: SLIT, power: 3.2, reach: 4 })),
  // the dais's emitter, bouncing up off its plinth: the rim on the one who kneels to it
  Object.freeze({ id: 'emitter-bounce', kind: 'glow', at: [1.2, -0.05, 0], size: [0.88, 0.88], colour: EMIT, power: 7, reach: 6 }),
  // a rim under the alcove's canopy, on the Meditation Sphere's obsidian
  Object.freeze({ id: 'alcove-rim', kind: 'glow', at: [-3.6, 3.3, -3.0], size: [0.3, 0.04], colour: RIM, power: 6, reach: 4.5 }),
]);
// the Emperor's spot: made by the hologram (./palpatineHolo.js), dark until a call
export const HOLO_SPOT = 'holocomm-spot';
