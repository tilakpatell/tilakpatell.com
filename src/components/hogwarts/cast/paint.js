// A far figure’s paint as a colour at each vertex. A body in the crowd is
// cut to a fifth of its triangles, and to get there the cut has to cross the
// seams of the figure’s atlas (crowd.js’s `cut`, ‘Permissive’): a triangle
// that crosses one has its corners on two islands of the picture, and
// between them reads whatever lies across the atlas: a cheek through a
// boot, a sleeve through the hair. That was the hall’s crowd as crumpled
// foil, and no light or normal was in it. A vertex’s own uv is still a true
// point of the paint, so a far body takes the paint’s colour there and
// draws without the picture: a toy’s flat colours, which is what a figure
// thirty metres down the hall is. The near cut keeps its seams and its picture.
// Pure: arrays in, colours out.
//
//   colours(uv, pixels, width, height) → r, g, b a vertex, linear, 0 to 1
//     uv: u, v a vertex (v down the picture, as a model’s is); pixels: the
//     picture’s r, g, b, a bytes, sRGB, row by row from the top (made small
//     first: a texel of a small picture is the mean of the paint round it)

const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const wrap = (t) => t - Math.floor(t);

export function colours(uv, pixels, width, height) {
  const n = Math.floor(uv.length / 2);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = Math.min(width - 1, Math.floor(wrap(uv[i * 2]) * width));
    const y = Math.min(height - 1, Math.floor(wrap(uv[i * 2 + 1]) * height));
    const p = (y * width + x) * 4;
    out[i * 3] = linear(pixels[p] / 255);
    out[i * 3 + 1] = linear(pixels[p + 1] / 255);
    out[i * 3 + 2] = linear(pixels[p + 2] / 255);
  }
  return out;
}
