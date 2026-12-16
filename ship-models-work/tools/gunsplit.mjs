// gunsplit.mjs <in.glb> <out.glb> [--base 0.16]
// A fused generated gun cut into the parts a mount moves, by geometry alone, UVs and maps kept:
//   gun (root) ── base (mesh, fixed)
//               └ turret (node at the yaw pivot: the base's centre, at the base's top; yaws about y)
//                   ├ turret mesh
//                   └ barrels (node at the trunnion: the house front, the barrels' mean height; pitches about x)
//                       ├ barrels mesh
//                       └ muzzle-0 … muzzle-n (empty nodes at each barrel's tip, the bolt's start)
// The barrels are found as the thin protrusion: of the four horizontal directions, the one whose end is
// least filled across. The model is turned so they point along −z (the capital frame's bow) and stood on y = 0,
// centred on the base. The house front is the first slice from that end that is more than half as filled
// as the fullest slice. The base is every triangle in the bottom `base` of the height outside the barrels.
// Barrels are counted by the gaps across the barrel region (one muzzle each).
import { createRequire } from 'node:module';
const ROOT = '/home/user/tilakpatell.com';
const { io } = await import(`${ROOT}/scripts/gen3d/web.mjs`);
const req = createRequire(`${ROOT}/package.json`);
const { Matrix4, Vector3 } = await import(`${ROOT}/node_modules/three/build/three.module.js`);
const { dequantize, prune } = await import(`${ROOT}/node_modules/@gltf-transform/functions/dist/index.js`);
const argv = process.argv.slice(2);
const [inp, outp] = argv;
const BASE = Number(argv[argv.indexOf('--base') + 1] || 0.16) || 0.16;
const nio = await io();
const doc = await nio.read(inp);
await doc.transform(dequantize());
const root = doc.getRoot();
const scene = root.getDefaultScene() ?? root.listScenes()[0];
// every primitive, in world space (positions baked into the mesh, so parts can be re-parented freely)
const prims = [];
scene.traverse((node) => {
  const mesh = node.getMesh(); if (!mesh) return;
  const m = new Matrix4().fromArray(node.getWorldMatrix());
  for (const p of mesh.listPrimitives()) prims.push({ p, m, node });
});
if (!prims.length) throw new Error('no mesh');
const pts = [];
for (const { p, m } of prims) {
  const a = p.getAttribute('POSITION'); const v = [0, 0, 0];
  for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); const w = new Vector3(...v).applyMatrix4(m); a.setElement(i, [w.x, w.y, w.z]); pts.push([w.x, w.y, w.z]); }
  const nrm = p.getAttribute('NORMAL');
  if (nrm) { const nm = new Matrix4().extractRotation(m); for (let i = 0; i < nrm.getCount(); i++) { nrm.getElement(i, v); const w = new Vector3(...v).applyMatrix4(nm).normalize(); nrm.setElement(i, [w.x, w.y, w.z]); } }
}
for (const { node } of prims) node.setMatrix(new Matrix4().toArray());
const box = (P) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const q of P) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } return { lo, hi }; };
const B = box(pts);
// fill profile along an axis: for each of N slices, the share of M cells across (the other horizontal axis) that hold a point
const N = 60, M = 60;
function profile(ax, other) {
  const occ = Array.from({ length: N }, () => new Uint8Array(M));
  for (const q of pts) {
    const i = Math.min(N - 1, Math.floor(((q[ax] - B.lo[ax]) / (B.hi[ax] - B.lo[ax])) * N));
    const j = Math.min(M - 1, Math.floor(((q[other] - B.lo[other]) / (B.hi[other] - B.lo[other])) * M));
    occ[i][j] = 1;
  }
  return occ.map((r) => r.reduce((s, x) => s + x, 0) / M);
}
const cand = [];
for (const [ax, other] of [[0, 2], [2, 0]]) {
  const f = profile(ax, other);
  const ends = { [-1]: f.slice(0, 6), [1]: f.slice(N - 6) };
  for (const dir of [-1, 1]) cand.push({ ax, other, dir, f, end: ends[dir].reduce((s, x) => s + x, 0) / 6 });
}
cand.sort((a, b) => a.end - b.end);
// --along x-|x+|z-|z+ takes the barrels' direction as given (the finest cut's, so every cut of a gun agrees)
const ALONG = argv.includes('--along') ? argv[argv.indexOf('--along') + 1] : null;
const pick = ALONG ? cand.find((c) => 'xz'[c.ax / 2] === ALONG[0] && (c.dir > 0 ? '+' : '-') === ALONG[1]) : cand[0];
const { ax, other, dir, f } = pick;
const fmax = Math.max(...f);
// walk from the barrel end inward to the house front
let front = null;
for (let s = 0; s < N; s++) {
  const i = dir > 0 ? N - 1 - s : s;
  if (f[i] > 0.5 * fmax) { front = B.lo[ax] + ((dir > 0 ? i + 1 : i) / N) * (B.hi[ax] - B.lo[ax]); break; }
}
const len = (B.hi[ax] - B.lo[ax]);
const inBarrel = (q) => (dir > 0 ? q[ax] > front : q[ax] < front);
const baseTop = B.lo[1] + BASE * (B.hi[1] - B.lo[1]);
// barrels: connected clusters of the cross-section (the other axis × height) near the tips, one muzzle each
const bp = pts.filter(inBarrel);
const tipEnd = dir > 0 ? Math.max(...bp.map((q) => q[ax])) : Math.min(...bp.map((q) => q[ax]));
const near = bp.filter((q) => Math.abs(q[ax] - tipEnd) < 0.2 * Math.abs(tipEnd - front));
const G2 = 18, gb = box(near.length ? near : bp);
const cell = (q) => [Math.min(G2 - 1, Math.floor(((q[other] - gb.lo[other]) / Math.max(1e-6, gb.hi[other] - gb.lo[other])) * G2)), Math.min(G2 - 1, Math.floor(((q[1] - gb.lo[1]) / Math.max(1e-6, gb.hi[1] - gb.lo[1])) * G2))];
const occ = new Int32Array(G2 * G2).fill(-1);
for (const q of near) { const [a, b] = cell(q); occ[b * G2 + a] = 0; }
let label = 0; const sizes = [];
for (let k = 0; k < occ.length; k++) { if (occ[k] !== 0) continue; label++; let n = 0; const st = [k]; occ[k] = label; while (st.length) { const c = st.pop(); n++; const x = c % G2, y = (c / G2) | 0; for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= G2 || yy >= G2) continue; const kk = yy * G2 + xx; if (occ[kk] === 0) { occ[kk] = label; st.push(kk); } } } sizes[label] = n; }
const groupsOf = new Map();
for (const q of near) { const [a, b] = cell(q); const l = occ[b * G2 + a]; if (!groupsOf.has(l)) groupsOf.set(l, []); groupsOf.get(l).push(q); }
const MUZZLES = argv.includes('--muzzles') ? Number(argv[argv.indexOf('--muzzles') + 1]) : 0;
let tips0 = [...groupsOf.values()].filter((g) => g.length > near.length * 0.08).map((g) => { const c = g.reduce((s, q) => [s[0] + q[0], s[1] + q[1], s[2] + q[2]], [0, 0, 0]).map((v) => v / g.length); const tip = [...c]; tip[ax] = tipEnd; return { tip, y: c[1] }; });
// with --muzzles N: N centres by k-means over the tip points in the cross-section (a fixed count for every cut)
let tips = tips0;
if (MUZZLES) {
  const P2 = near.map((q) => [q[other], q[1]]);
  const s0 = [...P2].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cen = Array.from({ length: MUZZLES }, (_, i) => s0[Math.floor(((i + 0.5) / MUZZLES) * s0.length)]);
  for (let it = 0; it < 30; it++) {
    const acc = cen.map(() => [0, 0, 0]);
    for (const q of P2) { let bi = 0, bd = Infinity; cen.forEach((c, i) => { const d = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2; if (d < bd) { bd = d; bi = i; } }); acc[bi][0] += q[0]; acc[bi][1] += q[1]; acc[bi][2]++; }
    cen = cen.map((c, i) => (acc[i][2] ? [acc[i][0] / acc[i][2], acc[i][1] / acc[i][2]] : c));
  }
  tips = cen.map(([o, y]) => { const tip = [0, y, 0]; tip[other] = o; tip[ax] = tipEnd; return { tip, y }; });
}
const trunnionY = tips.length ? tips.reduce((s, t) => s + t.y, 0) / tips.length : (B.lo[1] + B.hi[1]) / 2;
// the frame: barrels along −z, base centre at the origin on y = 0
const basePts = pts.filter((q) => q[1] < baseTop && !inBarrel(q));
const bb = basePts.length ? box(basePts) : B;
const cx = (bb.lo[0] + bb.hi[0]) / 2, cz = (bb.lo[2] + bb.hi[2]) / 2;
// rotation taking (ax, dir) to −z
const yaw = ax === 2 ? (dir > 0 ? Math.PI : 0) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
const toFrame = new Matrix4().makeRotationY(yaw).multiply(new Matrix4().makeTranslation(-cx, -B.lo[1], -cz));
const P = (q) => { const w = new Vector3(...q).applyMatrix4(toFrame); return [w.x, w.y, w.z]; };
const pivotYaw = P([cx, baseTop, cz]); pivotYaw[0] = 0; pivotYaw[2] = 0;
const frontPt = [cx, trunnionY, cz]; frontPt[ax] = front; const pivotPitch = P(frontPt); pivotPitch[0] = 0;
// split each primitive's triangles into three sets by centroid
const material = prims[0].p.getMaterial();
const groups = { base: [], turret: [], barrels: [] };
for (const { p } of prims) {
  const pos = p.getAttribute('POSITION'); const idx = p.getIndices();
  const tri = idx ? idx.getArray() : Uint32Array.from({ length: pos.getCount() }, (_, i) => i);
  const v = [0, 0, 0]; const sets = { base: [], turret: [], barrels: [] };
  for (let t = 0; t < tri.length; t += 3) {
    const c = [0, 0, 0];
    for (let k = 0; k < 3; k++) { pos.getElement(tri[t + k], v); c[0] += v[0] / 3; c[1] += v[1] / 3; c[2] += v[2] / 3; }
    const g = inBarrel(c) ? 'barrels' : c[1] < baseTop ? 'base' : 'turret';
    sets[g].push(tri[t], tri[t + 1], tri[t + 2]);
  }
  for (const g of Object.keys(sets)) if (sets[g].length) groups[g].push({ p, idx: sets[g] });
}
// move every vertex into its part's own frame: base in the gun frame, turret about the yaw pivot, barrels about the trunnion
const partOrigin = { base: [0, 0, 0], turret: pivotYaw, barrels: pivotPitch };
const parentOrigin = { base: [0, 0, 0], turret: [0, 0, 0], barrels: pivotYaw };
const meshes = {};
for (const g of Object.keys(groups)) {
  const mesh = doc.createMesh(g);
  for (const { p, idx } of groups[g]) {
    const q = doc.createPrimitive().setMaterial(p.getMaterial() ?? material);
    for (const sem of p.listSemantics()) {
      const a = p.getAttribute(sem); const used = [...new Set(idx)].sort((x, y) => x - y); const remap = new Map(used.map((o, n) => [o, n]));
      const el = a.getElementSize(); const arr = new Float32Array(used.length * el); const v = new Array(el).fill(0);
      used.forEach((o, n) => { a.getElement(o, v); if (sem === 'POSITION') { const w = P(v); for (let k = 0; k < 3; k++) arr[n * 3 + k] = w[k] - partOrigin[g][k]; } else if (sem === 'NORMAL') { const w = new Vector3(...v).applyMatrix4(new Matrix4().makeRotationY(yaw)); arr.set([w.x, w.y, w.z], n * 3); } else arr.set(v, n * el); });
      q.setAttribute(sem, doc.createAccessor().setType(a.getType()).setArray(arr));
      if (sem === 'POSITION') q.setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from(idx.map((o) => remap.get(o)))));
    }
    mesh.addPrimitive(q);
  }
  meshes[g] = mesh;
}
for (const { node } of prims) node.setMesh(null);
for (const c of scene.listChildren()) scene.removeChild(c);
const sub = (a, b) => a.map((v, k) => v - b[k]);
const gun = doc.createNode('gun');
const base = doc.createNode('base').setMesh(meshes.base);
const turret = doc.createNode('turret').setTranslation(pivotYaw);
const turretMesh = doc.createNode('turret-mesh').setMesh(meshes.turret);
const barrelsNode = doc.createNode('barrels').setTranslation(sub(pivotPitch, pivotYaw));
const barrelsMesh = doc.createNode('barrels-mesh').setMesh(meshes.barrels);
gun.addChild(base).addChild(turret); turret.addChild(turretMesh).addChild(barrelsNode); barrelsNode.addChild(barrelsMesh);
tips.forEach((t, i) => barrelsNode.addChild(doc.createNode(`muzzle-${i}`).setTranslation(sub(P(t.tip), pivotPitch))));
scene.addChild(gun);
await doc.transform(prune());
await nio.write(outp, doc);
const tri = (g) => groups[g].reduce((s, x) => s + x.idx.length / 3, 0);
console.log(JSON.stringify({ barrelsAlong: `${'xz'[ax / 2]}${dir > 0 ? '+' : '-'}`, barrels: tips.length, triangles: { base: tri('base'), turret: tri('turret'), barrels: tri('barrels') }, yawPivot: pivotYaw.map((v) => +v.toFixed(3)), trunnion: pivotPitch.map((v) => +v.toFixed(3)), size: B.hi.map((h, k) => +(h - B.lo[k]).toFixed(3)), front: +((Math.abs(front - (dir > 0 ? B.hi[ax] : B.lo[ax]))) / len).toFixed(2) }));
