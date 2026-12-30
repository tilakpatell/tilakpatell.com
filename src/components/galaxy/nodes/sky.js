// The galaxy's space sky (../sky.js) on the node renderer: shared nebula
// layout, grain texture, panorama loader, star uploads and bake loop live in
// ../skyCore.js; TSL sky/bake/star/sun node materials live here.

import * as THREE from 'three';
import { CubeRenderTarget, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  Fn, If, abs, acos, asin, atan, cameraProjectionMatrix, clamp, cos, cubeTexture, dot, exp, float, floor, fract, fwidth, length, max, min,
  mix, modelViewMatrix, modelWorldMatrix, normalize, positionLocal, pow, sRGBTransferEOTF, sRGBTransferOETF, screenCoordinate, select, sin,
  smoothstep, sqrt, step, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { starNodeUniforms, starNodes } from '../../../lib/three/starLookNodes';
import { held, rev } from '../surface/nodes/common';
import { SKY_R, bakeSize, createSkyCore, grainMap, nebulaeOf, starCount } from '../skyCore';

export { bakeSize, nebulaeOf, starCount };

const hash3 = Fn(([q]) => {
  const p = fract(q.mul(0.3183099).add(vec3(0.11, 0.17, 0.13))).mul(17).toVar();
  return fract(p.x.mul(p.y).mul(p.z).mul(p.x.add(p.y).add(p.z)));
}).setLayout({ name: 'skyHash3', type: 'float', inputs: [{ name: 'q', type: 'vec3' }] });
const vnoise = Fn(([x]) => {
  const i = floor(x).toVar();
  const g = fract(x).toVar();
  const f = g.mul(g).mul(vec3(3).sub(g.mul(2))).toVar();
  const h = (a, b, c) => hash3(i.add(vec3(a, b, c)));
  return mix(
    mix(mix(h(0, 0, 0), h(1, 0, 0), f.x), mix(h(0, 1, 0), h(1, 1, 0), f.x), f.y),
    mix(mix(h(0, 0, 1), h(1, 0, 1), f.x), mix(h(0, 1, 1), h(1, 1, 1), f.x), f.y),
    f.z,
  );
}).setLayout({ name: 'skyVnoise', type: 'float', inputs: [{ name: 'x', type: 'vec3' }] });
const fbm = (octaves) =>
  Fn(([q]) => {
    const p = q.toVar();
    const s = float(0).toVar();
    let a = 0.5;
    for (let i = 0; i < octaves; i++) {
      s.addAssign(vnoise(p).mul(a));
      p.assign(p.mul(2.03).add(vec3(1.7, 9.2, 3.4)));
      a *= 0.5;
    }
    return s;
  }).setLayout({ name: `skyFbm${octaves}`, type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });
const fbm4 = fbm(4);
const fbm7 = fbm(7);

const hash32 = Fn(([p]) => {
  const q = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.103, 0.0973))).toVar();
  q.addAssign(dot(q, q.yxz.add(33.33)));
  return fract(q.xxy.add(q.yzz).mul(q.zyx));
}).setLayout({ name: 'skyHash32', type: 'vec3', inputs: [{ name: 'p', type: 'vec2' }] });
const dustStar = Fn(([f, id, cells, w]) => {
  const g = f.mul(cells).toVar();
  const h = hash32(floor(g).add(id.mul(71)).add(cells)).toVar();
  const o = fract(g).sub(h.xy.mul(0.68).add(0.16)).toVar();
  const rad = max(0.07, w.mul(cells).mul(0.75)).toVar();
  const k = float(0.07).div(rad).toVar();
  const m = max(h.z.sub(0.6), 0).mul(2.5);
  return vec2(exp(dot(o, o).negate().div(rad.mul(rad))).mul(k).mul(k), m);
}).setLayout({
  name: 'skyDustStar',
  type: 'vec2',
  inputs: [
    { name: 'f', type: 'vec2' },
    { name: 'id', type: 'float' },
    { name: 'cells', type: 'float' },
    { name: 'w', type: 'float' },
  ],
});

const farClip = (mv, k = 0.99999) => {
  const p = cameraProjectionMatrix.mul(mv);
  return vec4(p.xy, p.w.mul(k), p.w);
};
const basic = (opts) => new MeshBasicNodeMaterial({ fog: false, ...opts });
const additive = () => basic({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });

const slot = (node, empty) => ({
  node,
  get value() {
    return node.value === empty ? null : node.value;
  },
  set value(t) {
    node.value = t ?? empty;
  },
});
const NO_PANO = new THREE.DataTexture(new Uint8Array(4), 1, 1);
NO_PANO.needsUpdate = true;

function lookMaterial(cube) {
  const lit = uniform(0);
  const sky = cubeTexture(cube.texture);
  const grainTex = texture(grainMap());
  const mat = basic({ side: THREE.BackSide, depthWrite: false });
  const uSky = {
    node: sky,
    get value() {
      return lit.value ? sky.value : null;
    },
    set value(t) {
      sky.value = t ?? cube.texture;
      lit.value = t ? 1 : 0;
    },
  };
  const uDeep = uniform(0);
  mat.uniforms = { uSky, uGrain: grainTex, uDeep };
  const grain = (d, f) => {
    const w = pow(abs(d), vec3(4)).toVar();
    w.divAssign(w.x.add(w.y).add(w.z));
    return grainTex.sample(d.yz.mul(f)).r.mul(w.x).add(grainTex.sample(d.zx.mul(f)).r.mul(w.y)).add(grainTex.sample(d.xy.mul(f)).r.mul(w.z));
  };
  mat.vertexNode = farClip(modelViewMatrix.mul(vec4(positionLocal, 1)));
  mat.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar();
    const c = sky.sample(d).rgb.mul(lit).toVar();
    const lum = dot(c, vec3(0.2126, 0.7152, 0.0722)).toVar();
    const bright = smoothstep(0.004, 0.05, lum);
    const g = grain(d, 40).mul(0.55).add(grain(d, 110).mul(0.45));
    c.mulAssign(clamp(g.sub(0.5).mul(1.6), -1, 1).mul(0.2).mul(bright).add(1));
    const l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c.mulAssign(mix(float(1), clamp(pow(max(l, 1e-6).div(0.25), 0.9), 0.25, 1), min(uDeep, 1)));
    const past = clamp(uDeep.sub(1), 0, 1).toVar();
    c.mulAssign(mix(float(1), float(0.45), past));
    c.assign(max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, past.mul(0.3).add(1)), 0));
    const ad = abs(d).toVar();
    const onX = ad.x.greaterThanEqual(ad.y).and(ad.x.greaterThanEqual(ad.z));
    const onY = ad.y.greaterThanEqual(ad.z);
    const f = select(onX, d.yz.div(ad.x), select(onY, d.zx.div(ad.y), d.xy.div(ad.z))).toVar();
    const face = (v, a) => select(v.greaterThan(0), float(a), float(a + 1));
    const id = select(onX, face(d.x, 0), select(onY, face(d.y, 2), face(d.z, 4))).toVar();
    const w = length(fwidth(d)).toVar();
    const s1 = dustStar(f, id, float(190), w).toVar();
    const s2 = dustStar(f, id, float(83), w).toVar();
    const m1 = s1.y.mul(s1.y).toVar();
    const m2 = s2.y.mul(s2.y).mul(s2.y).mul(s2.y).toVar();
    const tone = max(c, vec3(1e-4)).div(max(max(c.r, max(c.g, c.b)), 1e-4));
    const tint = mix(vec3(0.72, 0.84, 1), vec3(1, 0.8, 0.6), step(0.5, fract(s2.y.mul(7).add(s1.y.mul(3))))).toVar();
    const glow = smoothstep(0.003, 0.12, lum).mul(lum.mul(2.5).add(1));
    const dim = mix(float(1), float(0.6), past);
    const inCloud = mix(tone, tint, 0.35).mul(s1.x.mul(m1).mul(1.5).add(s2.x.mul(m2).mul(3.5))).mul(glow).mul(0.55);
    const alone = tint.mul(s1.x.mul(m1).mul(m1).mul(m1).add(s2.x.mul(m2).mul(m2))).mul(0.16);
    c.addAssign(inCloud.add(alone).mul(dim));
    const n = fract(sin(dot(screenCoordinate.xy, vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5);
    return sRGBTransferEOTF(max(sRGBTransferOETF(c).add(n.div(255)), 0));
  })();
  return mat;
}

const deepField = Fn(([d, seed]) => {
  const p = d.mul(11).toVar();
  const i = floor(p).toVar();
  const h = vec3(hash3(i.add(seed)), hash3(i.add(17.3).add(seed)), hash3(i.add(41.7).add(seed))).toVar();
  const o = p.sub(i.add(0.3).add(h.mul(0.4))).toVar();
  const along = dot(o, normalize(vec3(h.y, h.z, h.x).sub(0.5))).toVar();
  const size = h.y.mul(h.y).mul(0.11).add(0.035).toVar();
  const r2 = dot(o, o).add(along.mul(along).mul(h.z.mul(9).add(1))).div(size.mul(size)).toVar();
  const tint = mix(vec3(0.62, 0.74, 1), vec3(1, 0.8, 0.58), step(0.45, h.z));
  return tint.mul(exp(r2.negate()).mul(0.075).add(exp(r2.mul(-7)).mul(0.1))).mul(h.y.mul(1.6).add(0.4)).mul(step(h.x, 0.36));
}).setLayout({
  name: 'skyDeepField',
  type: 'vec3',
  inputs: [
    { name: 'd', type: 'vec3' },
    { name: 'seed', type: 'float' },
  ],
});

function bakeMaterial() {
  const u = {
    uCore: uniform(new THREE.Vector3(1, 0, 0)),
    uNear: uniform(0.3),
    uSide: uniform(0.3),
    uSeed: uniform(0),
    uNebDir: held([0, 1, 2].map(() => new THREE.Vector3(0, 0, 1))),
    uNebCol: held([0, 1, 2].map(() => new THREE.Color())),
    uNebShape: held([0, 1, 2].map(() => new THREE.Vector2(0.3, 1))),
    uPano: slot(texture(NO_PANO), NO_PANO),
    uPanoOn: uniform(0),
  };
  const mat = basic({ side: THREE.BackSide, depthTest: false, depthWrite: false });
  mat.uniforms = u;
  const seed = u.uSeed;
  mat.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar();
    const lat = d.y;
    const s = d.mul(2.3).add(seed).toVar();
    const twist = vec3(fbm4(s), fbm4(s.add(vec3(5.2, 1.3, 2.8))), fbm4(s.add(vec3(1.7, 9.2, 4.1)))).sub(0.47).toVar();
    const dw = d.add(twist.mul(0.3)).toVar();
    const width = mix(0.11, 0.2, u.uNear).toVar();
    const ww = width.mul(width);
    const wl = lat.add(twist.y.mul(0.03)).toVar();
    const band = exp(wl.mul(wl).negate().div(ww)).toVar();
    const mid = exp(wl.mul(wl).negate().div(ww.mul(0.3))).toVar();
    const level = normalize(vec3(d.x, 0, d.z).add(vec3(1e-5, 0, 0)));
    const toward = dot(level, u.uCore).mul(0.5).add(0.5).toVar();
    const side = mix(1, pow(toward, 1.6).mul(0.92).add(0.08), u.uSide).toVar();
    const clouds = fbm7(dw.mul(vec3(6, 10.5, 6)).add(seed)).toVar();
    const fine = fbm4(dw.mul(23).add(seed.mul(1.7)));
    const mass = smoothstep(0.3, 0.7, clouds).toVar();
    const grain = fbm4(d.mul(70).add(seed.mul(2.3))).toVar();
    const knots = smoothstep(0.42, 0.8, fine);
    const lanes = smoothstep(0.46, 0.7, fbm7(dw.mul(vec3(5, 14, 5)).add(3.1).add(seed))).mul(exp(lat.mul(lat).negate().div(ww.mul(0.18)))).toVar();
    const dust = smoothstep(0.52, 0.76, fbm7(dw.mul(vec3(7, 10, 7)).add(vec3(11, 4, 7)).add(seed))).toVar();
    const dustBand = dust.mul(exp(lat.mul(lat).negate().div(ww.mul(2.5)))).toVar();
    const ridge = float(1).sub(abs(fbm4(dw.mul(vec3(9, 21, 9)).add(vec3(2, 31, 5)).add(seed)).mul(2).sub(0.94)));
    const thread = smoothstep(0.84, 0.99, ridge).mul(mid);
    const veil = exp(lanes.mul(2.6).add(dustBand.mul(0.9)).add(thread.mul(1.1)).negate().mul(vec3(0.62, 0.95, 1.5))).toVar();
    const bandCol = mix(vec3(0.46, 0.63, 1), vec3(1, 0.64, 0.37), clamp(pow(toward, 1.5).mul(0.85).add(mid.mul(0.18)), 0, 1)).toVar();
    const col = bandCol.mul(band).mul(side).mul(mass.mul(clouds.mul(0.75).add(0.3)).add(0.045).add(knots.mul(0.3).mul(mass.add(0.25)))).mul(0.4).toVar();
    col.addAssign(mix(bandCol, vec3(1), 0.3).mul(exp(wl.mul(wl).negate().div(ww.mul(0.45)))).mul(side).mul(grain).mul(grain).mul(grain).mul(mass.mul(0.1).add(0.05)));
    const born = smoothstep(0.6, 0.8, fbm4(dw.mul(29).add(vec3(4, 17, 9)).add(seed)));
    col.addAssign(vec3(1, 0.2, 0.36).mul(born).mul(mid).mul(side).mul(lanes.add(dustBand).add(0.25)).mul(0.2));
    const blue = smoothstep(0.62, 0.84, fbm4(dw.mul(19).add(vec3(13, 2, 5)).add(seed)));
    col.addAssign(vec3(0.36, 0.58, 1).mul(blue).mul(band).mul(side).mul(mass.add(0.2)).mul(0.13));
    col.mulAssign(veil);
    const ang = acos(clamp(dot(d, u.uCore), -1, 1)).toVar();
    const size = mix(0.13, 0.95, u.uNear).toVar();
    const ss = size.mul(size);
    const squash = exp(lat.mul(lat).negate().div(ss.mul(0.32)));
    const bulge = exp(ang.mul(ang).negate().div(ss)).mul(mix(1, squash, 0.6));
    const core = exp(ang.mul(ang).negate().div(ss.mul(0.06)));
    const heat = bulge.mul(mix(0.22, 0.9, u.uNear)).mul(mass.add(0.2)).mul(grain.mul(grain).mul(1.5).add(0.72)).add(core.mul(mix(0.18, 0.7, u.uNear))).toVar();
    const coreCol = mix(mix(vec3(1, 0.3, 0.1), vec3(1, 0.53, 0.23), smoothstep(0, 0.3, heat)), vec3(1, 0.86, 0.64), smoothstep(0.45, 1.3, heat));
    col.addAssign(coreCol.mul(heat).mul(mix(vec3(1), veil, 0.75)).mul(clouds.mul(0.3).add(0.7)));
    for (let i = 0; i < 3; i++) {
      const dir = u.uNebDir.nodes[i];
      const tone = vec3(u.uNebCol.nodes[i]);
      const shape = u.uNebShape.nodes[i];
      const a = acos(clamp(dot(d, dir), -1, 1)).div(shape.x).toVar();
      const m = exp(a.mul(a).negate()).toVar();
      If(m.greaterThanEqual(0.004), () => {
        const p = d.add(twist.mul(0.25)).mul(float(2).div(shape.x)).add(float(i).mul(7.3)).add(seed).toVar();
        const q = vec3(fbm4(p), fbm4(p.add(vec3(3.1, 7.7, 1.9))), fbm4(p.add(vec3(8.3, 2.8, 5.4)))).sub(0.47).toVar();
        const gas = fbm7(p.add(q.mul(1.8).mul(shape.y))).toVar();
        const rift = smoothstep(0.56, 0.8, fbm4(p.mul(1.9).add(q.mul(2)).add(17))).toVar();
        const body = smoothstep(0.25, 0.9, gas.mul(m.mul(0.9).add(0.55))).mul(sqrt(m)).mul(float(1).sub(rift.mul(0.75))).toVar();
        const fold = float(1).sub(abs(gas.mul(2).sub(1))).toVar();
        const front = fold.mul(fold).mul(fold).mul(fold).mul(sqrt(m)).mul(float(1).sub(rift));
        const edge = mix(tone.gbr, vec3(0.3, 0.62, 1).mul(dot(tone, vec3(0.5))), 0.5).toVar();
        const thin = mix(edge, tone, smoothstep(0.04, 0.42, body));
        const tint = mix(thin, vec3(dot(tone, vec3(0.6))), body.mul(body).mul(0.45));
        col.addAssign(tint.mul(body).mul(0.2).add(mix(tone, edge, 0.4).mul(front).mul(0.055)).add(tone.mul(m).mul(0.01)).mul(float(1).sub(dust.mul(0.85))));
      });
    }
    col.addAssign(deepField(d, seed).mul(float(1).sub(band)).mul(float(1).sub(dust.mul(0.7))));
    col.addAssign(vec3(0.0035, 0.005, 0.011));
    If(u.uPanoOn.greaterThan(0.5), () => {
      const at = vec2(atan(d.z, d.x).mul(0.15915494).add(0.5), asin(clamp(d.y, -1, 1)).mul(0.31830989).add(0.5));
      col.addAssign(u.uPano.node.sample(at).level(0).rgb);
    });
    const top = max(col.r, max(col.g, col.b)).toVar();
    If(top.greaterThan(0.7), () => {
      col.mulAssign(float(1).sub(exp(top.sub(0.7).negate().div(0.3))).mul(0.3).add(0.7).div(top));
    });
    const n = hash3(vec3(screenCoordinate.xy, seed.add(7))).sub(0.5);
    return sRGBTransferEOTF(max(sRGBTransferOETF(col).add(n.div(255)), 0));
  })();
  return mat;
}

function pointsGeometry(n, attrs) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aCorner', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]), 2));
  for (const [name, size] of Object.entries(attrs)) geo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(n * size), size));
  geo.instanceCount = n;
  return geo;
}

function starMaterial() {
  const u = starNodeUniforms();
  const mat = additive();
  mat.uniforms = u;
  mat.toneMapped = false;
  const { vertexNode, colorNode } = starNodes(SKY_R * 0.98, u);
  mat.vertexNode = vertexNode;
  mat.colorNode = colorNode;
  return mat;
}

function sunMaterial() {
  const u = { uColor: uniform(new THREE.Color()) };
  const mat = additive();
  mat.uniforms = u;
  const mv = modelViewMatrix.mul(vec4(0, 0, 0, 1));
  const scale = vec2(length(modelWorldMatrix.element(0).xyz), length(modelWorldMatrix.element(1).xyz));
  mat.vertexNode = farClip(vec4(mv.xy.add(positionLocal.xy.mul(scale)), mv.z, mv.w));
  mat.colorNode = Fn(() => {
    const p = uv().mul(2).sub(1).toVar();
    const r = length(p).toVar();
    const disc = rev(0.075, 0.06, r);
    const glow = exp(r.negate().mul(9)).mul(0.9).add(exp(r.negate().mul(3.2)).mul(0.22));
    const a = atan(p.y, p.x).toVar();
    const rays = pow(abs(cos(a.mul(3))), 60).mul(exp(r.negate().mul(4))).mul(0.35).add(pow(abs(cos(a.mul(2).add(0.6))), 90).mul(exp(r.negate().mul(5))).mul(0.25));
    const c = u.uColor.mul(glow.add(rays)).add(vec3(6).mul(disc));
    return c.mul(rev(1, 0.7, r));
  })();
  return mat;
}

const BACKEND = {
  noise: '',
  makeCube: (size) => new CubeRenderTarget(size, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter }),
  makeLookMat: lookMaterial,
  makeBakeMat: bakeMaterial,
  makeStars(n) {
    const starGeo = pointsGeometry(n, { position: 3, aStops: 1, aColor: 3, aSeed: 1 });
    starGeo.instanceCount = 0;
    const starMat = starMaterial();
    const stars = new THREE.Mesh(starGeo, starMat);
    return { starGeo, starMat, stars, setCount: (count, max) => (starGeo.instanceCount = Math.min(count, max)) };
  },
  makeSunMat: sunMaterial,
  prepareBake(r, bakeScene, cubeCamera, cube, isGone) {
    const job = Promise.resolve(r.initialized === false ? r.init() : null).then(() => {
      if (isGone()) return null;
      const was = { target: r.getRenderTarget(), face: r.getActiveCubeFace(), level: r.getActiveMipmapLevel() };
      r.setRenderTarget(cube);
      try {
        return r.compileAsync(bakeScene, cubeCamera.children[0], bakeScene);
      } finally {
        r.setRenderTarget(was.target, was.face, was.level);
      }
    });
    return job.then(
      () => {},
      () => {},
    );
  },
};

export function createSky(opts) {
  return createSkyCore(opts, BACKEND);
}
