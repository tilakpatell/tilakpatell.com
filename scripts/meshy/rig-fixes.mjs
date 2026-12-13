// Mends scripts/meshy.mjs makes to a model as it fetches it, named by an
// asset's flags (scripts/meshy/rm.mjs): `ankles` stiffens the rig's legs,
// `fix` mends a texture by name (FIXES). Pure on a glTF-Transform document;
// tested in rig-fixes.test.mjs.

import { createRequire } from 'node:module';
import { Matrix4 } from 'three';

// (the sharp glTF-Transform's ndarray-pixels loads: two libvips in one
// process fail on Windows, "colourspace: parameter space not set")
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve('ndarray-pixels'))('sharp');

// Meshy's auto-rig spills weight from one leg onto the other where the feet
// stand close: Rick Prime's boot shafts had 3-5% of the other leg, Mr.
// Poopybutthole's shoes up to 23%, so when the legs part in a stride the
// inside of each boot or shoe is pulled across the gap into a fin or a spike
// off the heel. `ankles: 'legs'`: below the knees, where the legs stand
// apart, a vertex keeps only its own leg's bones (not above: the thighs and
// the crotch need the blend, and lose it as a notch). `ankles: true` also
// moves the foot's and toes' share above an ankle to the shin, eased in over
// the first 5 cm so the ankle itself still bends: a tall boot's shaft then
// stops hinging with the foot (Rick Prime's tore on three rigs, two models).
// Positions are in the skin's bind space, where the joints' inverse bind
// matrices put the knees and ankles.
export function stiffenAnkles(doc, { shafts = true, ease = 0.05 } = {}) {
  const skin = doc.getRoot().listSkins()[0];
  if (!skin) return 0;
  const names = skin.listJoints().map((j) => j.getName());
  const ibm = skin.getInverseBindMatrices();
  const at = (name) => new Matrix4().fromArray(ibm.getElement(names.indexOf(name), [])).invert().elements;
  const sides = [
    ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase'],
    ['RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'],
  ].map(([up, leg, foot, toe]) => ({
    leg: names.indexOf(leg),
    off: [names.indexOf(foot), names.indexOf(toe)].filter((i) => i >= 0),
    chain: [up, leg, foot, toe].map((n) => names.indexOf(n)).filter((i) => i >= 0),
    x: at(leg)[12],
    y: at(foot)[13],
    knee: at(leg)[13],
  }));
  if (sides.some((s) => s.leg < 0 || !s.off.length)) return 0;
  // (which leg a vertex is on: the nearer knee, across)
  const mid = (sides[0].x + sides[1].x) / 2;
  const own = (x) => (sides[0].x > mid === x > mid ? 0 : 1);
  let moved = 0;
  const p = [0, 0, 0];
  const j = [0, 0, 0, 0];
  const w = [0, 0, 0, 0];
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const J = prim.getAttribute('JOINTS_0');
      const Wt = prim.getAttribute('WEIGHTS_0');
      if (!pos || !J || !Wt) continue;
      for (let v = 0; v < pos.getCount(); v++) {
        pos.getElement(v, p);
        J.getElement(v, j);
        Wt.getElement(v, w);
        let changed = false;
        const mine = own(p[0]);
        const other = sides[1 - mine];
        if (p[1] < sides[mine].knee - ease) {
          for (let k = 0; k < 4; k++) {
            if (w[k] > 0 && other.chain.includes(j[k])) {
              w[k] = 0;
              changed = true;
            }
          }
        }
        const s = sides[mine];
        const f = shafts ? Math.min(1, Math.max(0, (p[1] - s.y) / ease)) : 0;
        let take = 0;
        for (let k = 0; k < 4; k++) {
          if (f && w[k] > 0 && s.off.includes(j[k])) {
            take += w[k] * f;
            w[k] *= 1 - f;
          }
        }
        if (take) {
          // into the shin's slot, else a freed or empty one, else the lightest
          let k = j.findIndex((x, i) => x === s.leg && w[i] > 0);
          if (k < 0) k = w.findIndex((x) => x === 0);
          if (k < 0) k = w.indexOf(Math.min(...w));
          if (j[k] !== s.leg) {
            take += w[k];
            w[k] = 0;
            j[k] = s.leg;
          }
          w[k] += take;
          changed = true;
        }
        const sum = w.reduce((a, b) => a + b, 0);
        if (changed && sum > 0) {
          for (let k = 0; k < 4; k++) w[k] /= sum;
          J.setElement(v, j);
          Wt.setElement(v, w);
          moved++;
        }
      }
    }
  }
  return moved;
}

// Gotron's green left shin came out blue down its back and heel (seen only
// from behind; his second model, and the gate allows no third). `fix:
// 'shin'`: the texels his left shin's triangles cover that are blue take the
// shin's own green, their light and shade kept. His left is +x (a figure faces
// +z), and his shin is the leg below the knee, under half his height.
export const hsv = (r, g, b) => {
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  const h = d === 0 ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx ? d / mx : 0, mx / 255];
};
export const rgb = (h, s, v) => {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)];
};
export async function greenShin(doc) {
  let moved = 0;
  for (const prim of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
    const pos = prim.getAttribute('POSITION');
    const uv = prim.getAttribute('TEXCOORD_0');
    const tex = prim.getMaterial()?.getBaseColorTexture();
    if (!pos || !uv || !tex) continue;
    const lo = pos.getMin([]);
    const hi = pos.getMax([]);
    const cx = (lo[0] + hi[0]) / 2;
    const H = hi[1] - lo[1];
    // (between the middle and the arm, below the knee)
    const shin = (p) => p[0] > cx + 0.04 * (hi[0] - lo[0]) && p[0] < cx + 0.28 * (hi[0] - lo[0]) && p[1] < lo[1] + 0.45 * H;
    const { data, info } = await sharp(tex.getImage()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = info.width;
    const Ht = info.height;
    const mask = new Uint8Array(W * Ht);
    const idx = prim.getIndices();
    const n = idx ? idx.getCount() : pos.getCount();
    const p = [0, 0, 0];
    const t = [0, 0];
    for (let i = 0; i < n; i += 3) {
      const vs = [0, 1, 2].map((k) => (idx ? idx.getScalar(i + k) : i + k));
      if (!vs.every((v) => shin(pos.getElement(v, p)))) continue;
      const q = vs.map((v) => {
        uv.getElement(v, t);
        return [t[0] * W, t[1] * Ht];
      });
      const [x0, x1] = [Math.floor(Math.min(...q.map((a) => a[0]))), Math.ceil(Math.max(...q.map((a) => a[0])))];
      const [y0, y1] = [Math.floor(Math.min(...q.map((a) => a[1]))), Math.ceil(Math.max(...q.map((a) => a[1])))];
      const area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
      if (!area) continue;
      for (let y = Math.max(0, y0); y <= Math.min(Ht - 1, y1); y++) {
        for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
          const [px, py] = [x + 0.5, y + 0.5];
          const a = ((q[1][0] - px) * (q[2][1] - py) - (q[2][0] - px) * (q[1][1] - py)) / area;
          const b = ((q[2][0] - px) * (q[0][1] - py) - (q[0][0] - px) * (q[2][1] - py)) / area;
          if (a >= -0.02 && b >= -0.02 && a + b <= 1.02) mask[y * W + x] = 1;
        }
      }
    }
    // the shin's own green: the mean hue of its green texels
    let sum = 0;
    let count = 0;
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      const [h, s, v] = hsv(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
      if (h > 80 && h < 165 && s > 0.3 && v > 0.2) {
        sum += h;
        count++;
      }
    }
    if (!count) continue;
    const green = sum / count;
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      const [h, s, v] = hsv(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
      if (h > 190 && h < 260 && s > 0.25) {
        const [r, g, b] = rgb(green, s, v);
        data.set([r, g, b], i * 4);
        moved++;
      }
    }
    tex.setImage(await sharp(data, { raw: { width: W, height: Ht, channels: 4 } }).png().toBuffer()).setMimeType('image/png');
  }
  return moved;
}
export const FIXES = { shin: greenShin };
