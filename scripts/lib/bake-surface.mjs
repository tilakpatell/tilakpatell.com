// The pieces of a bake from one mesh onto another's UVs (scripts/xwing-layers.mjs). Pure.
//
//   rasterize(uv, w, h, visit) → every texel whose centre is inside a
//     triangle of `uv` (6 numbers a triangle, glTF's UVs: v down the image),
//     visit(x, y, tri, b0, b1, b2) with the centre's barycentric weights
//   tangentFrame(p, uv, n) → [T, B]: the frame three's shader makes for a
//     normal map on a mesh with no tangents (getTangentFrame in
//     normal_fragment_maps: from the derivatives of position and UV, here
//     the triangle's own edges, which give the same frame once scaled), so a
//     normal baked in it is read back as it was baked
//   encodeNormal(world, T, B, n) → [x, y, z], the map's vector: TBN⁻¹ · world,
//     its y turned over, as three's GLTFLoader reads a map with no tangents
//     (normalScale.y = −1), normalised
//   decodeNormal(m, T, B, n) → the world normal three's shader makes of it
//   dilate(rgba, filled, w, h, passes): each empty texel takes the mean of its
//     filled neighbours, `passes` times, so mips and filtering at a UV
//     island's edge read the island and not the empty sheet
//   hemisphere(count) → cosine-weighted directions about +z, fixed (a bake
//     is the same bytes each time it is made)

export function rasterize(uv, w, h, visit) {
  const n = uv.length / 6;
  for (let t = 0; t < n; t++) {
    const ax = uv[6 * t] * w, ay = uv[6 * t + 1] * h;
    const bx = uv[6 * t + 2] * w, by = uv[6 * t + 3] * h;
    const cx = uv[6 * t + 4] * w, cy = uv[6 * t + 5] * h;
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (!(Math.abs(area) > 1e-12)) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5;
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5;
        const b0 = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area;
        const b1 = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area;
        const b2 = 1 - b0 - b1;
        if (b0 >= -1e-9 && b1 >= -1e-9 && b2 >= -1e-9) visit(x, y, t, b0, b1, b2);
      }
    }
  }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// p: three corners [[x,y,z]×3]; uv: [[u,v]×3]; n: the surface normal at the texel (unit)
export function tangentFrame(p, uv, n) {
  const q0 = sub(p[1], p[0]), q1 = sub(p[2], p[0]);
  const st0 = [uv[1][0] - uv[0][0], uv[1][1] - uv[0][1]];
  const st1 = [uv[2][0] - uv[0][0], uv[2][1] - uv[0][1]];
  const q1perp = cross(q1, n), q0perp = cross(n, q0);
  const T = q1perp.map((v, i) => v * st0[0] + q0perp[i] * st1[0]);
  const B = q1perp.map((v, i) => v * st0[1] + q0perp[i] * st1[1]);
  const det = Math.max(dot(T, T), dot(B, B));
  const s = det === 0 ? 0 : 1 / Math.sqrt(det);
  return [T.map((v) => v * s), B.map((v) => v * s)];
}

export function decodeNormal(m, T, B, n) {
  const y = -m[1];
  return norm([0, 1, 2].map((i) => T[i] * m[0] + B[i] * y + n[i] * m[2]));
}

export function encodeNormal(world, T, B, n) {
  // solve [T B n] · m = world (Cramer's rule)
  const det = dot(T, cross(B, n));
  if (Math.abs(det) < 1e-12) return [0, 0, 1];
  const x = dot(world, cross(B, n)) / det;
  const y = dot(T, cross(world, n)) / det;
  const z = dot(T, cross(B, world)) / det;
  const m = norm([x, -y, z]);
  return m[2] > 0.05 ? m : norm([m[0], m[1], 0.05]);
}

export function dilate(rgba, filled, w, h, passes = 8) {
  let mask = Uint8Array.from(filled);
  for (let p = 0; p < passes; p++) {
    const next = Uint8Array.from(mask);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (mask[i]) continue;
        const sum = [0, 0, 0, 0];
        let k = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || !mask[ny * w + nx]) continue;
          for (let c = 0; c < 4; c++) sum[c] += rgba[4 * (ny * w + nx) + c];
          k++;
        }
        if (!k) continue;
        for (let c = 0; c < 4; c++) rgba[4 * i + c] = Math.round(sum[c] / k);
        next[i] = 1;
      }
    }
    mask = next;
  }
  return mask;
}

// a Hammersley set, cosine-weighted about +z
export function hemisphere(count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    let bits = i;
    bits = ((bits << 16) | (bits >>> 16)) >>> 0;
    bits = (((bits & 0x55555555) << 1) | ((bits & 0xaaaaaaaa) >>> 1)) >>> 0;
    bits = (((bits & 0x33333333) << 2) | ((bits & 0xcccccccc) >>> 2)) >>> 0;
    bits = (((bits & 0x0f0f0f0f) << 4) | ((bits & 0xf0f0f0f0) >>> 4)) >>> 0;
    bits = (((bits & 0x00ff00ff) << 8) | ((bits & 0xff00ff00) >>> 8)) >>> 0;
    const u = (i + 0.5) / count;
    const v = bits / 2 ** 32;
    const r = Math.sqrt(u);
    const phi = 2 * Math.PI * v;
    out.push([r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(Math.max(0, 1 - u))]);
  }
  return out;
}

// any unit vector to a frame about it (for turning the hemisphere onto a normal)
export function basisAbout(n) {
  const a = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
  const t = norm(cross(a, n));
  return [t, cross(n, t), n];
}
