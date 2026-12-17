// A scan laid into the owner's painted surface (scripts/station-surfaces.mjs):
// his maps, painted by his own painter at the bake's size, keep everything he
// drew (plates, seams, bolts, boards, their tones and wear); the scan, tiled
// at its real size, gives what they are made of: its colour's variation about
// its own mean multiplies his colour (in linear light, so his mean is kept),
// its roughness varies his about his own, its slope is added to his normal,
// its occlusion darkens his. A scan with no variation leaves his surface as
// it is. Pure: typed arrays in, typed arrays out.
//
//   composite({ n, his: { colour, normal, orm }, scan: { colour, normal, rough, ao }, mix, soften? })
//     → { color, normal, arm }: RGB bytes, n × n. his: RGB bytes (his colour sRGB; his orm occlusion, roughness,
//     metal); scan: RGB colour (sRGB) and normal (OpenGL), one-channel roughness and occlusion (or null), all
//     n × n and already tiled; mix: { colour, rough, normal } 0 … 1; soften: his colour blurred that many
//     texels first, where the scan's figure replaces his painted grain (a wood's)
//   softenRGB(rgb, n, r) → a box blur of radius r, wrapping (the tile stays seamless)
//   tileScan({ width, height, channels, data }, n, times) → the scan laid `times` across an n × n tile,
//     nearest texel (the caller resizes the scan to n / times first, so this only repeats it)
//   boxBlur(data, w, h, channels, r) → each texel the mean of the (2r + 1)² about it, wrapping, in O(texels):
//     a scan's own broad tone, which composite() divides out where `scan.colourLow` / `scan.roughLow` are given
//     (the tile then carries the scan's grain and scratches, not its blotches, which would repeat every
//     tile: the broad tone is the macro map's, laid in metres over the room)

const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
const toSrgb = (l) => {
  const v = l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
};
const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));

export function softenRGB(rgb, n, r) {
  if (!r) return rgb;
  const pass = (src, dx, dy) => {
    const out = new Uint8Array(src.length);
    const w = 2 * r + 1;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        for (let c = 0; c < 3; c++) {
          let s = 0;
          for (let k = -r; k <= r; k++) {
            const xx = (x + k * dx + n) % n;
            const yy = (y + k * dy + n) % n;
            s += src[(yy * n + xx) * 3 + c];
          }
          out[(y * n + x) * 3 + c] = Math.round(s / w);
        }
    return out;
  };
  return pass(pass(rgb, 1, 0), 0, 1);
}

export function tileScan({ width, height, channels, data }, n, times) {
  const out = new Uint8Array(n * n * channels);
  const cell = n / times;
  for (let y = 0; y < n; y++) {
    const sy = Math.min(height - 1, Math.floor(((y % cell) / cell) * height));
    for (let x = 0; x < n; x++) {
      const sx = Math.min(width - 1, Math.floor(((x % cell) / cell) * width));
      const s = (sy * width + sx) * channels;
      const d = (y * n + x) * channels;
      for (let c = 0; c < channels; c++) out[d + c] = data[s + c];
    }
  }
  return out;
}

export function boxBlur(data, w, h, channels, r) {
  const pass = (src, horizontal) => {
    const out = new Float32Array(src.length);
    const len = horizontal ? w : h;
    const lines = horizontal ? h : w;
    const at = (line, k) =>
      (horizontal ? line * w + k : k * w + line) * channels;
    const span = 2 * r + 1;
    for (let line = 0; line < lines; line++)
      for (let c = 0; c < channels; c++) {
        let sum = 0;
        for (let k = -r; k <= r; k++)
          sum += src[at(line, (k + len * 8) % len) + c];
        for (let k = 0; k < len; k++) {
          out[at(line, k) + c] = sum / span;
          sum +=
            src[at(line, (k + r + 1) % len) + c] -
            src[at(line, (k - r + len * 8) % len) + c];
        }
      }
    return out;
  };
  return pass(pass(data, true), false);
}

export function composite({ n, his, scan, mix, soften = 0 }) {
  const N = n * n;
  const colour = softenRGB(his.colour, n, soften);
  // the scan's means, in linear light (its colour) and in bytes (its roughness)
  const mean = [0, 0, 0];
  let rMean = 0;
  for (let i = 0; i < N; i++) {
    for (let c = 0; c < 3; c++) mean[c] += LIN[scan.colour[i * 3 + c]];
    rMean += scan.rough[i];
  }
  for (let c = 0; c < 3; c++) mean[c] = Math.max(1e-4, mean[c] / N);
  rMean = Math.max(1, rMean / N);
  const color = new Uint8Array(N * 3);
  const normal = new Uint8Array(N * 3);
  const arm = new Uint8Array(N * 3);
  for (let i = 0; i < N; i++) {
    for (let c = 0; c < 3; c++) {
      const low = scan.colourLow
        ? Math.max(1e-4, LIN[Math.round(scan.colourLow[i * 3 + c])])
        : mean[c];
      const k = Math.min(3, LIN[scan.colour[i * 3 + c]] / low);
      color[i * 3 + c] = toSrgb(
        LIN[colour[i * 3 + c]] * (1 + (k - 1) * mix.colour),
      );
    }
    // his normal and the scan's slope, added (the scan's at `mix.normal`), z kept from his
    const hx = his.normal[i * 3] / 127.5 - 1;
    const hy = his.normal[i * 3 + 1] / 127.5 - 1;
    const hz = his.normal[i * 3 + 2] / 127.5 - 1;
    const sz = Math.max(0.05, scan.normal[i * 3 + 2] / 127.5 - 1);
    const sx = ((scan.normal[i * 3] / 127.5 - 1) / sz) * mix.normal;
    const sy = ((scan.normal[i * 3 + 1] / 127.5 - 1) / sz) * mix.normal;
    const nx = hx + sx * hz;
    const ny = hy + sy * hz;
    const l = Math.hypot(nx, ny, hz) || 1;
    normal[i * 3] = byte(((nx / l) * 0.5 + 0.5) * 255);
    normal[i * 3 + 1] = byte(((ny / l) * 0.5 + 0.5) * 255);
    normal[i * 3 + 2] = byte(((hz / l) * 0.5 + 0.5) * 255);
    // occlusion: his times the scan's; roughness: his times the scan's about its mean; metal: his
    arm[i * 3] = scan.ao
      ? byte((his.orm[i * 3] * (255 - (255 - scan.ao[i]) * mix.rough)) / 255)
      : his.orm[i * 3];
    const rLow = scan.roughLow ? Math.max(1, scan.roughLow[i]) : rMean;
    arm[i * 3 + 1] = byte(
      his.orm[i * 3 + 1] *
        (1 + (Math.min(3, scan.rough[i] / rLow) - 1) * mix.rough),
    );
    arm[i * 3 + 2] = his.orm[i * 3 + 2];
  }
  return { color, normal, arm };
}
