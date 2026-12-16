// A software look at the city's rules and the ray walk alone, with no Astra and no GPU: one district
// from the air, shaded on the CPU in a couple of seconds. The lane's own check of form (massing,
// streets, shadows); never a proof frame and never shown as the site's picture.
// node scripts/city-look.mjs --kind core|high|mid|old|works --rise 1 --alt 900 --pitch -0.42 --yaw 0.6 --w 800 --out lab/city-look/district.png
import sharp from 'sharp';
import { gridOf } from '../src/astra/city/city.js';
import { districtAt, hubAt } from '../src/astra/city/districts.js';
import { cubePoint } from '../src/astra/city/lattice.js';
import { castDistrict } from '../src/astra/city/walk.js';
import { unit } from '../src/astra/city/hash.js';
import { skyShare } from '../src/astra/city/lights.js';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const W = Number(arg('w', 800)), H = Math.round(W * 9 / 16), rise = Number(arg('rise', 3)), alt = Number(arg('alt', 700)), pitch = Number(arg('pitch', -0.32)), want = arg('kind', 'core'), yaw = Number(arg('yaw', 0.6)), out = arg('out', 'lab/city-look/district.png');
const g = gridOf({ extent: 'planet', seed: 7, age: 0.7, rise }, 6120);
// A district of the kind asked, near a hub.
let district = null;
for (let i = 3; i < 60 && !district; i++) for (let j = 3; j < 60 && !district; j++) {
  const h = hubAt(cubePoint(5, i, j, g.ns), g); if (!h) continue;
  for (let k = 0; k < 400 && !district; k++) { const d = h.direction.map((x, n) => x + (unit(k, n, 5) - 0.5) * 0.004), l = Math.hypot(...d), at = districtAt(d.map((x) => x / l), g).district; if (at.kind === want && at.pattern) district = at; }
}
console.log(district.kind, 'value', district.value.toFixed(2), 'block', district.pattern.w, district.pattern.d, 'avenue', district.pattern.diagonal);
const cache = new Map();
const sun = (() => { const v = [0.55, 0.25, 0.5], l = Math.hypot(...v); return v.map((x) => x / l); })();
const eye = [-Math.cos(yaw) * 1500, -Math.sin(yaw) * 1500, alt];
const fwd = [Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)], right = [Math.sin(yaw), -Math.cos(yaw), 0];
const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
const tanF = Math.tan(45 * Math.PI / 360);
const sky = (d) => { const t = Math.max(0, d[2]); return [0.62 - 0.35 * t, 0.72 - 0.25 * t, 0.86 - 0.1 * t]; };
const horizon = [0.66, 0.72, 0.8];
const lit = (p, n) => { const q = [p[0] + n[0] * 0.05 + sun[0] * 0.05, p[1] + n[1] * 0.05 + sun[1] * 0.05, p[2] + n[2] * 0.05 + sun[2] * 0.05]; return castDistrict(district, g, q, sun, { reach: 2500, blocks: 80, cache }) ? 0 : 1; };
const px = Buffer.alloc(W * H * 3);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const u = (2 * (i + 0.5) / W - 1) * tanF * W / H, v = (1 - 2 * (j + 0.5) / H) * tanF;
  let d = [0, 1, 2].map((k) => fwd[k] + right[k] * u + up[k] * v); const l = Math.hypot(...d); d = d.map((x) => x / l);
  const hit = castDistrict(district, g, eye, d, { reach: 9000, blocks: 260, cache });
  const tg = d[2] < 0 ? -eye[2] / d[2] : Infinity;
  let col, t;
  if (hit && hit.t < tg) {
    t = hit.t; const p = eye.map((x, k) => x + d[k] * t), n = hit.normal, lot = hit.lot;
    const tint = 0.75 + 0.5 * unit(lot.id, 91), glassy = unit(lot.id, 92) < (district.kind === 'core' ? 0.6 : 0.25);
    let base = [0.5 * tint, 0.48 * tint, 0.45 * tint];
    if (n[2] > 0.5) base = [0.3 * tint, 0.3 * tint, 0.31 * tint];
    else {
      const along = Math.abs(n[0]) > Math.abs(n[1]) ? p[1] : p[0], storey = district.law.storey;
      const fy = ((p[2] - 5) / storey) % 1, fx = (along / 3.2) % 1, win = p[2] > 5 && fy > 0.25 && fy < 0.85 && Math.abs(((fx + 1) % 1) - 0.5) < (glassy ? 0.46 : 0.3);
      if (win) { const r = [d[0] - 2 * (d[0] * n[0] + d[1] * n[1]) * n[0], d[1] - 2 * (d[0] * n[0] + d[1] * n[1]) * n[1], d[2]]; const s = sky(r), f = 0.25 + 0.75 * Math.pow(1 - Math.abs(d[0] * n[0] + d[1] * n[1]), 3); base = s.map((x) => x * f * 0.9 + 0.03); }
      // Rain streaks and a dirtier foot.
      const grime = 0.85 + 0.15 * Math.min(1, p[2] / 12) - 0.12 * (unit(Math.floor(along / 0.7), lot.id, 3) < 0.25 ? 1 - fy : 0);
      if (!win) base = base.map((x) => x * grime);
    }
    const nl = Math.max(0, n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]), s = nl > 0 ? lit(p, n) : 0;
    const amb = n[2] > 0.5 ? 0.42 : 0.2 + 0.25 * skyShare(Math.max(0, hit.lot.height * 0.5 - p[2] * 0.5), 18);
    col = base.map((x, k) => x * (1.5 * nl * s * [1, 0.96, 0.9][k] + amb * [0.8, 0.9, 1.05][k]));
  } else if (tg < 14000) {
    t = tg; const p = eye.map((x, k) => x + d[k] * t);
    const inside = Math.abs(p[0]) < district.width / 2 && Math.abs(p[1]) < district.depth / 2;
    const s = inside ? lit(p, [0, 0, 1]) : 1, tone = inside ? 0.1 : 0.14;
    col = [tone, tone, tone * 1.03].map((x, k) => x * (1.5 * sun[2] * s * [1, 0.96, 0.9][k] + 0.25 * [0.8, 0.9, 1.05][k]) * (inside ? 1 : 1.6));
  } else { col = sky(d); t = Infinity; }
  const fog = 1 - Math.exp(-t / 16000);
  for (let k = 0; k < 3; k++) { const c = col[k] * (1 - fog) + horizon[k] * fog; px[(j * W + i) * 3 + k] = Math.max(0, Math.min(255, 255 * Math.pow(c / (c + 0.35) * 1.35, 1 / 2.2))); }
}
await sharp(px, { raw: { width: W, height: H, channels: 3 } }).png().toFile(out);
console.log(out);
