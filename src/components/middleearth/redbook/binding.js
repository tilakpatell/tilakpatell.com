// How the Red Book is bound, pure: the numbers its 3D (./book3d.js) is
// drawn from, so they are tested here and proved in proofs/Proofs/Binding.lean.
//
// - The text block is one thickness, shared between the halves as the book
//   is read: shut, or at the first page, nearly all of it lies on the right;
//   at the last, on the left. Neither side is ever thinner than the endpaper
//   and its first leaf (`split`).
// - Each page curves down into the gutter as a real one does where it is
//   sewn: flat from `g` out, and falling as the square toward the spine to
//   `dip` under the face (`gutter`), with no kink where the curve meets the flat.
// - Both pages meet at one height in the gutter, the block’s middle, so
//   nothing that stands across the gutter steps there; each half’s share of
//   the block shows as its page rising (or falling) from the gutter to its
//   fore edge by its thickness less half the block (`rise`). The two rises
//   are always equal and opposite, and over a page’s width a rise gives
//   the half its thickness at the fore edge.
//
//   split(f, { total, least }) → [left, right], each half’s thickness, m
//   gutter(x, { dip, g }) → how far under the face the page lies at x from the spine, m
//   rise(t, { total }) → how far a half’s page rises from the gutter to its fore edge, m
//   through(page, last) → 0…1, how far into the book a place is

export const BLOCK = 0.03; // the whole text block, m
export const LEAST = 0.0025; // the thinnest a side ever is: an endpaper and a leaf
export const DIP = 0.0032; // how far the page falls into the gutter
export const GUTTER = 0.03; // how far out from the spine it starts to

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export function split(f, { total = BLOCK, least = LEAST } = {}) {
  const left = least + (total - 2 * least) * clamp(f);
  return [left, total - left];
}

export function gutter(x, { dip = DIP, g = GUTTER } = {}) {
  const a = Math.abs(x);
  if (a >= g) return 0;
  const k = 1 - a / g;
  return dip * k * k;
}

export function rise(t, { total = BLOCK } = {}) {
  return t - total / 2;
}

export function through(page, last) {
  return last > 0 ? clamp(page / last) : 0;
}
