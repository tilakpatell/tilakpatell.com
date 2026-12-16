// mask.mjs <in.glb> <out.glb>: flatten normal and settle roughness where the colour map is skin, eye-white or hair (a cartoon face stays clean)
import fs from 'node:fs'; import { createRequire } from 'node:module';
import { io } from '/home/user/tilakpatell.com/scripts/gen3d/web.mjs';
const sharp = createRequire('/home/user/tilakpatell.com/')('sharp');
const [inF, outF, hairArg = 'blue'] = process.argv.slice(2);
const nio = await io(); const doc = await nio.read(inF);
const m = doc.getRoot().listMaterials()[0];
const raw = async (t, w, h) => sharp(Buffer.from(t.getImage())).resize(w, h, { fit: 'fill' }).removeAlpha().raw().toBuffer();
const colT = m.getBaseColorTexture(); const meta = await sharp(Buffer.from(colT.getImage())).metadata();
const W = meta.width, H = meta.height;
const col = await raw(colT, W, H), nor = await raw(m.getNormalTexture(), W, H), mr = await raw(m.getMetallicRoughnessTexture(), W, H);
let masked = 0;
const mask = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) {
  const r = col[i * 3] / 255, g = col[i * 3 + 1] / 255, b = col[i * 3 + 2] / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx ? (mx - mn) / mx : 0;
  let h = 0; if (mx !== mn) { h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; h *= 60; if (h < 0) h += 360; }
  const skin = (h < 45 || h > 340) && s > 0.06 && s < 0.5 && mx > 0.45;
  const hair = hairArg === 'blue' ? h > 170 && h < 215 && s > 0.15 && mx > 0.5 : hairArg === 'brown' ? h > 15 && h < 45 && s > 0.35 && mx < 0.45 && mx > 0.12 : false;
  mask[i] = skin || hair ? 1 : 0;
}
// and every triangle bound to the head, neck or hands (by its strongest joint), drawn into the mask in UV space
const FLAT = /^(head|neck|Head|Neck|head_end|headfront|HeadEnd|LeftHand|RightHand)/;
const skin0 = doc.getRoot().listSkins()[0]; const jn = skin0 ? skin0.listJoints().map((j) => j.getName()) : [];
let tri = 0;
for (const me of doc.getRoot().listMeshes()) for (const p of me.listPrimitives()) {
  const J = p.getAttribute('JOINTS_0'), Wt = p.getAttribute('WEIGHTS_0'), UV = p.getAttribute('TEXCOORD_0'), I = p.getIndices(); if (!J || !UV) continue;
  const flat = new Uint8Array(UV.getCount()); const j = [], w = [];
  for (let v = 0; v < UV.getCount(); v++) { J.getElement(v, j); Wt.getElement(v, w); let bi = 0; for (let q = 1; q < 4; q++) if (w[q] > w[bi]) bi = q; flat[v] = FLAT.test(jn[j[bi]] ?? '') ? 1 : 0; }
  const n = I ? I.getCount() : UV.getCount(); const u = [], a = [], b = [], c = [];
  for (let t = 0; t < n; t += 3) {
    const ia = I ? I.getScalar(t) : t, ib = I ? I.getScalar(t + 1) : t + 1, ic = I ? I.getScalar(t + 2) : t + 2;
    if (flat[ia] + flat[ib] + flat[ic] < 2) continue; tri++;
    UV.getElement(ia, a); UV.getElement(ib, b); UV.getElement(ic, c);
    const P = [a, b, c].map(([x, y]) => [x * W, y * H]);
    const x0 = Math.max(0, Math.floor(Math.min(...P.map((q) => q[0]))) - 1), x1 = Math.min(W - 1, Math.ceil(Math.max(...P.map((q) => q[0]))) + 1);
    const y0 = Math.max(0, Math.floor(Math.min(...P.map((q) => q[1]))) - 1), y1 = Math.min(H - 1, Math.ceil(Math.max(...P.map((q) => q[1]))) + 1);
    const ar = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]); if (Math.abs(ar) < 1e-9) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const l1 = ((P[1][0] - px) * (P[2][1] - py) - (P[2][0] - px) * (P[1][1] - py)) / ar, l2 = ((P[2][0] - px) * (P[0][1] - py) - (P[0][0] - px) * (P[2][1] - py)) / ar, l3 = 1 - l1 - l2;
      if (l1 >= -0.02 && l2 >= -0.02 && l3 >= -0.02) mask[y * W + x] = 1;
    }
  }
}
console.log('triangles kept flat by joint:', tri);
if (process.env.ALL) mask.fill(1);
const STRIP = +(process.env.STRIP ?? 0); for (let y = 0; y < Math.round(STRIP * H); y++) for (let x = 0; x < W; x++) mask[y * W + x] = 1;
// soften the mask edge (a 5 px box, twice)
const blur = (a) => { const o = new Float32Array(a.length); for (let y = 0; y < H; y++) { let acc = 0; for (let x = -3; x < W; x++) { if (x + 3 < W) acc += a[y * W + x + 3]; if (x - 3 >= 0) acc -= a[y * W + x - 3]; if (x >= 0) o[y * W + x] = acc / 7; } } const p = new Float32Array(a.length); for (let x = 0; x < W; x++) { let acc = 0; for (let y = -3; y < H; y++) { if (y + 3 < H) acc += o[(y + 3) * W + x]; if (y - 3 >= 0) acc -= o[(y - 3) * W + x]; if (y >= 0) p[y * W + x] = acc / 7; } } return p; };
const k = blur(blur(mask));
for (let i = 0; i < W * H; i++) {
  const t = k[i]; if (t > 0.5) masked++;
  nor[i * 3] = Math.round(nor[i * 3] * (1 - t) + 128 * t); nor[i * 3 + 1] = Math.round(nor[i * 3 + 1] * (1 - t) + 128 * t); nor[i * 3 + 2] = Math.round(nor[i * 3 + 2] * (1 - t) + 255 * t);
  mr[i * 3 + 1] = Math.round(mr[i * 3 + 1] * (1 - t) + 204 * t); // roughness 0.8 on skin and hair, as the body had
  mr[i * 3 + 2] = Math.round(mr[i * 3 + 2] * (1 - t)); // no metal on skin and hair
}
const enc = (b) => sharp(b, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 90 }).toBuffer();
m.getNormalTexture().setImage(await enc(nor)).setMimeType('image/webp');
m.getMetallicRoughnessTexture().setImage(await enc(mr)).setMimeType('image/webp');
fs.writeFileSync(outF, await nio.writeBinary(doc));
console.log(outF, `${(fs.statSync(outF).size / 1e6).toFixed(1)} MB; masked ${(100 * masked / (W * H)).toFixed(1)}% of the map`);
