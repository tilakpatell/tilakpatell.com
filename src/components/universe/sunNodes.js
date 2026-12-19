// The node renderer's twin of sun.js, with Astra's granulation, the limb
// darkened a colour at a time and a forward-scattered aureole about it
// (./solarLimb.js: sun.js darkens by one curve and has no aureole). Both renderers use the same texture and the same linear HDR
// gain. snoise is also used for the ejected plasma in cmeNodes.js.
//
// buildSun(T) → { group, update(t, camera) }
// snoise(v) → float: 3D simplex noise (Ashima Arts / Stefan Gustavson, MIT), as nodes

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, If, abs, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, max, min, mix, mod, normalView, normalize, positionLocal, positionView, pow, select, sin, smoothstep, step, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { starNoise } from '../../lib/three/astraFusion';
import { CORONA, SUN } from './layout';
import { AUREOLE, LIMB, fitCorona, solarSurface } from './solarLimb';

// ── the noise ──

// (GLSL’s mod289, x − floor(x / 289) · 289, written out as it was)
const mod289 = (x) => x.sub(floor(x.mul(1.0 / 289.0)).mul(289.0));
const permute = (x) => mod289(x.mul(34.0).add(10.0).mul(x));
const taylorInvSqrt = (r) => float(1.79284291400159).sub(r.mul(0.85373472095314));

// 3D simplex noise (Ashima Arts / Stefan Gustavson, MIT)
export const snoise = Fn(([v]) => {
  const C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const D = vec4(0.0, 0.5, 1.0, 2.0);
  const i0 = floor(v.add(dot(v, C.yyy)));
  const x0 = v.sub(i0).add(dot(i0, C.xxx));
  const g = step(x0.yzx, x0.xyz);
  const l = g.oneMinus();
  const i1 = min(g.xyz, l.zxy);
  const i2 = max(g.xyz, l.zxy);
  const x1 = x0.sub(i1).add(C.xxx);
  const x2 = x0.sub(i2).add(C.yyy);
  const x3 = x0.sub(D.yyy);
  const i = mod289(i0);
  const p = permute(
    permute(permute(i.z.add(vec4(0.0, i1.z, i2.z, 1.0)))
      .add(i.y)
      .add(vec4(0.0, i1.y, i2.y, 1.0)))
      .add(i.x)
      .add(vec4(0.0, i1.x, i2.x, 1.0)),
  );
  const n_ = 0.142857142857;
  const ns = D.wyz.mul(n_).sub(D.xzx);
  const j = p.sub(floor(p.mul(ns.z).mul(ns.z)).mul(49.0));
  const x_ = floor(j.mul(ns.z));
  const y_ = floor(j.sub(x_.mul(7.0)));
  const x = x_.mul(ns.x).add(ns.yyyy);
  const y = y_.mul(ns.x).add(ns.yyyy);
  const h = float(1.0).sub(abs(x)).sub(abs(y));
  const b0 = vec4(x.xy, y.xy);
  const b1 = vec4(x.zw, y.zw);
  const s0 = floor(b0).mul(2.0).add(1.0);
  const s1 = floor(b1).mul(2.0).add(1.0);
  const sh = step(h, vec4(0.0)).negate();
  const a0 = b0.xzyw.add(s0.xzyw.mul(sh.xxyy));
  const a1 = b1.xzyw.add(s1.xzyw.mul(sh.zzww));
  const p0 = vec3(a0.xy, h.x);
  const p1 = vec3(a0.zw, h.y);
  const p2 = vec3(a1.xy, h.z);
  const p3 = vec3(a1.zw, h.w);
  const norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  const q0 = p0.mul(norm.x);
  const q1 = p1.mul(norm.y);
  const q2 = p2.mul(norm.z);
  const q3 = p3.mul(norm.w);
  const m0 = max(float(0.5).sub(vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3))), 0.0);
  const m = m0.mul(m0);
  return dot(m.mul(m), vec4(dot(q0, x0), dot(q1, x1), dot(q2, x2), dot(q3, x3))).mul(105.0);
}).setLayout({ name: 'snoise', type: 'float', inputs: [{ name: 'v', type: 'vec3' }] });

// (the flags a ShaderMaterial has without being asked: no fog, one pass)
const shaderLike = (opts = {}) => new MeshBasicNodeMaterial({ fog: false, forceSinglePass: true, ...opts });

// ── the surface (SURFACE_FRAG, as nodes) ──

function astraGranules(noise, n, footprint) {
  return Fn(() => {
    const sum = float(0).toVar();
    let p = n, span = float(footprint), weight = 0.53;
    for (let octave = 0; octave < 5; octave++) {
      const q = p, width = span, w = weight;
      If(width.lessThan(1.2), () => {
        const i = floor(q), f = fract(q);
        const t = f.mul(f).mul(float(3).sub(f.mul(2)));
        const st = i.xy.add(vec2(37, 17).mul(mod(i.z, 512))).add(t.xy).add(0.5).div(512);
        const rg = noise.sample(st).level(0).rg;
        const sample = mix(rg.x, rg.y, t.z).mul(2).sub(1);
        sum.addAssign(sample.mul(w).mul(smoothstep(0.35, 1.2, width).oneMinus()));
      });
      p = p.yzx.mul(2.07);
      span = span.mul(2.07);
      weight *= 0.54;
    }
    return sum;
  })();
}

function surfaceMaterial(u) {
  const material = shaderLike();
  const n = normalize(positionLocal);
  const turn = u.uTime.mul(0.065).add(sin(n.y.mul(4.5).sub(u.uTime.mul(0.32))).mul(0.22));
  const c = cos(turn), s = sin(turn);
  const p = vec3(c.mul(n.x).add(s.mul(n.z)), n.y, c.mul(n.z).sub(s.mul(n.x)));
  const foot = max(dFdx(p).length(), dFdy(p).length());
  const q = p.add(vec3(u.uTime.mul(0.00033), 0, 0));
  const fine = astraGranules(u.uTerrainNoise, q.mul(254), foot.mul(254));
  const curl = astraGranules(u.uTerrainNoise, p.mul(12).add(fine.mul(0.32)), foot.mul(12));
  const cells = astraGranules(u.uTerrainNoise, p.mul(43).add(curl.mul(2.6)), foot.mul(43));
  const faculae = smoothstep(0.23, 0.63, curl.add(fine.mul(0.3)));
  const spots = smoothstep(0.52, 0.71, curl.sub(abs(cells).mul(0.29)));
  const mu = clamp(dot(normalize(normalView), normalize(positionView.negate())), 0.0, 1.0);
  const d = float(1).sub(mu);
  const limb = vec3(1).sub(vec3(...LIMB.u).mul(d)).sub(vec3(...LIMB.v).mul(d.mul(d)));
  const brightness = float(0.78).add(cells.mul(0.42)).add(fine.mul(0.48)).add(faculae.mul(0.76))
    .mul(spots.mul(0.94).oneMinus()).mul(limb);
  const warm = mix(vec3(1.5, 0.32, 0.045), vec3(2, 1.12, 0.36), clamp(cells.add(0.55).add(fine.mul(0.55)), 0, 1));
  const st = uv().add(vec2(turn.div(6.2831853), 0.0));
  const solar = select(u.uHasMap.greaterThan(0.5), u.uMap.sample(st).r, float(0.585));
  material.colorNode = warm.mul(brightness).mul(solar.mul(0.7).add(0.59)).mul(u.uHeat);
  material.uniforms = u;
  return material;
}

// ── the corona (CORONA_FRAG, as nodes) ──

function coronaMaterial(u) {
  const material = shaderLike({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const c = uv().mul(2.0).sub(1.0).mul(u.uReach); // in the sun's radii
  const r = c.length();
  const n = vec3(c.div(max(r, 1e-6)), 0);
  // (sun.js's CORONA_FRAG: the three near falls, the far one held to FAR of itself, no streamers unless asked)
  const field = astraGranules(u.uTerrainNoise, n.mul(11).add(u.uTime.mul(.018)), 0).mul(u.uStreamers);
  const h = max(0, r.sub(1)).negate();
  const light = exp(h.mul(120)).mul(.56)
    .add(exp(h.mul(float(34).sub(field.mul(22)))).mul(.46).mul(field.mul(.63).add(1)))
    .add(exp(h.mul(4)).mul(.21))
    .add(exp(h.mul(.77)).mul(.057 * FAR));
  // (solarLimb.js's aureole, as nodes: 1 at the limb, so it meets the disc with no ring)
  const { g } = AUREOLE;
  const forward = pow(float((1 - g) ** 2).div(float(1 + g * g).sub(cos(max(0, r.sub(1)).mul(AUREOLE.turn)).mul(2 * g))), 1.5);
  const fade = smoothstep(u.uReach.mul(0.55), u.uReach, r).oneMinus();
  material.colorNode = u.uColor.mul(light.add(forward.mul(AUREOLE.light))).mul(smoothstep(0.97, 1.0, r)).mul(fade);
  material.maskNode = r.greaterThanEqual(0.97).and(r.lessThan(u.uReach));
  material.uniforms = u;
  return material;
}

export const CORONA_COLOUR = Object.freeze([1, 0.34, 0.054]); // (sun.js's)
const FAR = 0.3; // (sun.js's)
const REACH = CORONA.reach; // the corona's reach, in the sun's radii (layout.js: the stations' ring is set by it)

// (what the surface samples when there's no map: never shown, uHasMap is 0)
const blank = () => new THREE.DataTexture(new Uint8Array([255, 140, 38, 255]), 1, 1);

export function buildSun(T = {}) {
  const group = new THREE.Group();
  group.position.set(...SUN.at);
  const map = texture(T.sun ?? blank());
  const surfaceMat = surfaceMaterial({ uTerrainNoise: texture(starNoise()), uMap: map, uHasMap: uniform(T.sun ? 1 : 0), uTime: uniform(0), uHeat: uniform(1) }); // (sun.js's HEAT)
  const surface = solarSurface(SUN.r, T.small, surfaceMat);
  const coronaMat = coronaMaterial({ uTerrainNoise: texture(starNoise()), uTime: uniform(0), uReach: uniform(REACH), uStreamers: uniform(T.streamers ?? 0), uColor: uniform(new THREE.Color(...CORONA_COLOUR)) });
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(SUN.r * REACH * 2, SUN.r * REACH * 2), coronaMat);
  corona.renderOrder = 1;
  group.add(surface, corona);
  return {
    group,
    update(t, camera) {
      surface.rotation.y = t * 0.03;
      surfaceMat.uniforms.uTime.value = t;
      coronaMat.uniforms.uTime.value = t;
      if (camera) fitCorona(corona, camera, SUN.r);
    },
  };
}
