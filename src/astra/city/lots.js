// A block cut into lots: two rows back to back, each row its frontage split at
// hashed widths. The split is exact (the widths sum to the frontage) and no lot
// is narrower than a fixed share of the mean (proofs/Proofs/CityLots.lean).
import { hash, unit } from './hash.js';

// How uneven a row's lots are: each weighs 1 ± JITTER before the row is scaled
// to its frontage.
export const JITTER = 0.35;

// The lots along a frontage of `length` metres at a mean width of `mean`:
// their count and a function from index to width.
export function frontage(length, mean, ...address) {
  const n = Math.max(1, Math.round(length / mean));
  const weight = (k) => 1 + JITTER * (2 * unit(...address, k) - 1);
  let sum = 0;
  for (let k = 0; k < n; k++) sum += weight(k);
  return { n, width: (k) => length * weight(k) / sum, least: length * (1 - JITTER) / (n * (1 + JITTER)) };
}

// The lot a point (u, v) of a block (w by d metres) is in: its row, its index,
// its rectangle in the block, the point within it and an address of its own.
// `law.depth` is the least depth a row needs; a shallower block is one row.
export function lotAt(u, v, w, d, law, ...block) {
  const rows = d >= 2 * law.depth ? 2 : 1, row = rows === 2 && v >= d / 2 ? 1 : 0;
  const y0 = row * d / rows, depth = d / rows;
  const f = frontage(w, law.lot, ...block, row);
  let x0 = 0, k = 0;
  for (; k < f.n - 1; k++) { const next = x0 + f.width(k); if (u < next) break; x0 = next; }
  const width = k === f.n - 1 ? w - x0 : f.width(k);
  // The row's street side is v = 0 for row 0 and v = d for row 1 (or both, when
  // there is one row): `back` is how far the point is from it.
  const back = row === 0 ? v : d - v;
  return { row, index: k, x0, y0, width, depth, x: u - x0, y: v - y0, back, rows, id: hash(...block, row, k) };
}
