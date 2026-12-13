// A world's own colours, for farStars.js's ball of it past where it's real:
// what its surface looks like from far off. Its map is read once off a small
// copy of its picture, each row weighed by how much of the globe it covers (a
// map round a sphere stretches its poles), and split in two by colour (two
// means: its seas and its lands, its belts and its zones), times its
// material's colour, as linear [r, g, b]. The ball wears the two, mottled
// in the share the map has them. One average alone was a grey neither had:
// Marvel's blue seas and orange lands went to a pale lilac.
// With no map, or one that won't draw onto a canvas (a compressed one), its
// material's colour alone, both ways.
//
// tonesOf(material, doc = document) → { a, b, share } | null (null with no
//   material): a and b linear [r, g, b], the darker first; share, how much of
//   the globe is b (0 … 1)
// splitOf(image, doc) → the picture's two colours and b's share, or null

const W = 64; // (the copy read: enough texels that a map's seas and lands both count)
const H = 32;
const ROUNDS = 8;

const linear = (v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const far2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;

export function splitOf(image, doc = globalThis.document) {
  if (!image || !doc?.createElement) return null;
  let d;
  try {
    const canvas = doc.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.drawImage(image, 0, 0, W, H);
    d = g.getImageData(0, 0, W, H).data;
  } catch {
    return null; // (a picture that can't be drawn onto a canvas: the material's colour)
  }
  const px = [];
  for (let y = 0; y < H; y++) {
    const w = Math.cos(((y + 0.5) / H - 0.5) * Math.PI);
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      px.push({ c: [linear(d[o]), linear(d[o + 1]), linear(d[o + 2])], w });
    }
  }
  // (two means, started at its darkest and its brightest)
  let a = px.reduce((m, p) => (luma(p.c) < luma(m.c) ? p : m)).c;
  let b = px.reduce((m, p) => (luma(p.c) > luma(m.c) ? p : m)).c;
  let share = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const sum = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    for (const p of px) {
      const s = sum[far2(p.c, a) <= far2(p.c, b) ? 0 : 1];
      for (let k = 0; k < 3; k++) s[k] += p.c[k] * p.w;
      s[3] += p.w;
    }
    const all = sum[0][3] + sum[1][3];
    if (!(all > 0)) return null;
    if (sum[0][3] > 0) a = sum[0].slice(0, 3).map((v) => v / sum[0][3]);
    if (sum[1][3] > 0) b = sum[1].slice(0, 3).map((v) => v / sum[1][3]);
    share = sum[1][3] / all;
  }
  return luma(a) <= luma(b) ? { a, b, share } : { a: b, b: a, share: 1 - share };
}

export function tonesOf(material, doc = globalThis.document) {
  const c = material?.color;
  if (!c) return null;
  const tint = (t) => [t[0] * c.r, t[1] * c.g, t[2] * c.b];
  const split = splitOf(material.map?.image, doc);
  if (split) return { a: tint(split.a), b: tint(split.b), share: split.share };
  const own = [c.r, c.g, c.b];
  return { a: own, b: own, share: 0 };
}
