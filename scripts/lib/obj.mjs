// A Wavefront OBJ's faces as triangles, for baking (scripts/xwing-layers.mjs). Pure.
//
//   parseObj(text, { skip }) → { pos, nrm, count, materials }
//     pos, nrm: Float32Array, 9 numbers a triangle (its corners and their
//       normals, as the file has them; a face's own normal where it gives
//       none); count: triangles; materials: the `usemtl` names met
//     skip(material) → true leaves that material's faces out
//   Polygons are split as fans from their first corner. Negative indices
//   count back from the end, as the format has it.

export function parseObj(text, { skip = () => false } = {}) {
  const v = [], vn = [];
  let pos = new Float32Array(1 << 20), nrm = new Float32Array(1 << 20);
  let n = 0;
  let material = '';
  let skipping = false;
  const materials = new Set();
  const grow = () => {
    const a = new Float32Array(pos.length * 2), b = new Float32Array(nrm.length * 2);
    a.set(pos);
    b.set(nrm);
    pos = a;
    nrm = b;
  };
  const corner = (s) => {
    const [vi, , ni] = s.split('/');
    const i = +vi, j = ni ? +ni : 0;
    return [i < 0 ? v.length / 3 + i : i - 1, j ? (j < 0 ? vn.length / 3 + j : j - 1) : -1];
  };
  let start = 0;
  while (start < text.length) {
    let end = text.indexOf('\n', start);
    if (end < 0) end = text.length;
    const line = text.slice(start, end).trim();
    start = end + 1;
    if (line.startsWith('v ')) {
      const p = line.split(/\s+/);
      v.push(+p[1], +p[2], +p[3]);
    } else if (line.startsWith('vn ')) {
      const p = line.split(/\s+/);
      vn.push(+p[1], +p[2], +p[3]);
    } else if (line.startsWith('usemtl')) {
      material = line.slice(6).trim();
      materials.add(material);
      skipping = skip(material);
    } else if (line.startsWith('f ') && !skipping) {
      const cs = line.split(/\s+/).slice(1).map(corner);
      for (let k = 1; k + 1 < cs.length; k++) {
        const tri = [cs[0], cs[k], cs[k + 1]];
        if (9 * (n + 1) > pos.length) grow();
        for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) pos[9 * n + 3 * c + a] = v[3 * tri[c][0] + a];
        // the face's own normal, for corners the file gives none
        const o = 9 * n;
        const e1 = [pos[o + 3] - pos[o], pos[o + 4] - pos[o + 1], pos[o + 5] - pos[o + 2]];
        const e2 = [pos[o + 6] - pos[o], pos[o + 7] - pos[o + 1], pos[o + 8] - pos[o + 2]];
        const f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const fl = Math.hypot(...f) || 1;
        for (let c = 0; c < 3; c++) {
          const j = tri[c][1];
          for (let a = 0; a < 3; a++) nrm[o + 3 * c + a] = j >= 0 ? vn[3 * j + a] : f[a] / fl;
        }
        n++;
      }
    }
  }
  return { pos: pos.slice(0, 9 * n), nrm: nrm.slice(0, 9 * n), count: n, materials: [...materials] };
}
