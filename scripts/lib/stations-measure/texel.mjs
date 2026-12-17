// The stations' measure: how many pixels of a map a metre of surface gets. Pure: a mesh's positions (metres, as
// drawn), its UVs and its map's repeat in, areas out; the density is the map's pixels × √(UV area ÷ world area), the
// mean over the mesh, so a stretched part pulls it either way.
//
//   areas(positions, uvs, index | null, [repeatX, repeatY]) → { world: m², uv: repeats² }
//   pxPerMetre(mapPixels, { world, uv }) → pixels a metre, or null for no area

const tri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
  const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az];
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
};

export function areas(p, t, index, [rx, ry] = [1, 1]) {
  const n = index ? index.length : p.length / 3;
  let world = 0;
  let uv = 0;
  for (let i = 0; i + 2 < n; i += 3) {
    const [a, b, c] = index ? [index[i], index[i + 1], index[i + 2]] : [i, i + 1, i + 2];
    world += tri(p[a * 3], p[a * 3 + 1], p[a * 3 + 2], p[b * 3], p[b * 3 + 1], p[b * 3 + 2], p[c * 3], p[c * 3 + 1], p[c * 3 + 2]);
    uv += tri(t[a * 2] * rx, t[a * 2 + 1] * ry, 0, t[b * 2] * rx, t[b * 2 + 1] * ry, 0, t[c * 2] * rx, t[c * 2 + 1] * ry, 0);
  }
  return { world, uv };
}

export const pxPerMetre = (px, { world, uv }) => (world > 0 && uv > 0 ? px * Math.sqrt(uv / world) : null);
