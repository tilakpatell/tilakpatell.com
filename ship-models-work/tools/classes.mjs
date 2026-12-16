// classes.mjs <glb…>  in place: the metal-rough map to the light lead's material classes (#2900 comment 7761499752, item 3):
// metalness 0 or 1 (B > 0.5 is metal); roughness (G) per class stretched from its own 2nd–98th percentile into
// paint 0.35–0.75 and bare metal 0.15–0.45, so the map keeps its variation but sits in its class's range.
// The naboo skiff's chrome (all metal) lands in the metal range. Factors set to 1. Prints each file's means after.
import { createRequire } from 'node:module';
const ROOT = '/home/user/tilakpatell.com';
const sharp = createRequire(`${ROOT}/package.json`)('sharp');
const { io } = await import(`${ROOT}/scripts/gen3d/web.mjs`);
const nio = await io();
// --painted: the subject is painted (a gun, a hull), so a map that would read mostly metal has its cut raised
const PAINTED = process.argv.includes('--painted');
const RANGE = { paint: [0.35, 0.75], metal: [0.15, 0.45] };
const pct = (h, n, q) => { let c = 0; for (let i = 0; i < 256; i++) { c += h[i]; if (c >= q * n) return i / 255; } return 1; };
for (const f of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  const doc = await nio.read(f);
  const done = new Set();
  for (const m of doc.getRoot().listMaterials()) {
    m.setMetallicFactor(1).setRoughnessFactor(1);
    const t = m.getMetallicRoughnessTexture();
    if (!t || done.has(t)) continue;
    done.add(t);
    const { data, info } = await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const ch = info.channels;
    // the metal cut: B over 0.5, unless that would make most of the map metal (a painted gun Meshy left at B ~0.6
    // everywhere): then the 80th percentile of B, so paint stays paint and the brightest fifth reads as bare metal
    const bh = new Float64Array(256); let tot0 = 0; for (let i = 0; i < data.length; i += ch) { bh[data[i + 2]]++; tot0++; }
    let over = 0; for (let v = 128; v < 256; v++) over += bh[v];
    let cut = 127; if (PAINTED && over / tot0 > 0.4) { let c = 0; for (let v = 0; v < 256; v++) { c += bh[v]; if (c >= 0.8 * tot0) { cut = Math.max(127, v); break; } } }
    const hist = { paint: new Float64Array(256), metal: new Float64Array(256) }, n = { paint: 0, metal: 0 };
    for (let i = 0; i < data.length; i += ch) { const k = data[i + 2] > cut ? 'metal' : 'paint'; hist[k][data[i + 1]]++; n[k]++; }
    const lim = Object.fromEntries(Object.keys(RANGE).map((k) => [k, n[k] ? [pct(hist[k], n[k], 0.02), pct(hist[k], n[k], 0.98)] : [0, 1]]));
    let sum = { paint: 0, metal: 0 };
    for (let i = 0; i < data.length; i += ch) {
      const k = data[i + 2] > cut ? 'metal' : 'paint';
      const [a, b] = lim[k], [lo, hi] = RANGE[k];
      const x = Math.min(1, Math.max(0, (data[i + 1] / 255 - a) / Math.max(1e-3, b - a)));
      const r = lo + x * (hi - lo);
      data[i + 1] = Math.round(r * 255); data[i + 2] = k === 'metal' ? 255 : 0; data[i] = 255;
      sum[k] += r;
    }
    const out = await sharp(data, { raw: { width: info.width, height: info.height, channels: ch } }).webp({ quality: 92 }).toBuffer();
    t.setImage(out).setMimeType('image/webp');
    const tot = n.paint + n.metal;
    console.log(`${f.split('/').pop()}: metal ${(100 * n.metal / tot).toFixed(1)}% of texels; paint rough ${n.paint ? (sum.paint / n.paint).toFixed(2) : '-'} (from ${lim.paint.map((v) => v.toFixed(2)).join('–')}), metal rough ${n.metal ? (sum.metal / n.metal).toFixed(2) : '-'} (from ${lim.metal.map((v) => v.toFixed(2)).join('–')})`);
  }
  await nio.write(f, doc);
}
