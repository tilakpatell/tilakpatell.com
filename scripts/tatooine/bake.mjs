// The layer bake for Mos Eisley's buildings (pure: tested). The 2017 game
// drew a building as two layers: its texture sheet (a 1,024 px trim sheet
// of plaster bands, stains and dirt that the walls tile along) and, from its
// shader preset, a fine plaster detail at the wall's real size. The export
// kept only the sheet, so a wall seen at 2 m is a blur. This puts the second
// layer back into the sheet itself, at 4K: the sheet enlarged, a scanned
// plaster laid into it a whole number of times (so the sheet still tiles
// seamlessly) at the density the buildings wear it, its grain tinting the
// sheet's colour and its normal combined with the sheet's.
//
// densities(pos, uv, idx) → per-vertex metres per UV unit (each vertex the
//   mean of its triangles')
// stretch(pos, uv, idx) → { u, v }: the median metres per unit of U and of V
//   (a trim sheet is stretched along its bands, so the two differ)
// repeatsFor(k, tileMetres) → how many times the scan fits across the sheet
// bakeSheet({ size, unique, detail, repeats, strength, relief }) (strength: the grain's
//   share of the colour; relief: how deep the scan's normal is laid) → { color, normal, orm } RGBA
//   unique: { color, normal, alpha } images already at `size`; detail: the scan
//   { color, normal, arm, mean } (each image { w, h, data: Uint8Array RGBA })
// rnm(a, b): two tangent-space normals combined (reoriented normal mapping)

export function densities(pos, uv, idx) {
  const n = pos.length / 3;
  const sum = new Float64Array(n);
  const cnt = new Float64Array(n);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    const area3 = triArea3(pos, a, b, c);
    const area2 = Math.abs((uv[b * 2] - uv[a * 2]) * (uv[c * 2 + 1] - uv[a * 2 + 1]) - (uv[c * 2] - uv[a * 2]) * (uv[b * 2 + 1] - uv[a * 2 + 1])) / 2;
    if (area2 < 1e-12 || area3 < 1e-12) continue;
    const k = Math.sqrt(area3 / area2);
    for (const v of [a, b, c]) {
      sum[v] += k * area3;
      cnt[v] += area3;
    }
  }
  const k = new Float32Array(n);
  for (let v = 0; v < n; v++) k[v] = cnt[v] ? sum[v] / cnt[v] : 0;
  return k;
}

function triArea3(p, a, b, c) {
  const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
  const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
  return Math.hypot(cx, cy, cz) / 2;
}

// bilinear sample of an RGBA image at (u, v) in [0,1) with wrap, into out[0..3] (0..1)
export function sample(img, u, v, out, wrap = true) {
  let x = u * img.w - 0.5;
  let y = v * img.h - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const at = (xx, yy) => {
    if (wrap) {
      xx = ((xx % img.w) + img.w) % img.w;
      yy = ((yy % img.h) + img.h) % img.h;
    } else {
      xx = Math.min(img.w - 1, Math.max(0, xx));
      yy = Math.min(img.h - 1, Math.max(0, yy));
    }
    return (yy * img.w + xx) * 4;
  };
  const i00 = at(x0, y0), i10 = at(x0 + 1, y0), i01 = at(x0, y0 + 1), i11 = at(x0 + 1, y0 + 1);
  const d = img.data;
  for (let c = 0; c < 4; c++) {
    const top = d[i00 + c] + (d[i10 + c] - d[i00 + c]) * fx;
    const bot = d[i01 + c] + (d[i11 + c] - d[i01 + c]) * fx;
    out[c] = (top + (bot - top) * fy) / 255;
  }
  return out;
}

// reoriented normal mapping: detail b laid over base a, both tangent-space unit vectors
export function rnm(a, b) {
  const tx = a[0], ty = a[1], tz = a[2] + 1;
  const ux = -b[0], uy = -b[1], uz = b[2];
  const dot = tx * ux + ty * uy + tz * uz;
  const rx = (tx * dot) / tz - ux, ry = (ty * dot) / tz - uy, rz = (tz * dot) / tz - uz;
  const l = Math.hypot(rx, ry, rz) || 1;
  return [rx / l, ry / l, rz / l];
}

const dec = (v) => v * 2 - 1;
const unit = (x, y, z) => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

export function stretch(pos, uv, idx) {
  const us = [], vs = [];
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    const du1 = uv[b * 2] - uv[a * 2], dv1 = uv[b * 2 + 1] - uv[a * 2 + 1];
    const du2 = uv[c * 2] - uv[a * 2], dv2 = uv[c * 2 + 1] - uv[a * 2 + 1];
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-12) continue;
    // dP/du and dP/dv from the triangle's two edges
    let lu = 0, lv = 0;
    for (let k = 0; k < 3; k++) {
      const e1 = pos[b * 3 + k] - pos[a * 3 + k], e2 = pos[c * 3 + k] - pos[a * 3 + k];
      const pu = (e1 * dv2 - e2 * dv1) / det, pv = (e2 * du1 - e1 * du2) / det;
      lu += pu * pu;
      lv += pv * pv;
    }
    us.push(Math.sqrt(lu));
    vs.push(Math.sqrt(lv));
  }
  const med = (x) => (x.length ? x.sort((p, q) => p - q)[Math.floor(x.length / 2)] : 4);
  return { u: med(us), v: med(vs) };
}

export const repeatsFor = (k, tileMetres) => Math.max(1, Math.round(k / tileMetres));

export function bakeSheet({ size, unique, detail, repeats, strength = 1, relief = 1 }) {
  const [ru, rv] = Array.isArray(repeats) ? repeats : [repeats, repeats];
  const N = size * size;
  const color = new Uint8Array(N * 4);
  const normal = new Uint8Array(N * 4);
  const orm = new Uint8Array(N * 4);
  const dc = [0, 0, 0, 0], dn = [0, 0, 0, 0], da = [0, 0, 0, 0];
  const { mean } = detail;
  const uc = unique.color.data, un = unique.normal?.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      const du = ((x + 0.5) / size) * ru, dv = ((y + 0.5) / size) * rv;
      sample(detail.color, du, dv, dc);
      sample(detail.normal, du, dv, dn);
      sample(detail.arm, du, dv, da);
      // colour: the sheet's stains, the scan's grain (the scan over its own mean)
      for (let c = 0; c < 3; c++) {
        const g = 1 + (dc[c] / mean[c] - 1) * strength;
        color[o + c] = Math.max(0, Math.min(255, Math.round(uc[o + c] * g)));
      }
      color[o + 3] = 255;
      const a = un ? unit(dec(un[o] / 255), dec(un[o + 1] / 255), dec(un[o + 2] / 255)) : [0, 0, 1];
      const b = unit(dec(dn[0]) * relief, dec(dn[1]) * relief, dec(dn[2]));
      const n = rnm(a, b);
      normal[o] = Math.round((n[0] * 0.5 + 0.5) * 255);
      normal[o + 1] = Math.round((n[1] * 0.5 + 0.5) * 255);
      normal[o + 2] = Math.round((n[2] * 0.5 + 0.5) * 255);
      normal[o + 3] = 255;
      // occlusion, roughness, metalness (glTF's packing): the scan's, roughened
      // where the sheet's smoothness (its alpha) says the plaster is rough
      const smooth = unique.alpha ? uc[o + 3] / 255 : 0.3;
      orm[o] = Math.round(da[0] * 255);
      orm[o + 1] = Math.round(Math.min(1, Math.max(0.05, da[1] * 0.7 + (1 - smooth) * 0.3)) * 255);
      orm[o + 2] = 0;
      orm[o + 3] = 255;
    }
  }
  return { color, normal, orm };
}
