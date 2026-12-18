// How a ship comes apart by its parts, as plain rules.
// A part (a wing, panel, foil, engine, turret, dish or shield dome: the rows of lib/combat/shipParts.js
// that carry `break: { root, seam, mass, collider }`) breaks off at its root when its system is already
// out and it is hit again, or when a crash puts more than its breaking energy through it.
// Each piece leaves as a body with the ship's own way at that point (its spin's lever arm included) plus a push
// worked out from the blow: a share of its energy (joules) turned into the piece's motion, falling off with the
// piece's distance from where the ship was hit, the push away from that point (along its seam when no point is
// known). Speeds are m/s; `ship.perMetre` turns them into the caller's units (MAP_METRE on the map).
// A ship's mass is its hull's (`hullMass`, kg, from its length), and each part's share is the model's own
// (lib/combat/shipPartsMass.js: plating by surface, contents by room); what a piece takes away the ship loses
// (`apart`), so a second wing still recoils from what is left. A break is seeded (`seeded`): the same kill
// comes apart the same way in every test and for every visitor.
// The ship that lost it flies without it: less thrust for a bell gone, a slower turn and a pull to one
// side for a wing gone.
// A hull that dies with energy to spare breaks in two at its seam; otherwise it dies whole and burning.
// Momentum is kept: what a piece takes away, the ship gives up (`recoil`).
// The design is docs/superpowers/specs/2026-12-15-space-combat-crash-and-destruction-design.md section 2.
// The callers hand in the parts row and do the frames: nothing here knows a model.

// energy: the crash energy (game units) that breaks a part of share one; push: the most a piece is thrown (m/s);
// tumble: its most turn (rad/s); split: the blow past the hull's (as a share of it) that splits the hull;
// kinetic: the share of a blow's energy that goes into the pieces' motion (the rest is heat and light);
// joules: a blow's energy for each point of damage (a bolt that takes one point off a hull carries 200 kJ);
// areal: a hull's kg for each square metre of its length (hullMass); most: bodies a break
export const BREAKUP = Object.freeze({ energy: 600, least: 0.02, pushMost: 60, tumble: 3, split: 1.5, kinetic: 0.1, joules: 2e5, areal: 60, most: 8, wingTurn: 0.6, wingRoll: 0.5, rollPull: 0.35 });

/** A hull's mass in kg from its length in metres: a shell, so its plating goes as its surface (the length
 * squared), thickening past 40 m (an X-wing 10.8 t against the 10 t published, a TIE 3.1 t, the Falcon 72 t). */
export const hullMass = (metres) => BREAKUP.areal * metres * metres * Math.max(1, metres / 40);

/** A blow's energy in joules from the damage it did. */
export const blowEnergy = (damage) => Math.max(0, damage) * BREAKUP.joules;

/** The same draws from the same seed (mulberry32): a break plays the same way for every visitor. */
export function seeded(seed) {
  let a = (Math.round(Number(seed) || 0) ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LIFTING = new Set(['wing', 'panel', 'foil']);

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const share = (part) => Math.max(BREAKUP.least, part.break.mass);
const middle = (box, k) => (box[k] + box[k + 3]) / 2;
const side = (x) => (Math.abs(x) <= 1e-6 ? 0 : Math.sign(x));

/** The parts of `row` that can break off, in the row's order. */
export function breakables(row) {
  return (row?.parts ?? []).filter((p) => p.break);
}

/** The crash energy that breaks a part off; Infinity for a part that never breaks. */
export function breakEnergy(part) {
  if (!part?.break) return Infinity;
  return BREAKUP.energy * Math.sqrt(share(part));
}

/** What a ship has lost: the ids of its parts, in the order they went. */
export const createWreck = () => ({ gone: [] });

/** Whether this blow or crash takes the part off. Does not change the wreck. */
export function breaks(wreck, part, { out = false, energy = 0 } = {}) {
  if (!part?.break || wreck.gone.includes(part.id)) return false;
  return out || energy >= breakEnergy(part);
}

/** Marks the part as gone (changes the wreck), once. */
export function lose(wreck, part) {
  if (!wreck.gone.includes(part.id)) wreck.gone.push(part.id);
  return wreck;
}

/**
 * How fast a piece of `mass` kg is thrown (m/s) by a blow of `energy` joules, `reach` its distance from where
 * the ship was hit over the ship's length: its share of the blow's motion, `kinetic`, falling off as
 * 1 / (1 + 4 reach²), all of it its own (½ m v² = E), never past `pushMost`.
 */
export function pushOf(energy, mass, reach = 0) {
  if (!(mass > 0) || !(energy > 0)) return 0;
  const e = (BREAKUP.kinetic * energy) / (1 + 4 * reach * reach);
  return Math.min(BREAKUP.pushMost, Math.sqrt((2 * e) / mass));
}

/**
 * The body a part leaves as: where it is, its way, its turn, its mass (the ship's units: kg from hullMass) and its
 * collider in the caller's units. `energy` is the blow's, in joules; `from` where it struck (the hull's unit
 * frame), so the piece is pushed away from it.
 */
export function pieceOf(part, ship, { energy = 0, from = null, rand = Math.random } = {}) {
  if (!part?.break) return null;
  const b = part.break;
  const spin0 = ship.spin ?? [0, 0, 0];
  const pos = ship.at(b.collider.at);
  const mass = ship.mass * share(part);
  const away = from ? sub(b.collider.at, from) : null;
  const reach = away ? length(away) : 0;
  const seam = away && reach > 1e-6 ? ship.way(scale(away, 1 / reach)) : ship.way(b.seam);
  const push = pushOf(energy, mass, reach) * (ship.perMetre ?? 1);
  const arm = sub(pos, ship.at([0, 0, 0]));
  const vel = add(add(ship.vel, cross(spin0, arm)), scale(seam, push));
  let axis = cross(seam, [0, 1, 0]);
  if (length(axis) < 1e-6) axis = cross(seam, [1, 0, 0]);
  axis = scale(axis, 1 / length(axis));
  const spin = add(spin0, scale(axis, BREAKUP.tumble * (2 * rand() - 1)));
  const collider = { shape: b.collider.shape, size: b.collider.size.map((v) => v * ship.metres) };
  return { id: part.id, kind: part.kind, pos, vel, spin, mass, collider };
}

/**
 * The change to the ship's velocity that keeps momentum as the piece leaves. The piece's way holds the spin's
 * lever arm, so that part is kept too: m·v_piece + (M − m)·(v + recoil) = M·v.
 */
export function recoil(piece, ship) {
  const rest = ship.mass - piece.mass;
  if (!(rest > 0)) return [0, 0, 0];
  return scale(sub(piece.vel, ship.vel), -piece.mass / rest);
}

/** The ship once the piece has gone (changes nothing): its mass less the piece's, its way kept in momentum. */
export function apart(ship, piece) {
  return { ...ship, mass: ship.mass - piece.mass, vel: add(ship.vel, recoil(piece, ship)) };
}

/** What a ship that has lost parts can still do: thrust and turn and roll as shares, and the roll's pull. */
export function flownWithout(row, wreck) {
  const parts = row?.parts ?? [];
  const gone = new Set(wreck?.gone ?? []);
  const engines = parts.filter((p) => p.kind === 'engine');
  const thrust = engines.length ? engines.filter((p) => !gone.has(p.id)).length / engines.length : 1;
  const lifting = parts.filter((p) => LIFTING.has(p.kind));
  const lost = lifting.some((p) => gone.has(p.id));
  const sum = (list) => list.reduce((s, p) => s + side(middle(p.box, 0)), 0);
  const pull = lost ? BREAKUP.rollPull * clamp(sum(lifting.filter((p) => !gone.has(p.id))) - sum(lifting), -1, 1) : 0;
  return { thrust, turn: lost ? BREAKUP.wingTurn : 1, roll: lost ? BREAKUP.wingRoll : 1, pull: pull || 0 };
}

/** How a ship dies: 'split' in two at its seam with energy to spare, else 'burn'. */
export function death(hull, blow) {
  if (!Number.isFinite(hull) || !Number.isFinite(blow)) return 'burn';
  return blow >= hull * (1 + BREAKUP.split) ? 'split' : 'burn';
}

/** The two bodies a hull breaks into at its seam (the body's middle along z), with their mass shares. */
export function halves(row, wreck = { gone: [] }) {
  const body = row.parts.find((p) => p.kind === 'body');
  const seam = middle(body.box, 2);
  const parts = breakables(row);
  const bodyShare = Math.max(0, 1 - parts.reduce((s, p) => s + share(p), 0));
  const kept = parts.filter((p) => !wreck.gone.includes(p.id));
  const massOf = (fore) => bodyShare / 2 + kept.filter((p) => (middle(p.box, 2) >= seam) === fore).reduce((s, p) => s + share(p), 0);
  const fore = [...body.box.slice(0, 2), seam, ...body.box.slice(3)];
  const aft = [...body.box.slice(0, 5), seam];
  return [{ id: 'fore', box: fore, mass: massOf(true) }, { id: 'aft', box: aft, mass: massOf(false) }];
}

/**
 * The parts a ship throws off as it dies: every breakable part when it splits, else each with an even chance and
 * at least one (a ship that burns still loses something); never more than `most`, in the row's order.
 */
export function shed(row, { death: how = 'burn', rand = Math.random, most = BREAKUP.most } = {}) {
  const parts = breakables(row);
  if (!parts.length) return [];
  let out = how === 'split' ? parts : parts.filter(() => rand() < 0.5);
  if (!out.length) out = [parts[Math.min(parts.length - 1, Math.floor(rand() * parts.length))]];
  return out.slice(0, Math.max(0, most));
}

/**
 * A ship's whole break, the one call a scene makes: how it dies (`death`, from its hull and the killing blow, in
 * damage), the parts it sheds and, on a split, its two halves, never more than `most` bodies (the halves first),
 * each pushed by the blow's energy away from `from`; the ship's mass and way carried down piece by piece.
 * `seed` makes it play the same every time. `kind` 'fore' or 'aft' for a half (lib/three/fx/wreckagePlan.js).
 *   → { how, pieces, ship } (ship: what is left: its mass and way)
 */
export function breakOf(row, ship, { hull = 1, blow = 1, from = null, seed = 0, most = BREAKUP.most } = {}) {
  const rand = seeded(seed);
  const how = death(hull, blow);
  const energy = blowEnergy(blow);
  const pieces = [];
  let left = ship;
  if (how === 'split') {
    for (const h of halves(row)) {
      const at = [0, 1, 2].map((k) => middle(h.box, k));
      const half = { id: h.id, kind: h.id, break: { root: at, seam: [0, 0, h.id === 'fore' ? 1 : -1], mass: h.mass, collider: { shape: 'cuboid', at, size: [0, 1, 2].map((k) => h.box[k + 3] - h.box[k]) } } };
      pieces.push(half);
    }
  }
  const parts = how === 'split' ? [] : shed(row, { death: how, rand, most: most - pieces.length });
  const out = [];
  for (const part of [...pieces, ...parts].slice(0, most)) {
    // a half's share is of the whole ship; a part's, of the whole ship too: both against the ship's first mass
    const piece = pieceOf(part, { ...left, mass: ship.mass }, { energy, from, rand });
    out.push(piece);
    left = apart(left, piece);
  }
  return { how, pieces: out, ship: left };
}
