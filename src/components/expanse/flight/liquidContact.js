// A 128 m neighbourhood in the flight's chart, independent of render origin.
// Stamp the waterline itself, including vertical sides of instanced rocks.
// Terrain skirts close cracks between leaves and aren't actual banks.
import * as T from 'three';

const N = 256, WIDTH = 128, STEP = WIDTH / N;
const PAD = WIDTH / 2 + 4;
export function liquidContact(scene, level) {
  const data = new Uint8Array(N * N);
  const texture = new T.DataTexture(data, N, N, T.RedFormat);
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
      const k = j * N + i;
      data[k] = Math.max(data[k], 255 * (1 - d / (r * r)));
    }
  }
  function cut(u, v, w) {
    p.lerpVectors(u, v, (level - u.y) / (v.y - u.y));
    q.lerpVectors(u, w, (level - u.y) / (w.y - u.y));
    stamp(p, q);
  }
  function slice(g, rock) {
    const pos = g.attributes.position, index = g.index;
    const n = index ? index.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(matrix);
      b.fromBufferAttribute(pos, index ? index.getX(i + 1) : i + 1).applyMatrix4(matrix);
      c.fromBufferAttribute(pos, index ? index.getX(i + 2) : i + 2).applyMatrix4(matrix);
      const x = a.y > level, y = b.y > level, z = c.y > level;
      if (x === y && y === z) continue;
      if (!rock && (b.x - a.x) * (c.z - a.z) === (c.x - a.x) * (b.z - a.z)) continue;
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
    texture, centre,
    update(x, z) {
      const cx = Math.round(x / 16) * 16, cz = Math.round(z / 16) * 16;
      const root = scene.children.find(o => o.name === 'flight-ground');
      const parts = [];
      let key = cx + '/' + cz;
      for (const o of root?.children ?? []) {
        if (!o.visible) continue;
        if (o.isInstancedMesh && o.name === 'flight-rock') {
          key += '/r' + o.id + ':' + o.instanceMatrix.version;
        } else {
          if (o.material?.name !== 'flight-ground') continue;
          const box = o.geometry.boundingBox;
          if (!box || box.min.y > level || box.max.y < level ||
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
