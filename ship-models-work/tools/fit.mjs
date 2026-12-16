// fit.mjs <new.glb> <old.glb> <out.glb>  → the new model turned (one of 8: yaw by 90°, optionally mirrored-free flips about y) to
// match the old file's silhouette from above and the side, scaled to the old box's longest side, centred on the old box.
import { dequantize } from '/home/user/tilakpatell.com/node_modules/@gltf-transform/functions/dist/index.js';
import { Matrix4, Vector3 } from '/home/user/tilakpatell.com/node_modules/three/build/three.module.js';
const ROOT = '/home/user/tilakpatell.com';
const { io } = await import(`${ROOT}/scripts/gen3d/web.mjs`);
const [nw, old, out] = process.argv.slice(2);
const nio = await io();
function points(doc, max = 60000) {
  const pts = [];
  for (const scene of doc.getRoot().listScenes()) scene.traverse((node) => {
    const mesh = node.getMesh(); if (!mesh) return;
    const m = new Matrix4().fromArray(node.getWorldMatrix());
    for (const p of mesh.listPrimitives()) {
      const a = p.getAttribute('POSITION'); const n = a.getCount(); const step = Math.max(1, Math.floor(n / max));
      const v = [0, 0, 0];
      for (let i = 0; i < n; i += step) { a.getElement(i, v); const w = new Vector3(...v).applyMatrix4(m); pts.push([w.x, w.y, w.z]); }
    }
  });
  return pts;
}
const box = (pts) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of pts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } return { lo, hi, size: hi.map((h, k) => h - lo[k]), c: hi.map((h, k) => (h + lo[k]) / 2) }; };
const G = 48;
function grid(pts, b, ax, ay) { const g = new Uint8Array(G * G); const s = Math.max(...b.size); for (const p of pts) { const x = Math.floor(((p[ax] - b.c[ax]) / s + 0.5) * (G - 1)); const y = Math.floor(((p[ay] - b.c[ay]) / s + 0.5) * (G - 1)); if (x >= 0 && y >= 0 && x < G && y < G) g[y * G + x] = 1; } return g; }
const iou = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { i += a[k] & b[k]; u += a[k] | b[k]; } return i / u; };
const od = await nio.read(old); await od.transform(dequantize());
const nd = await nio.read(nw); await nd.transform(dequantize());
const op = points(od), ob = box(op);
const np = points(nd);
const oTop = grid(op, ob, 0, 2), oSide = grid(op, ob, 2, 1), oFront = grid(op, ob, 0, 1);
let best = null;
for (const flip of [false, true]) for (let k = 0; k < 4; k++) {
  const r = new Matrix4().makeRotationY((k * Math.PI) / 2); if (flip) r.premultiply(new Matrix4().makeRotationZ(Math.PI));
  const tp = np.map((p) => { const w = new Vector3(...p).applyMatrix4(r); return [w.x, w.y, w.z]; }); const tb = box(tp);
  const score = iou(grid(tp, tb, 0, 2), oTop) + iou(grid(tp, tb, 2, 1), oSide) + iou(grid(tp, tb, 0, 1), oFront);
  console.log(`yaw ${k * 90}${flip ? ' upside-down' : ''}: ${score.toFixed(3)}`);
  if (!best || score > best.score) best = { k, flip, score, r, tb };
}
const s = Math.max(...ob.size) / Math.max(...best.tb.size);
const m = new Matrix4().makeTranslation(...ob.c).multiply(new Matrix4().makeScale(s, s, s)).multiply(new Matrix4().makeTranslation(...best.tb.c.map((v) => -v))).multiply(best.r);
const root = nd.getRoot(); const scene = root.getDefaultScene() ?? root.listScenes()[0];
const holder = nd.createNode('fit').setMatrix(m.toArray());
for (const c of scene.listChildren()) { scene.removeChild(c); holder.addChild(c); }
scene.addChild(holder);
await nio.write(out, nd);
console.log(JSON.stringify({ chosen: `${best.k * 90}${best.flip ? ' flipped' : ''}`, score: +best.score.toFixed(3), scale: +s.toFixed(3), old: ob.size.map((v) => +v.toFixed(2)), new: best.tb.size.map((v) => +(v * s).toFixed(2)) }));
