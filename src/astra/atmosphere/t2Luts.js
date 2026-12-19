// The per-frame tables of Hillaire's sky (EGSR 2020, "A Scalable and
// Production Ready Sky and Atmosphere Rendering Technique", §5.3 and §5.4):
// the sky-view table and the aerial-perspective volume, drawn on the GPU by
// ./nodes.js's own march (the same physics, the same steps as its per-pixel
// path), so a sky pixel reads one texel and a ground pixel two, in place of a
// march of 20 to 32 steps each. Pure at module scope: three comes in as an
// argument, as in ./nodes.js.
//
// The sky-view table (192 × 108 half floats a sun) holds the light along every
// direction about the eye for the eye's height and the sun's height. Across,
// the azimuth to the sun, packed toward the sun (u = √((1 − cos φ) / 2): the
// Mie glow is narrow); up, the latitude about the true horizon, packed toward
// it (v = ½ ± ½ √(|lat| / span), the horizon at ½, its span the horizon's
// zenith angle above and the rest below; on the ground both are π/2, Hillaire's
// v = ½ + ½ sign(lat) √(|lat| / (π/2))). Nothing in it turns with the sun's
// azimuth, so it is drawn again only when the eye's height or a sun's height
// has moved.
//
// The aerial volume (32 × 32 × 32 a sun, packed as 32 slices side by side in
// one 2D table) holds the light the air adds between the eye and a point, by
// the same two angles and the distance, cube-root packed (the slices dense
// near the eye: a square root read 21 % wrong within the first kilometre)
// out to the horizon and on through the air. A slice past where its ray ends
// holds the ray's whole light, and a read takes it as standing there. Hillaire's volume
// is aligned to the camera's frustum; this one is aligned to the sun, so any
// ray (a reflection, a probe, a view off the screen) reads it, and the camera
// is not needed. What the air lets through is not stored: ./nodes.js
// sums it per pixel from the extinction, with no texture read.
//
// Two suns (a binary: Tatoo I and Tatoo II) scatter independently: the light
// is linear in each sun, so each has its own block of both tables, and a
// lookup sums the two, each times its tint. From space (the eye above the
// air), ./nodes.js marches per pixel, as Hillaire's §6 does.
//
//   SKY_VIEW = { w: 192, h: 108 }, AERIAL = { n: 32 }
//   horizonOf(air, r) → { thetaH, beta }: the horizon's zenith angle from radius r, and the span below it
//   skyViewUnit(air, r, mu, cosPhi) → [x, y] in [0, 1]²; unitToSkyView(air, r, x, y) → [mu, cosPhi]
//   azimuthCos(mu, muS, nu) → cos of the azimuth between a ray and the sun about the zenith
//   aerialReach(air, r) → km the volume spans; exitOf(air, r, mu) → km to the ground or the top; sliceKm(s, reach, n), sliceOf(km, reach, n): its slices
//   texel(x, n) ↔ untexel(t, n): a unit coordinate to a table's texel centres (the first and last at 0 and 1)
//   skyViewTable(air, { r, muS, lut, ms, w, h, steps }), readSkyView(table, air, mu, cosPhi): the CPU twin
//   aerialTable(air, { r, muS, lut, ms, n, steps }), readAerial(table, air, mu, cosPhi, km): the CPU twin
//   createT2Tables({ THREE, tsl }, kit, { steps, aerialSteps, two }) → { skyView(ray), aerial(ray, km),
//     invalidate(), dispose(), passes }: kit is ./nodes.js's march and its uniforms (below)

import { march } from './sky.js';

const { PI, sqrt, cbrt, max, min, acos, cos, floor } = Math;
export const SKY_VIEW = Object.freeze({ w: 192, h: 108 });
export const AERIAL = Object.freeze({ n: 32 });

const clamp = (x, a, b) => max(a, min(b, x));
export const texel = (x, n) => (x * (n - 1) + 0.5) / n;
export const untexel = (t, n) => (t * n - 0.5) / (n - 1);

// (r − b)(r + b): r² − b² without the loss near the ground
const lift = (air, r) => max(0, (r - air.bottom) * (r + air.bottom));

export function horizonOf(air, r) {
  const rr = max(r, air.bottom);
  const beta = acos(clamp(sqrt(lift(air, rr)) / rr, 0, 1));
  return { thetaH: PI - beta, beta };
}

export function skyViewUnit(air, r, mu, cosPhi) {
  const { thetaH, beta } = horizonOf(air, r);
  const theta = acos(clamp(mu, -1, 1));
  const y = theta <= thetaH
    ? 0.5 + 0.5 * sqrt(clamp((thetaH - theta) / thetaH, 0, 1))
    : 0.5 - 0.5 * sqrt(clamp((theta - thetaH) / beta, 0, 1));
  return [sqrt(clamp((1 - cosPhi) / 2, 0, 1)), y];
}

export function unitToSkyView(air, r, x, y) {
  const { thetaH, beta } = horizonOf(air, r);
  const theta = y >= 0.5 ? thetaH * (1 - (2 * y - 1) ** 2) : thetaH + beta * (1 - 2 * y) ** 2;
  return [cos(theta), 1 - 2 * x * x];
}

export function azimuthCos(mu, muS, nu) {
  const d = sqrt(max(0, (1 - mu * mu) * (1 - muS * muS)));
  return d < 1e-7 ? 1 : clamp((nu - mu * muS) / d, -1, 1);
}

export const aerialReach = (air, r) => sqrt(lift(air, r)) + sqrt(lift(air, air.top));
export const sliceKm = (s, reach, n = AERIAL.n) => reach * (s / n) ** 3;
export const sliceOf = (km, reach, n = AERIAL.n) => n * cbrt(max(0, km) / reach);
export function exitOf(air, r, mu) {
  const dg = r * r * (mu * mu - 1) + air.bottom * air.bottom;
  return mu < 0 && dg >= 0 ? max(0, -r * mu - sqrt(dg)) : max(0, -r * mu + sqrt(max(0, r * r * (mu * mu - 1) + air.top * air.top)));
}

// ── the CPU twin: the same tables from ./sky.js's march, and their reads ──

const viewOf = (mu, cosPhi) => {
  const s = sqrt(max(0, 1 - mu * mu));
  return [s * cosPhi, mu, s * sqrt(max(0, 1 - cosPhi * cosPhi))];
};
const sunOf = (muS) => [sqrt(max(0, 1 - muS * muS)), muS, 0];

function bilinear(data, w, h, u, v, at0 = 0) {
  const x = clamp(u * w - 0.5, 0, w - 1), y = clamp(v * h - 0.5, 0, h - 1);
  const x0 = floor(x), y0 = floor(y), x1 = min(w - 1, x0 + 1), y1 = min(h - 1, y0 + 1), fx = x - x0, fy = y - y0;
  const at = (i, j, k) => data[at0 + (j * w + i) * 3 + k];
  return [0, 1, 2].map((k) => (at(x0, y0, k) * (1 - fx) + at(x1, y0, k) * fx) * (1 - fy) + (at(x0, y1, k) * (1 - fx) + at(x1, y1, k) * fx) * fy);
}

export function skyViewTable(air, { r, muS, lut, ms, w = SKY_VIEW.w, h = SKY_VIEW.h, steps = 32 }) {
  const data = new Float32Array(w * h * 3), eye = [0, r, 0], sun = sunOf(muS);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const [mu, cosPhi] = unitToSkyView(air, r, i / (w - 1), j / (h - 1));
      data.set(march(air, { eye, view: viewOf(mu, cosPhi), sun, lut, ms, steps }).glow, (j * w + i) * 3);
    }
  }
  return { w, h, r, muS, data };
}

export function readSkyView(t, air, mu, cosPhi) {
  const [x, y] = skyViewUnit(air, t.r, mu, cosPhi);
  return bilinear(t.data, t.w, t.h, texel(x, t.w), texel(y, t.h));
}

export function aerialTable(air, { r, muS, lut, ms, n = AERIAL.n, steps = 24 }) {
  const reach = aerialReach(air, r), data = new Float32Array(n * n * n * 3), eye = [0, r, 0], sun = sunOf(muS);
  for (let s = 0; s < n; s++) {
    const maxKm = sliceKm(s + 1, reach, n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const [mu, cosPhi] = unitToSkyView(air, r, i / (n - 1), j / (n - 1));
        data.set(march(air, { eye, view: viewOf(mu, cosPhi), sun, lut, ms, maxKm, steps }).glow, ((s * n + j) * n + i) * 3);
      }
    }
  }
  return { n, r, muS, reach, data };
}

// the light added over `km`: the two slices about it, mixed by distance (none at the eye)
export function readAerial(t, air, mu, cosPhi, km) {
  const { n, reach } = t;
  const [x, y] = skyViewUnit(air, t.r, mu, cosPhi);
  const exit = exitOf(air, t.r, mu), d = clamp(km, 0, exit);
  const s0 = clamp(floor(sliceOf(d, reach, n)), 0, n - 1), s1 = s0 + 1;
  const d0 = min(exit, sliceKm(s0, reach, n)), d1 = min(exit, sliceKm(s1, reach, n));
  const w = d1 > d0 ? clamp((d - d0) / (d1 - d0), 0, 1) : 1;
  const slice = (k) => bilinear(t.data, n, n, texel(x, n), texel(y, n), k * n * n * 3);
  const a1 = slice(s1 - 1), a0 = s0 > 0 ? slice(s0 - 1) : [0, 0, 0];
  return a0.map((v, k) => v * (1 - w) + a1[k] * w);
}

// ── on the GPU ──

// A table drawn by a full-screen pass into a half-float target, again only when invalidate() was
// called since its last draw. Drawn from inside the frame (the first material that reads it, as
// three's RTTNode is), with the renderer's state put back after.
function tablePass(THREE, fragment, w, h, name) {
  const target = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false });
  const tex = target.texture;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.name = name;
  const material = new THREE.NodeMaterial();
  material.fragmentNode = fragment;
  material.name = name;
  const quad = new THREE.QuadMesh(material);
  const state = {};
  let dirty = true;
  return {
    texture: tex,
    w,
    h,
    get dirty() { return dirty; },
    draws: 0,
    invalidate() { dirty = true; },
    render(renderer) {
      if (!dirty) return;
      dirty = false;
      this.draws++;
      THREE.RendererUtils.resetRendererState(renderer, state);
      renderer.setRenderTarget(target);
      quad.render(renderer);
      THREE.RendererUtils.restoreRendererState(renderer, state);
    },
    dispose() { target.dispose(); material.dispose(); },
  };
}

// A read of a table that draws it first, once a change however many reads there are (the render's map is
// keyed by the pass, not by the read).
const hookClass = (THREE) => class AirTableNode extends THREE.Node {
  static get type() { return 'AirTableNode'; }
  constructor(pass, node) {
    super('vec4');
    this.pass = pass;
    this.node = node;
    this.updateBeforeType = THREE.NodeUpdateType.RENDER; // (FRAME turns only in an animation loop; the dirty flag stops repeats)
  }
  updateReference() { return this.pass; }
  updateBefore({ renderer }) { this.pass.render(renderer); }
  setup() { return this.node; }
};

// kit, from ./nodes.js: { b, top (km), alt (the eye's height, a node), up (a node),
//   suns: [{ dir, us, tint, on }] (nodes: toward the sun, its cosine to the zenith, its light per unit of
//     the first's, and for the second whether it is there: its block is not marched when not),
//   segment({ alt, mu, D, suns: [{ us, nu }], steps }) → { glow } (inside an Fn), exitKm(alt, mu) → { D } }
export function createT2Tables({ THREE, tsl }, kit, { steps = 32, aerialSteps = 24, two = true } = {}) {
  const { If, Fn, float, vec2, vec3, vec4, texture, screenCoordinate, nodeObject, sqrt: s_, max: mx, min: mn, clamp: cl, floor: fl, pow: pw, acos: ac, cos: cs, select, mix, dot } = tsl;
  const { b, top, alt, up, suns, segment, exitKm } = kit;
  const nSuns = two ? 2 : 1, W = SKY_VIEW.w, H = SKY_VIEW.h, N = AERIAL.n;
  const Hook = hookClass(THREE);

  // the eye's horizon and the volume's reach, as nodes (alt (alt + 2b) is r² − b² without the loss)
  const r = float(b).add(alt);
  const below = s_(mx(0, alt.mul(alt.add(2 * b))));
  const beta = ac(cl(below.div(r), 0, 1)), thetaH = float(PI).sub(beta);
  const reach = below.add(Math.sqrt((top - b) * (top + b)));

  const toUnit = (mu, cosPhi) => {
    const theta = ac(cl(mu, -1, 1));
    const up_ = s_(cl(thetaH.sub(theta).div(thetaH), 0, 1)).mul(0.5).add(0.5);
    const down = float(0.5).sub(s_(cl(theta.sub(thetaH).div(beta), 0, 1)).mul(0.5));
    return vec2(s_(cl(float(1).sub(cosPhi).mul(0.5), 0, 1)), select(theta.lessThanEqual(thetaH), up_, down));
  };
  const fromUnit = (x, y) => {
    const a = y.mul(2).sub(1), c = float(1).sub(y.mul(2));
    const theta = select(y.greaterThanEqual(0.5), thetaH.mul(float(1).sub(a.mul(a))), thetaH.add(beta.mul(c.mul(c))));
    return { mu: cs(theta), cosPhi: float(1).sub(x.mul(x).mul(2)) };
  };
  const azimuth = (mu, muS, nu) => {
    const d = s_(mx(0, float(1).sub(mu.mul(mu)).mul(float(1).sub(muS.mul(muS)))));
    return select(d.lessThan(1e-7), float(1), cl(nu.sub(mu.mul(muS)).div(mx(d, 1e-7)), -1, 1));
  };
  // a direction from its two angles, as the cosine to the sun it makes
  const nuOf = (mu, muS, cosPhi) => mu.mul(muS).add(s_(mx(0, float(1).sub(mu.mul(mu)))).mul(s_(mx(0, float(1).sub(muS.mul(muS))))).mul(cosPhi));
  const sunOfBlock = (k) => (nSuns > 1 ? select(k.lessThan(0.5), suns[0].us, suns[1].us) : suns[0].us);
  // the second sun's block stays black, unmarched, while there is no second sun
  const inBlock = (k, draw) => {
    if (nSuns < 2 || !suns[1].on) return vec4(draw(), 1);
    const out = vec3(0).toVar();
    If(k.lessThan(0.5).or(suns[1].on.greaterThan(0.5)), () => { out.assign(draw()); });
    return vec4(out, 1);
  };

  // the sky-view table: a texel's direction about the eye, marched to the ground or the top
  const skyFragment = Fn(() => {
    const p = screenCoordinate, k = fl(p.y.div(H));
    const { mu, cosPhi } = fromUnit(p.x.sub(0.5).div(W - 1), p.y.sub(k.mul(H)).sub(0.5).div(H - 1));
    const muS = sunOfBlock(k);
    return inBlock(k, () => segment({ alt, mu, D: exitKm(alt, mu).D, suns: [{ us: muS, nu: nuOf(mu, muS, cosPhi) }], steps }).glow);
  })();
  // the aerial volume: a slice's direction marched out to the slice's distance (or the air's end)
  const aerialFragment = Fn(() => {
    const p = screenCoordinate, j = fl(p.x.div(N)), k = fl(p.y.div(N));
    const { mu, cosPhi } = fromUnit(p.x.sub(j.mul(N)).sub(0.5).div(N - 1), p.y.sub(k.mul(N)).sub(0.5).div(N - 1));
    const muS = sunOfBlock(k);
    const s = j.add(1).div(N), D = mx(1e-6, mn(reach.mul(s.mul(s).mul(s)), exitKm(alt, mu).D));
    return inBlock(k, () => segment({ alt, mu, D, suns: [{ us: muS, nu: nuOf(mu, muS, cosPhi) }], steps: aerialSteps }).glow);
  })();
  const sky = tablePass(THREE, skyFragment, W, H * nSuns, 'air sky-view');
  const aerialPass = tablePass(THREE, aerialFragment, N * N, N * nSuns, 'air aerial');
  const read = (pass, uv) => nodeObject(new Hook(pass, texture(pass.texture, uv))).rgb;
  const active = suns.slice(0, nSuns);

  const skyView = (ray) => {
    const mu = dot(up, ray);
    let L = null;
    active.forEach((s, k) => {
      const q = toUnit(mu, azimuth(mu, s.us, dot(ray, s.dir)));
      const uv = vec2(q.x.mul(W - 1).add(0.5).div(W), q.y.mul(H - 1).add(0.5 + k * H).div(H * nSuns));
      const term = read(sky, uv).mul(s.tint);
      L = L ? L.add(term) : term;
    });
    return L;
  };
  const aerial = (ray, km) => {
    const mu = dot(up, ray), exit = exitKm(alt, mu).D, d = cl(float(km), 0, exit);
    const s = float(N).mul(pw(d.div(reach), 1 / 3)), s0 = cl(fl(s), 0, N - 1), s1 = s0.add(1);
    const f0 = s0.div(N), f1 = s1.div(N), d0 = mn(exit, reach.mul(f0.mul(f0).mul(f0))), d1 = mn(exit, reach.mul(f1.mul(f1).mul(f1)));
    const w = cl(d.sub(d0).div(mx(d1.sub(d0), 1e-6)), 0, 1);
    let L = null;
    active.forEach((sn, k) => {
      const q = toUnit(mu, azimuth(mu, sn.us, dot(ray, sn.dir)));
      const tx = q.x.mul(N - 1).add(0.5), ty = q.y.mul(N - 1).add(0.5 + k * N).div(N * nSuns);
      const at = (slice) => read(aerialPass, vec2(slice.mul(N).add(tx).div(N * N), ty));
      const a1 = at(s1.sub(1)), a0 = select(s0.lessThan(0.5), vec3(0), at(mx(0, s0.sub(1))));
      const term = mix(a0, a1, w).mul(sn.tint);
      L = L ? L.add(term) : term;
    });
    return L;
  };

  return {
    skyView,
    aerial,
    reach,
    passes: { sky, aerial: aerialPass },
    invalidate() { sky.invalidate(); aerialPass.invalidate(); },
    dispose() { sky.dispose(); aerialPass.dispose(); },
  };
}
