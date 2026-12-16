// What stands on a roof: the plant room and lift overrun, the air handlers and
// cooling units, a stair hut on a small house, a mast on a tall tower. Real
// boxes, baked into a district's table after their lot (pack.js), so a roof has
// a silhouette against the sky and throws a shadow on itself and its street.
// Every box stands on the top tier, inside it by a ledge, from hashes of the
// lot's id alone.
import { unit } from './hash.js';

// The most boxes a roof carries, and how many a table slot holds (pack.js).
export const PLANT_MAX = 4;
export const PLANT_A_ROW = 2;
// A roof narrower than this has room for a stair hut and no more.
export const PLANT_ROOM = 9;

const SALT = 90;

// The boxes on a lot of `width` by `depth` metres with mass `tiers` (massing.js),
// each `[x0, y0, z0, x1, y1, z1]` in the lot's corner frame, z up from its ground.
export function plantOf(width, depth, tiers, id) {
  const top = tiers.at(-1);
  if (!top) return [];
  const a = width - 2 * top.inset, b = depth - 2 * top.inset, roof = top.top, least = Math.min(a, b);
  if (least < 3) return [];
  const u = (n, k = 0) => unit(id, SALT, n, k);
  const ledge = Math.min(2, 0.12 * least), x0 = top.inset + ledge, y0 = top.inset + ledge, room = [a - 2 * ledge, b - 2 * ledge];
  const out = [];
  // A box of size w by d, its corner at a share (fx, fy) of the room left round it.
  const place = (w, d, h, fx, fy) => {
    w = Math.min(w, room[0]); d = Math.min(d, room[1]);
    const px = x0 + (room[0] - w) * fx, py = y0 + (room[1] - d) * fy;
    out.push([px, py, roof, px + w, py + d, roof + h]);
  };
  if (least < PLANT_ROOM) {
    // A house's stair hut, on three roofs in five.
    if (u(0) < 0.6) place(2.4, 2.6, 2.6, u(1), u(2));
    return out;
  }
  // The plant room round the lift overrun: a sixth to a third of the roof each way, bigger and taller on a taller tower.
  const tall = Math.min(1, roof / 200);
  place(Math.min(a * (0.16 + 0.16 * u(3)), 6 + 14 * tall), Math.min(b * (0.16 + 0.16 * u(4)), 5 + 12 * tall), 2.6 + 1.4 * u(5) + 4 * tall, 0.25 + 0.5 * u(6), 0.25 + 0.5 * u(7));
  // Air handlers and cooling units: more on a bigger roof.
  const units = Math.min(PLANT_MAX - 2, Math.floor(u(8) * (1.5 + (a * b) / 500)));
  for (let k = 0; k < units; k++) place(2 + 3 * u(9, k), 1.6 + 1.6 * u(10, k), 1.4 + 1.2 * u(11, k), u(12, k), u(13, k));
  // A mast on one tall tower in three.
  if (roof > 140 && u(14) < 0.35) place(1.4, 1.4, 8 + 30 * u(15), 0.35 + 0.3 * u(16), 0.35 + 0.3 * u(17));
  return out;
}

// The highest a lot's plant reaches, or 0.
export const plantTop = (plant) => plant.reduce((m, p) => Math.max(m, p[5]), 0);
