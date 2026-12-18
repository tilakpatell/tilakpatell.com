// A twin gun's barrels made the same: the side to keep is copied, mirrored across the plane between the two
// barrels (x = x0, in the barrels' own frame), in place of the other side's triangles; whatever crosses the
// plane (the cradle that joins them) is kept as it is. Pure, no file: scripts/capital-kit-twin-mend.mjs reads
// the gun kit's heavy twin and writes it back through this.
//
//   mirrorBarrels({ position, normal?, uv?, tangent?, index, ...other }, { x0, keep }) → the same shape, compacted
//     keep: +1 keeps the triangles wholly on x > x0 (and mirrors them over the other side), −1 those on x < x0;
//     a copy has its x mirrored, its normals' x turned, its tangents' x and handedness turned, its winding
//     reversed (so it faces out), and the same texture coordinates; an attribute not named is copied as it is
//   mirrorPoint([x, y, z], x0) → the point mirrored across the plane (a muzzle placed for the copy)

export const mirrorPoint = ([x, y, z], x0) => [Math.round((2 * x0 - x) * 1e9) / 1e9, y, z];

export function mirrorBarrels(mesh, { x0 = 0, keep = 1 }) {
  const { position, index } = mesh;
  const names = Object.keys(mesh).filter((k) => k !== 'index');
  const size = Object.fromEntries(names.map((k) => [k, mesh[k].length / (position.length / 3)]));
  const side = (v) => Math.sign(position[v * 3] - x0);
  const kept = [];
  const copied = [];
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]];
    const s = tri.map(side);
    if (s.every((x) => x === -keep)) continue; // the side being replaced
    kept.push(tri);
    if (s.every((x) => x === keep)) copied.push([tri[0], tri[2], tri[1]]); // (reversed: the mirror faces out)
  }
  // the vertices in use, the kept ones first and then the mirrored copies
  const used = [...new Set(kept.flat())];
  const usedCopy = [...new Set(copied.flat())];
  const n = used.length + usedCopy.length;
  const out = Object.fromEntries(names.map((k) => [k, new mesh[k].constructor(n * size[k])]));
  const put = (from, to, mirrored) => {
    for (const k of names) {
      const w = size[k];
      for (let c = 0; c < w; c++) out[k][to * w + c] = mesh[k][from * w + c];
      if (!mirrored) continue;
      if (k === 'position') out[k][to * w] = 2 * x0 - mesh[k][from * w];
      else if (k === 'normal') out[k][to * w] = -mesh[k][from * w];
      else if (k === 'tangent') {
        out[k][to * w] = -mesh[k][from * w];
        if (w === 4) out[k][to * w + 3] = -mesh[k][from * w + 3];
      }
    }
  };
  const at = new Map(), atCopy = new Map();
  used.forEach((v, i) => (at.set(v, i), put(v, i, false)));
  usedCopy.forEach((v, i) => (atCopy.set(v, used.length + i), put(v, used.length + i, true)));
  const Index = n > 65535 ? Uint32Array : index.constructor === Uint8Array ? Uint16Array : index.constructor;
  out.index = Index.from([...kept.flatMap((tri) => tri.map((v) => at.get(v))), ...copied.flatMap((tri) => tri.map((v) => atCopy.get(v)))]);
  return out;
}
