// The sun's shadow as two squares, a near one and a far one (cascades), as rules: where each
// begins and ends ahead of the lens, the sphere that holds its slice of the view, what a texel of
// it is on the ground, and the filter that gives its edge the same softness on every level.
//
// One square a level could not hold up on a 3,840-wide frame: 160 m each way on a 4,096 map is a
// texel of 7.8 cm, fifty of the frame's pixels where the walker stands, and its edge was blurred a
// number of texels, so Low's was 84 cm soft where Ultra's was 31. Here the near square holds the
// first SPLIT metres of the view (a texel of 0.9 cm on Ultra, 7 cm on Low) and the far one the
// rest, out to the same reach on every level; the edge is PENUMBRA metres on each, never a count
// of texels, so a weaker chip gets coarser texels under the same edge, and nothing left out.
//
// The softness is a photograph's: the sun is 0.53° across, so an edge thrown d metres is
// 0.0093 × d wide: 3 cm from a walker's shoulder at noon, 9 cm from their head with the sun 11°
// up, 9 cm from a hull ten metres over the ground. PENUMBRA is the half of 10 cm.
//
//   PENUMBRA → m: half the width of a shadow's soft edge, on every level
//   CASCADE → { split, far, fade, back }: m ahead of the lens the near square ends and the far one
//     does, the share of each that blends into the next, and how far toward the sun a caster may
//     stand outside them
//   TAPS → { <map size>: the filter's samples a pixel }
//   sliceSphere({ near, far, fov, aspect }) → { centre, radius }: the sphere round a slice of a
//     lens's view (m ahead of the lens, m), the same whichever way the lens turns
//   insetOf(disc, size) → the share of a square's tile left unused at each side, so the filter
//     never reads the tile beside it
//   texelOf(radius, size, inset) → m a texel
//   discOf(penumbra, texel) → texels: the filter's radius which, with the one-texel ramp the
//     hardware's own comparison gives, makes an edge `penumbra` m to each side; where the texel alone is wider than that (a far
//     square's), FLOOR texels, so its stair is still smoothed
//   edgeOf(penumbra, texel) → m: the half-width that is drawn (the penumbra, or what the texel allows)
//   reachOf(up) → m: where the far square ends, by the lens's height over the ground (a ship's
//     shadow is kept from high up)
//   cascadesOf({ size, lens, reach }) → [{ begin, end, fadeStart, centre, radius, texel, disc, edge }, …]
//   SUN_HALF → the tangent of the sun's half-width (0.265°): an edge widens this much each side per
//     metre between the thing and the ground it shades
//   SEARCH → { <map size>: taps a point searches for its casters with (0: the edge is PENUMBRA) }
//   CONTACT → m: the edge at contact (a foot on the ground), the least it is drawn
//   GAPS → m: the gaps the filter tests the casters at, a point at a time, to find how far they stand
//   gapOf([r…]) → m: how far the casters stand above a point, from the share of them farther than each
//     GAPS gap (the area under that share, the trapezoids'), PENUMBRA's gap past the last
//   edgeAt(gap) → m: the edge to each side under a caster that far, CONTACT to PENUMBRA (the widest,
//     what the squares' borders are made for: PENUMBRA is the sun's over REACH_GAP)
//
// Pure: no three.js. Its bounds are proved in proofs/Proofs/SunShadow.lean.

export const PENUMBRA = 0.05;
export const CASCADE = Object.freeze({ split: 16, far: 160, fade: 0.1, back: 400 });
export const TAPS = Object.freeze({ 4096: 16, 2048: 8, 1024: 5, 512: 4 });
// texels: the filter's radius on a square too coarse for the penumbra, so its stair is still smoothed
export const FLOOR = 0.6;
// Sharp at contact, softening with distance: a sun's edge is its disc's width over the gap.
export const SUN_HALF = Math.tan((0.53 * Math.PI) / 360);
export const CONTACT = 0.01;
export const REACH_GAP = PENUMBRA / SUN_HALF;
export const GAPS = Object.freeze([0.5, 2, 6]);
// taps a point searches for its casters with, by map size as TAPS: 0 draws the edge PENUMBRA wide, as
// before. All 0 until a graphics chip's frame times are measured (the Astra coordinator's R26: the
// search is 4 × 4 more comparisons a pixel); then turned on level by level.
export const SEARCH = Object.freeze({ 4096: 0, 2048: 0, 1024: 0, 512: 0 });
export function gapOf(shares) {
  const r = GAPS.map((_, i) => Math.min(1, Math.max(0, shares[i] ?? 0)));
  let area = 0, x = 0, last = 1;
  GAPS.forEach((g, i) => {
    area += ((g - x) * (last + r[i])) / 2;
    x = g;
    last = r[i];
  });
  return area + Math.max(0, REACH_GAP - x) * last;
}
export const edgeAt = (gap) => Math.min(PENUMBRA, Math.max(CONTACT, (Number.isFinite(gap) ? gap : REACH_GAP) * SUN_HALF));
export const REACH_MAX = 1600;

export function sliceSphere({ near, far, fov, aspect }) {
  const t = Math.tan((fov * Math.PI) / 360);
  // (a corner of the slice at depth z stands z × k off the lens's axis)
  const k2 = t * t * (1 + aspect * aspect);
  // (the point of the axis as far from the near corners as from the far ones; past the far
  // plane, the far plane's own middle holds them all)
  const centre = Math.min(far, ((near + far) / 2) * (1 + k2));
  const radius = Math.sqrt(Math.max((far - centre) ** 2 + far * far * k2, (centre - near) ** 2 + near * near * k2));
  return { centre, radius };
}

export const insetOf = (disc, size) => Math.min(0.25, (Math.ceil(disc) + 1) / size);
export const texelOf = (radius, size, inset = 0) => (2 * radius) / (size * (1 - 2 * inset));
export const discOf = (penumbra, texel) => (texel / 2 < penumbra ? Math.sqrt(penumbra * penumbra - 0.25 * texel * texel) / texel : FLOOR);
export const edgeOf = (penumbra, texel) => Math.hypot(texel / 2, discOf(penumbra, texel) * texel);

export const reachOf = (up) => Math.min(REACH_MAX, Math.max(CASCADE.far, 1.6 * (Number.isFinite(up) ? up : 0) + 40));

export function cascadesOf({ size, lens, reach = CASCADE.far, penumbra = PENUMBRA }) {
  const ends = [Math.min(CASCADE.split, reach / 2), reach];
  const out = [];
  // (the tile's unused edge is set by the widest filter, the near square's)
  let inset = 0;
  for (let i = 0; i < ends.length; i++) {
    const from = i === 0 ? lens.near : ends[i - 1];
    const end = ends[i];
    const fadeStart = end - CASCADE.fade * (end - from);
    // (each square holds the band the one before fades over, so both are there to blend)
    const begin = i === 0 ? lens.near : out[i - 1].fadeStart;
    const { centre, radius } = sliceSphere({ near: begin, far: end, fov: lens.fov, aspect: lens.aspect });
    if (i === 0) inset = insetOf(discOf(penumbra, texelOf(radius, size)), size);
    const texel = texelOf(radius, size, inset);
    out.push({ begin, end, fadeStart, centre, radius, texel, disc: discOf(penumbra, texel), edge: edgeOf(penumbra, texel), inset });
  }
  return out;
}
