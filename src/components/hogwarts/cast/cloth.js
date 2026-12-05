// The cast's black cloth made to read as cloth. The bodies' robes, Snape's
// coat and the students' hair are painted near pure black (half of a
// student's picture is under a twentieth of white), so under any light a
// figure at arm's length was a black shape with a face: no fold, no weave,
// no seam. A dark texel is lifted here to a dark charcoal, keeping its own
// hue and every step of its shading over that floor (a fold's shadow is
// still darker than the fold), so the light the creased normals catch shows
// on it. Coloured paint and anything already lighter is left as it was: the
// lift fades out by LIFT_TO. Hair, told by the rig (headOf: what is bound to
// the head), is lifted less and warmer than cloth, so it reads as dark hair
// and not as grey. Done once a picture, in place. Pure: bytes in, bytes out.
//
//   lift(v, floor) → the value a texel of value v (0 to 1, its brightest channel) is drawn at
//   lifted(pixels, { hair }) → a new RGBA byte array, the dark cloth lifted
//     hair: a mask, 1 a texel of hair (headOf's), or none
//   headOf(width, height, uv, index, joints, weights, head) → that mask: the
//     texels under every triangle whose three corners are bound mostly to a
//     joint of `head` (a set of joint indices), rasterised in the picture

// (a sixth of white in the picture: some 2.5 % of the light reflected once drawn. A quarter lifted
// the hair, which shares the robe's picture, to a slate grey; a tenth still drew as black)
export const FLOOR = 0.17;
export const HAIR_FLOOR = 0.13;
export const LIFT_TO = 0.32; // (the value from which on a texel is as painted)
const SAT = 0.5; // (a texel more saturated than this is a colour, not black cloth: the trim's crimson in shade)
// (the charcoal's own hue, for a texel with none: neutral, a breath warm; hair warmer, as dark brown-black is)
const CLOTH = [1, 0.97, 0.93];
const HAIR = [1, 0.9, 0.8];

// a straight line from the floor at black up to meet the painted value at LIFT_TO
export const lift = (v, floor = FLOOR) => (v >= LIFT_TO ? v : floor + v * ((LIFT_TO - floor) / LIFT_TO));

export function lifted(pixels, { hair = null } = {}) {
  const out = new Uint8ClampedArray(pixels);
  for (let i = 0; i < out.length; i += 4) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    const mx = Math.max(r, g, b);
    const v = mx / 255;
    if (v >= LIFT_TO) continue;
    if (mx > 0 && (mx - Math.min(r, g, b)) / mx > SAT && v > 0.06) continue;
    const isHair = Boolean(hair?.[i / 4]);
    const to = lift(v, isHair ? HAIR_FLOOR : FLOOR) * 255;
    const tint = isHair ? HAIR : CLOTH;
    // (its own hue where it has one to keep, warmed a little; the tint alone where it is all but black)
    const k = mx < 3 ? 0 : Math.min(1, v / 0.12);
    for (let c = 0; c < 3; c++) {
      const own = mx < 3 ? 0 : (out[i + c] / mx) * to;
      out[i + c] = own * k + to * tint[c] * (1 - k);
    }
  }
  return out;
}

export function headOf(width, height, uv, index, joints, weights, head) {
  const mask = new Uint8Array(width * height);
  const n = uv.length / 2;
  const top = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let best = 0;
    for (let k = 1; k < 4; k++) if (weights[i * 4 + k] > weights[i * 4 + best]) best = k;
    if (head.has(joints[i * 4 + best])) top[i] = 1;
  }
  const tri = index ?? Array.from({ length: n }, (_, i) => i);
  for (let t = 0; t + 2 < tri.length; t += 3) {
    const a = tri[t];
    const b = tri[t + 1];
    const c = tri[t + 2];
    if (!top[a] || !top[b] || !top[c]) continue;
    const ax = uv[a * 2] * width;
    const ay = uv[a * 2 + 1] * height;
    const bx = uv[b * 2] * width;
    const by = uv[b * 2 + 1] * height;
    const cx = uv[c * 2] * width;
    const cy = uv[c * 2 + 1] * height;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!area) continue;
    // (a texel's middle inside the triangle, and its neighbours a texel round: the picture's own padding)
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)) - 1);
    const x1 = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)) + 1);
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)) - 1);
    const y1 = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)) + 1);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
        const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
        const w2 = 1 - w0 - w1;
        const pad = 1.5 / Math.sqrt(Math.abs(area));
        if (w0 >= -pad && w1 >= -pad && w2 >= -pad) mask[y * width + x] = 1;
      }
  }
  return mask;
}
