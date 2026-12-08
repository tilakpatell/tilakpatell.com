// The flat planet (./Planet.jsx's Planet2D, drawn where WebGL isn't or before
// the globe is made): a disc mapped once to the metal texture, then each
// frame every pixel inside it reads the metal and its glow at its longitude
// turned by `spin`, lit and rimmed as the map says.

export const TW = 1024;
export const TH = 512;

const LIGHT = [-0.55, -0.45, 0.7];

// The disc on a canvas `size` across, a pixel inside it at a time: in `at`,
// two whole numbers (its byte offset in the frame, and the first texel of its
// texture row); in `f`, three float32s (its longitude u, a quarter to three
// quarters round; its light; its rim). Whole numbers kept apart from the rest
// read as whole numbers, which is most of what makes a frame quick.
export function discOf(size) {
  const ll = Math.hypot(...LIGHT);
  const R = size * 0.4;
  const c = size / 2;
  const at = [];
  const f = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x - c) / R;
      const ny = (y - c) / R;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      const u = Math.atan2(nx, nz) / (Math.PI * 2) + 0.5;
      const v = Math.min(TH - 1, Math.max(0, Math.floor((0.5 + Math.asin(ny) / Math.PI) * TH)));
      const lit = Math.max(0, (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / ll);
      at.push((y * size + x) * 4, v * TW);
      f.push(u, 0.12 + lit * 0.95, Math.pow(1 - nz, 3));
    }
  }
  return { at: Int32Array.from(at), f: Float32Array.from(f), n: at.length / 2 };
}

// A frame into `d`, an ImageData's clamped bytes (which keep a sum past 255
// at 255 and round as they store). Every pixel in the disc is written whole
// and none outside it ever is, so `d` isn't cleared first.
export function shade(d, { at, f, n }, albedo, glow, spin, flick) {
  for (let k = 0, j = 0, q = 0; k < n; k++, j += 2, q += 3) {
    const p = at[j];
    // the longitude turned, kept under one round (u + spin is under 2, and
    // taking 1 off a number from 1 to 2 is exact, as `% 1` was)
    let s = f[q] + spin;
    if (s >= 1) s -= 1;
    const t = (at[j + 1] + ((s * TW) | 0)) * 4;
    const lit = f[q + 1];
    const rim = f[q + 2];
    d[p] = albedo[t] * lit + glow[t] * flick + rim * 60;
    d[p + 1] = albedo[t + 1] * lit + glow[t + 1] * flick + rim * 110;
    d[p + 2] = albedo[t + 2] * lit + glow[t + 2] * flick + rim * 170;
    d[p + 3] = 255;
  }
}
