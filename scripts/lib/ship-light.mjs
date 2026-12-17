// The sums of scripts/ship-light-measure.mjs, apart from the browser (tested).
//
//   shipStats(frame, flat, { shade, clip }) → the ship's pixels in `frame`, found where `flat` (the same frame drawn
//     with the ship in flat magenta) is magenta; both raw, three bytes a pixel: { pixels, mean: [r, g, b], p05, p50,
//     p95 (of luminance, 0 … 255), shade (the share under `shade`), clipped (the share with a channel at `clip`) }
//   sunsOn(lights) → the lights of a star's among a scene's ({ type, far, inside, key }): a directional light with
//     no star behind it named as a fill (`key: false`) is not one, nor a light the ship carries, nor a lamp near it;
//     a directional key is, and so is a point light further off than SUN_FAR of the ship's lengths
export const SUN_FAR = 100;

export function shipStats(frame, flat, { shade = 40, clip = 250 } = {}) {
  const a = frame;
  const lum = [];
  const sum = [0, 0, 0];
  let clipped = 0;
  for (let i = 0; i < a.length; i += 3) {
    if (!(flat[i] > 150 && flat[i + 2] > 150 && flat[i + 1] < 90)) continue;
    sum[0] += a[i];
    sum[1] += a[i + 1];
    sum[2] += a[i + 2];
    if (Math.max(a[i], a[i + 1], a[i + 2]) >= clip) clipped++;
    lum.push(0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]);
  }
  const n = lum.length;
  if (!n) return { pixels: 0 };
  lum.sort((x, y) => x - y);
  const at = (p) => Math.round(lum[Math.min(n - 1, Math.floor(p * n))]);
  return { pixels: n, mean: sum.map((v) => Math.round(v / n)), p05: at(0.05), p50: at(0.5), p95: at(0.95), shade: +(lum.filter((v) => v < shade).length / n).toFixed(3), clipped: +(clipped / n).toFixed(3) };
}


export function sunsOn(lights) {
  const strongest = Math.max(0, ...lights.filter((l) => l.type === 'DirectionalLight' && !l.inside).map((l) => l.intensity));
  return lights.filter((l) => !l.inside && ((l.type === 'DirectionalLight' && l.intensity >= strongest) || (l.type !== 'DirectionalLight' && l.far !== null && l.far > SUN_FAR)));
}
