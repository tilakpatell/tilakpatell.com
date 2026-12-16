// A block's buildings, whole: what `cityAt` answers a point at a time, listed a
// block at a time, so a ray can meet true boxes and a table of them can be
// handed to the shader. Held to `cityAt` by the tests: a point in a listed
// lot's tier is under that roof, and nowhere else is there one.
import { OPEN_BLOCKS, WHOLE_BLOCKS, lotStands } from './city.js';
import { hash, unit } from './hash.js';
import { frontage } from './lots.js';
import { buildingOn, massOf } from './massing.js';
import { plantOf, plantTop } from './roofs.js';
import { blockRect } from './streets.js';

// The block (bi, bj) of a built district: its rectangle in the grid's own axes
// (metres from the district's centre, turned by the pattern's angle), whether
// it is open, and its lots, each `{ x0, y0, width, depth, height, tiers, plant,
// id }` in the block's own corner-origin frame (`plant`: roofs.js's boxes on
// its roof). A lot whose middle is on an arterial or over the district's border
// is not listed: it does not stand.
export function blockOf(district, bi, bj, g, ground) {
  const rise = g.profile.rise ?? 1, c = Math.cos(district.pattern.angle), sn = Math.sin(district.pattern.angle);
  const law = district.law, rect = blockRect(district.pattern, bi, bj);
  const sort = unit(district.id, bi, bj, 61);
  // The block's own solid under the surface stands when its middle does.
  const cp = rect.p + rect.w / 2, cq = rect.q + rect.d / 2, base = lotStands(district, g, cp * c - cq * sn, cp * sn + cq * c, ground) > 0;
  if (sort < OPEN_BLOCKS) return { ...rect, open: sort < OPEN_BLOCKS * 0.6 ? 'park' : 'square', lots: [], top: 0, base };
  const lots = [];
  const add = (x0, y0, width, depth, id) => {
    const mp = rect.p + x0 + width / 2, mq = rect.q + y0 + depth / 2;
    const ceiling = lotStands(district, g, mp * c - mq * sn, mp * sn + mq * c, ground);
    if (!ceiling) return;
    const { height, storeys } = buildingOn(law, district.value, rise, width, depth, ceiling, id);
    const tiers = massOf(width, depth, height, rect.front, law, id);
    lots.push({ x0, y0, width, depth, height, storeys, tiers, plant: plantOf(width, depth, tiers, id), id });
  };
  if (sort < OPEN_BLOCKS + WHOLE_BLOCKS) add(0, 0, rect.w, rect.d, hash(district.id, bi, bj, 62));
  else {
    const rows = rect.d >= 2 * law.depth ? 2 : 1;
    for (let row = 0; row < rows; row++) {
      const f = frontage(rect.w, law.lot, district.id, bi, bj, row);
      let x0 = 0;
      for (let k = 0; k < f.n; k++) {
        const width = k === f.n - 1 ? rect.w - x0 : f.width(k);
        add(x0, row * rect.d / rows, width, rect.d / rows, hash(district.id, bi, bj, row, k));
        x0 += width;
      }
    }
  }
  // `top` is the highest thing in the block, plant and masts included: a ray above it passes over.
  return { ...rect, open: null, lots, top: lots.reduce((m, l) => Math.max(m, l.height, plantTop(l.plant)), 0), base };
}

// The tallest a district's law can raise a building: a ray above this is over
// the district and need not walk it.
export const capOf = (district, rise = 1) => Math.min(2000, Math.max(district.law.tall * 12, district.law.median * 6) * rise);
