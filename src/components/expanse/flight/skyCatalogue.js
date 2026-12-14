// Each of six cube faces stores the brightest HYG star per angular cell.
// R and G locate the source inside the cell, B is its colour temperature
// proxy and A its apparent magnitude (zero is empty). A one-cell gutter
// lets the fragment shader resolve neighbours right across the face edge.
export const starGrid = tier => tier === 'ultra' ? 192 : 128;

export function projectStars(rows, eye, size) {
  const width = size + 2;
  const data = new Uint8Array(4 * 6 * width * width);
  const centre = width / 2;
  const half = size / 2;
  function put(face, a, b, c, index, light) {
    const scale = half / Math.abs(c);
    const u = a * scale + centre, v = b * scale + centre;
    if (!(u >= 0 && v >= 0 && u < width && v < width)) return;
    const x = Math.floor(u), y = Math.floor(v);
    const i = ((width * (face + (c < 0 ? 1 : 0)) + y) * width + x) * 4;
    if (data[i + 3] >= light) return;
    data[i] = Math.round((u - x) * 255);
    data[i + 1] = Math.round((v - y) * 255);
    data[i + 2] = Math.round(127.5 * (1 + rows[index + 4] - rows[index + 6]));
    data[i + 3] = light;
  }
  for (let i = 0; i < rows.length; i += 7) {
    const x = rows[i] - eye[0], y = rows[i + 1] - eye[1], z = rows[i + 2] - eye[2];
    const pc2 = x*x + y*y + z*z;
    if (!(pc2 > 0)) continue;
    const mag = rows[i + 3] + 2.5 * Math.log10(pc2 * .01);
    const light = Math.min(255, Math.round((11 - mag) * 17));
    if (!(light > 0)) continue;
    put(0, y, z, x, i, light);
    put(2, z, x, y, i, light);
    put(4, x, y, z, i, light);
  }
  return data;
}
