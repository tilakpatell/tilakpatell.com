// How a ship comes apart by its parts, as plain rules.
// A part (a wing, panel, foil, engine, turret, dish or shield dome: the rows of lib/combat/shipParts.js
// that carry `break: { root, seam, mass, collider }`) breaks off at its root when its system is already
// out and it is hit again, or when a crash puts more than its breaking energy through it.
// Each piece leaves as a body with the ship's own way at that point plus a push along its seam, turning.
// The ship that lost it flies without it: less thrust for a bell gone, a slower turn and a pull to one
// side for a wing gone.
// A hull that dies with energy to spare breaks in two at its seam; otherwise it dies whole and burning.
// Momentum is kept: what a piece takes away, the ship gives up (`recoil`).
// The design is docs/superpowers/specs/2026-12-15-space-combat-crash-and-destruction-design.md section 2.
// The callers hand in the parts row and do the frames: nothing here knows a model.

export const BREAKUP = Object.freeze({ energy: 600, least: 0.02, push: 1.5, pushMost: 6, tumble: 3, split: 1.5, wingTurn: 0.6, wingRoll: 0.5, rollPull: 0.35 });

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

/** The body a part leaves as: where it is, its way, its turn, its mass and its collider in metres. */
export function pieceOf(part, ship, { energy = 0, rand = Math.random } = {}) {
  if (!part?.break) return null;
  const b = part.break;
  const spin0 = ship.spin ?? [0, 0, 0];
  const pos = ship.at(b.collider.at);
  const mass = ship.mass * share(part);
  const push = Math.min(BREAKUP.pushMost, BREAKUP.push * Math.sqrt(Math.max(0, energy) / 100));
  const seam = ship.way(b.seam);
  const arm = sub(pos, ship.at([0, 0, 0]));
  const vel = add(add(ship.vel, cross(spin0, arm)), scale(seam, push));
  let axis = cross(seam, [0, 1, 0]);
  if (length(axis) < 1e-6) axis = cross(seam, [1, 0, 0]);
  axis = scale(axis, 1 / length(axis));
  const spin = add(spin0, scale(axis, BREAKUP.tumble * (2 * rand() - 1)));
  const collider = { shape: b.collider.shape, size: b.collider.size.map((v) => v * ship.metres) };
  return { id: part.id, kind: part.kind, pos, vel, spin, mass, collider };
}

/** The change to the ship's velocity that keeps momentum as the piece leaves (the spin's part aside). */
export function recoil(piece, ship) {
  const rest = ship.mass - piece.mass;
  if (!(rest > 0)) return [0, 0, 0];
  return scale(sub(piece.vel, ship.vel), -piece.mass / rest);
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
export function shed(row, { death: how = 'burn', rand = Math.random, most = 4 } = {}) {
  const parts = breakables(row);
  if (!parts.length) return [];
  let out = how === 'split' ? parts : parts.filter(() => rand() < 0.5);
  if (!out.length) out = [parts[Math.min(parts.length - 1, Math.floor(rand() * parts.length))]];
  return out.slice(0, Math.max(0, most));
}
