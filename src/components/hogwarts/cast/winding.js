// A figure’s triangles wound the way its normals face. The cast’s models
// (made from pictures, then cut down) keep smooth normals but wind some of
// their triangles backwards: 2 % of one figure, 13 % of another. Their cloth
// is double-sided, and a double-sided surface is lit by its normal turned
// round wherever the triangle is seen from behind, so each backward triangle
// was lit from inside the figure: the dark shards on a robe under a lamp.
// And a body baked for the crowd takes its normals from the winding itself,
// so there they were turned inside out for good (the seated crowd as
// crumpled foil). Each such triangle has two of its corners swapped, once,
// in the model as loaded. Pure: arrays in, the count out.
//
//   rewind(position, normal, index, { itemSize }) → how many triangles were turned
//     position, normal: flat arrays (x, y, z a vertex; a normal’s length does not matter)
//     index: the triangles’ corners, changed in place

export function rewind(position, normal, index) {
  let turned = 0;
  for (let t = 0; t + 2 < index.length; t += 3) {
    const a = index[t] * 3;
    const b = index[t + 1] * 3;
    const c = index[t + 2] * 3;
    const ux = position[b] - position[a];
    const uy = position[b + 1] - position[a + 1];
    const uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a];
    const vy = position[c + 1] - position[a + 1];
    const vz = position[c + 2] - position[a + 2];
    // the face’s own normal by its winding, against its three corners’ normals together
    const fx = uy * vz - uz * vy;
    const fy = uz * vx - ux * vz;
    const fz = ux * vy - uy * vx;
    const nx = normal[a] + normal[b] + normal[c];
    const ny = normal[a + 1] + normal[b + 1] + normal[c + 1];
    const nz = normal[a + 2] + normal[b + 2] + normal[c + 2];
    if (fx * nx + fy * ny + fz * nz >= 0) continue;
    const keep = index[t + 1];
    index[t + 1] = index[t + 2];
    index[t + 2] = keep;
    turned += 1;
  }
  return turned;
}
