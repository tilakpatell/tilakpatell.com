// The cast's black cloth made to read as cloth. The bodies' robes, Snape's
// coat and the students' hair are painted near pure black (half of a
// student's picture is under a twentieth of white), so under any light a
// figure at arm's length was a black shape with a face: no fold, no weave,
// no seam. A dark texel is lifted here to a charcoal, keeping its own hue
// and every step of its shading over that floor (a fold's shadow is still
// darker than the fold), so the light the creased normals catch shows on
// it. Coloured paint and anything already lighter is left as it was: the
// lift fades out by LIFT_TO. Done once a picture, in place. Pure: bytes in, bytes out.
//
//   lift(v) → the value a texel of value v (0 to 1, its brightest channel) is drawn at
//   lifted(pixels) → a new RGBA byte array, the dark cloth lifted

export const FLOOR = 0.26; // (a charcoal: what pure black becomes. A quarter of white in the picture is some 5 % of the light
// reflected once drawn, as black wool reflects; a tenth, 1 %, and a fifth still drew as black)
export const LIFT_TO = 0.42; // (the value from which on a texel is as painted)
const SAT = 0.5; // (a texel more saturated than this is a colour, not black cloth: the trim's crimson in shade)
// (the charcoal's own hue, for a texel with none: a little cool, as dyed black wool is)
const NEUTRAL = [0.92, 0.95, 1];

// a straight line from FLOOR at black up to meet the painted value at LIFT_TO
export const lift = (v) => (v >= LIFT_TO ? v : FLOOR + v * ((LIFT_TO - FLOOR) / LIFT_TO));

export function lifted(pixels) {
  const out = new Uint8ClampedArray(pixels);
  for (let i = 0; i < out.length; i += 4) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    const mx = Math.max(r, g, b);
    const v = mx / 255;
    if (v >= LIFT_TO) continue;
    if (mx > 0 && (mx - Math.min(r, g, b)) / mx > SAT && v > 0.06) continue;
    const to = lift(v) * 255;
    if (mx < 3) {
      out[i] = to * NEUTRAL[0];
      out[i + 1] = to * NEUTRAL[1];
      out[i + 2] = to * NEUTRAL[2];
      continue;
    }
    const k = to / mx;
    out[i] = r * k;
    out[i + 1] = g * k;
    out[i + 2] = b * k;
  }
  return out;
}
