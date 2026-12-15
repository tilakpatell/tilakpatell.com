// A 128 m neighbourhood in the flight's chart, independent of render origin.
// Stamp the waterline itself, including vertical sides of instanced rocks.
// Terrain skirts close cracks between leaves and aren't actual banks.
// A sea also keeps a wider, coarser chart of its bed alone (FAR: 512 m at 2 m a texel), so the
// shallows and their colour reach the whole beach in view, not only the water round the ship.
//
//   liquidContact(scene, level, { depth, width, n, bank }?) → { texture, centre, width, update(x, z) }
import * as T from 'three';

export const BED_LIMIT = 12; // metres. Below this the deep pigment dominates.
export const NEAR = { width: 128, n: 256 };
export const FAR = { width: 512, n: 256 };

export function liquidContact(scene, level, { depth = false, width: WIDTH = NEAR.width, n: N = NEAR.n, bank = true } = {}) {
  const STEP = WIDTH / N;
  const PAD = WIDTH / 2 + 4;
  // (the chart is redrawn when the ship has crossed an eighth of it: 16 m for the near one)
  const SNAP = WIDTH / 8;
  const stride = depth ? 2 : 1;
  const data = new Uint8Array(stride * N * N);
  const texture = new T.DataTexture(data, N, N, depth ? T.RGFormat : T.RedFormat);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.name = 'flight-liquid-contact';
  const centre = new T.Vector2();
  const matrix = new T.Matrix4();
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  const p = new T.Vector3(), q = new T.Vector3();
  let previous;

  function stamp(start, end) {
    const x = (start.x - centre.x) / STEP + (N - 1) / 2;
    const y = (start.z - centre.y) / STEP + (N - 1) / 2;
    const dx = (end.x - start.x) / STEP, dy = (end.z - start.z) / STEP;
    const r = 7;
    const left = Math.max(0, Math.floor(x + Math.min(dx, 0) - r));
    const right = Math.min(N - 1, Math.ceil(x + Math.max(dx, 0) + r));
    const bottom = Math.max(0, Math.floor(y + Math.min(dy, 0) - r));
    const top = Math.min(N - 1, Math.ceil(y + Math.max(dy, 0) + r));
    const inv = 1 / Math.max(.000001, dx * dx + dy * dy);
    for (let j = bottom; j <= top; j++) for (let i = left; i <= right; i++) {
      const t = Math.max(0, Math.min(1, ((i - x) * dx + (j - y) * dy) * inv));
      const d = (i - x - t * dx) ** 2 + (j - y - t * dy) ** 2;
      const k = (j * N + i) * stride;
      data[k] = Math.max(data[k], 255 * (1 - d / (r * r)));
    }
  }
  function cut(u, v, w) {
    if (!bank) return;
    p.lerpVectors(u, v, (level - u.y) / (v.y - u.y));
    q.lerpVectors(u, w, (level - u.y) / (w.y - u.y));
    stamp(p, q);
  }
  // Rasterise only the part of a visible terrain triangle inside the
  // contact texture. Green goes from 255 at the waterline to 1 at depth.
  // Zero means no terrain yet. At tile overlaps retain the upper surface.
  function bed(area) {
    const left = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) - centre.x) / STEP + (N - 1) / 2));
    const right = Math.min(N - 1, Math.floor((Math.max(a.x, b.x, c.x) - centre.x) / STEP + (N - 1) / 2));
    if (right < left) return;
    const bottom = Math.max(0, Math.ceil((Math.min(a.z, b.z, c.z) - centre.y) / STEP + (N - 1) / 2));
    const top = Math.min(N - 1, Math.floor((Math.max(a.z, b.z, c.z) - centre.y) / STEP + (N - 1) / 2));
    if (top < bottom) return;
    const dx = centre.x + (left - (N - 1) / 2) * STEP - a.x;
    const ux = (c.z - a.z) / area, uz = (a.x - c.x) / area;
    const vx = (a.z - b.z) / area, vz = (b.x - a.x) / area;
    for (let j = bottom; j <= top; j++) {
      const dz = centre.y + (j - (N - 1) / 2) * STEP - a.z;
      let u = dx * ux + dz * uz, v = dx * vx + dz * vz;
      for (let i = left; i <= right; i++, u += STEP * ux, v += STEP * vx) {
        if (u < -1e-7 || v < -1e-7 || u + v > 1.0000001) continue;
        const h = a.y + u * (b.y - a.y) + v * (c.y - a.y);
        const k = 2 * (j * N + i) + 1;
        data[k] = Math.max(data[k], 1, 255 - Math.round(254 * Math.max(0, level - h) / BED_LIMIT));
      }
    }
  }
  function slice(g, rock) {
    const pos = g.attributes.position, index = g.index;
    const n = index ? index.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(matrix);
      b.fromBufferAttribute(pos, index ? index.getX(i + 1) : i + 1).applyMatrix4(matrix);
      c.fromBufferAttribute(pos, index ? index.getX(i + 2) : i + 2).applyMatrix4(matrix);
      const x = a.y > level, y = b.y > level, z = c.y > level;
      if (!rock && !(x && y && z)) {
        const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
        if (area === 0) continue;
        if (depth) bed(area);
      }
      if (x === y && y === z) continue;
      if (x === y) cut(c, a, b);
      else if (x === z) cut(b, a, c);
      else cut(a, b, c);
    }
  }
  function rocks(mesh) {
    const g = mesh.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const bound = g.boundingSphere;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const r = bound.radius * matrix.getMaxScaleOnAxis();
      if (!r) continue;
      p.copy(bound.center).applyMatrix4(matrix);
      if (Math.abs(p.y - level) > r || Math.abs(p.x - centre.x) > PAD + r || Math.abs(p.z - centre.y) > PAD + r) continue;
      slice(g, true);
    }
  }
  return {
    texture, centre, width: WIDTH,
    update(x, z) {
      const cx = Math.round(x / SNAP) * SNAP, cz = Math.round(z / SNAP) * SNAP;
      const root = scene.children.find(o => o.name === 'flight-ground');
      const parts = [];
      let key = cx + '/' + cz;
      for (const o of root?.children ?? []) {
        if (!o.visible) continue;
        if (o.isInstancedMesh && o.name === 'flight-rock') {
          // (a rock stands in the bank's chart alone: the bed's is the ground's)
          if (!bank) continue;
          key += '/r' + o.id + ':' + o.instanceMatrix.version;
        } else {
          if (o.material?.name !== 'flight-ground') continue;
          const box = o.geometry.boundingBox;
          if (!box || o.position.y + box.min.y > level || (!depth && o.position.y + box.max.y < level) ||
            o.position.x + box.max.x < cx - PAD || o.position.x + box.min.x > cx + PAD ||
            o.position.z + box.max.z < cz - PAD || o.position.z + box.min.z > cz + PAD) continue;
          key += '/' + o.id;
        }
        parts.push(o);
      }
      if (previous === key) return;
      previous = key;
      centre.set(cx, cz);
      data.fill(0);
      for (const o of parts) {
        if (o.isInstancedMesh) rocks(o);
        else {
          matrix.makeTranslation(o.position.x, o.position.y, o.position.z);
          slice(o.geometry, false);
        }
      }
      texture.needsUpdate = true;
    },
  };
}
