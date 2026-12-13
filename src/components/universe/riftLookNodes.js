// The rift, drawn for the node renderer: riftLook.js's RIFT_FRAG as nodes,
// line for line, the same uniforms (uT, uSeam, uWidth, uFlash, uSeed) on
// `material.uniforms`, so the set pieces' twin writes them as the original
// does, and the same flags. Its output is premultiplied as the original's
// is: the tear's inside covers what is behind it and its light adds. A node
// material asked for premultiplied alpha multiplies its colour by its alpha
// itself, which would put out the light (it has none), so this one is told
// its colour is premultiplied already.
//
// riftMaterial() → a MeshBasicNodeMaterial, its uniforms on `uniforms`

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, atan, clamp, cos, dot, exp, floor, fract, length, log, max, mix, pow, sin, smoothstep, step, uniform, uv, vec2, vec3 } from 'three/tsl';
import { RIFT_LOOK, RIFT_QUAD } from './riftLook';

const hash = (p0) => {
  let p = fract(p0.mul(vec2(0.1031, 0.103)));
  p = p.add(dot(p, p.yx.add(33.33)));
  return fract(p.x.add(p.y).mul(p.x));
};
const noise = (p) => {
  const i = floor(p);
  const f0 = fract(p);
  const f = f0.mul(f0).mul(f0.mul(-2).add(3));
  return mix(mix(hash(i), hash(i.add(vec2(1, 0))), f.x), mix(hash(i.add(vec2(0, 1))), hash(i.add(vec2(1, 1))), f.x), f.y);
};
const fbm = (p) => noise(p).mul(0.5).add(noise(p.mul(2.03).add(5.1)).mul(0.3)).add(noise(p.mul(4.1).add(1.7)).mul(0.2));
// (GLSL's 1.0 - smoothstep(a, b, x))
const fall = (a, b, x) => smoothstep(a, b, x).oneMinus();

export function riftMaterial() {
  const u = { uT: uniform(0), uSeam: uniform(0), uWidth: uniform(0), uFlash: uniform(0), uSeed: uniform(0.5) };
  const material = new MeshBasicNodeMaterial({
    fog: false,
    forceSinglePass: true,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  material.setupPremultipliedAlpha = (builder, output) => output; // (premultiplied already: see above)
  const { uT: t, uSeam, uWidth, uFlash, uSeed } = u;
  const p = uv().mul(2).sub(1).mul(RIFT_QUAD);
  const tilt = uSeed.sub(0.5).mul(0.5).add(RIFT_LOOK.tilt);
  const cs = cos(tilt);
  const sn = sin(tilt);
  const q = vec2(cs.mul(p.x).sub(sn.mul(p.y)), sn.mul(p.x).add(cs.mul(p.y)));
  const halfLen = max(uSeam, 0.001).mul(RIFT_LOOK.len);
  const y = q.y.div(halfLen);
  const along = clamp(y.mul(y).oneMinus(), 0, 1);
  const bend = noise(vec2(q.y.mul(2.3).add(uSeed.mul(17)), 0.5)).sub(0.5).mul(0.16).add(sin(q.y.mul(3.1).add(uSeed.mul(9))).mul(0.035));
  const x = q.x.sub(bend.mul(along));
  const right = smoothstep(-0.03, 0.03, x);
  const rag = mix(fbm(vec2(q.y.mul(6).sub(9).add(uSeed.mul(31)), t.mul(0.35).sub(4))), fbm(vec2(q.y.mul(6).add(9).add(uSeed.mul(31)), t.mul(0.35).add(4))), right);
  const chip = abs(mix(noise(vec2(q.y.mul(24).sub(5), t.mul(0.6))), noise(vec2(q.y.mul(24).add(5), t.mul(0.6))), right).mul(2).sub(1));
  const lip = uWidth.mul(RIFT_LOOK.wide).mul(pow(along, 0.6)).mul(rag.mul(0.5).add(chip.mul(0.22)).add(0.66)).mul(sin(t.mul(1.7).add(q.y.mul(2))).mul(0.04).add(1));
  const d = abs(x).sub(lip);
  const past = max(abs(q.y).sub(halfLen), 0);
  const out1 = length(vec2(max(d, 0), past));
  const inn = max(d.negate(), 0).mul(step(past, 0));
  const shown = smoothstep(0, 0.08, uSeam);
  const fade = fall(RIFT_QUAD * 0.62, RIFT_QUAD, length(p));

  // its lips: white-hot, the light off them cyan, and a violet haze past that
  const hot = exp(out1.mul(-70));
  const near = exp(out1.mul(-15));
  const haze = exp(out1.mul(-4.2));
  let col = vec3(2.4, 2.25, 2.9).mul(hot).mul(1.3).add(vec3(0.3, 1.0, 1.8).mul(near).mul(0.75)).add(vec3(0.5, 0.16, 1.15).mul(haze).mul(0.45));
  col = col.add(vec3(0.42, 0.12, 0.85).mul(exp(length(p).mul(-2.3))).mul(0.3));

  // arcs crawling off its edges, flickering
  const ridgeL = abs(fbm(vec2(q.y.mul(5.5).sub(3).add(uSeed.mul(7)), out1.mul(3.2).sub(t.mul(0.9)))).mul(2).sub(1)).oneMinus();
  const ridgeR = abs(fbm(vec2(q.y.mul(5.5).add(3).add(uSeed.mul(7)), out1.mul(3.2).sub(t.mul(0.9)))).mul(2).sub(1)).oneMinus();
  const flick = noise(vec2(floor(q.y.mul(4)), t.mul(5))).mul(0.7).add(0.3);
  col = col.add(vec3(0.75, 1.3, 2.4).mul(pow(mix(ridgeL, ridgeR, right), 20)).mul(exp(out1.mul(-7.5))).mul(flick).mul(1.6).mul(step(0, d)));

  // motes of light drawn in to it
  const g = vec2(q.y.mul(15), out1.add(t.mul(0.16)).mul(11));
  const gf = fract(g).sub(0.5);
  const mote = step(0.84, hash(floor(g).add(uSeed.mul(7))))
    .mul(exp(dot(gf, gf).mul(-42)))
    .mul(fall(0.18, 0.6, out1))
    .mul(smoothstep(0, 0.05, out1));
  col = col.add(vec3(0.8, 1.05, 1.6).mul(mote).mul(0.9)).mul(shown);

  // inside: somewhere else, dark gas turning and stars streaming out of it
  const open = clamp(uWidth, 0, 1);
  const inside = smoothstep(0, 0.025, inn).mul(open);
  const v = vec2(q.x.mul(2.6), q.y);
  const vr = length(v);
  const va = atan(v.y, v.x);
  const sw = t.mul(0.18);
  const turned = vec2(cos(sw).mul(v.x).sub(sin(sw).mul(v.y)), sin(sw).mul(v.x).add(cos(sw).mul(v.y)));
  const gas = fbm(turned.mul(2.6).add(uSeed.mul(5)));
  let deep = vec3(0.008, 0.005, 0.026).add(mix(vec3(0.02, 0.28, 0.36), vec3(0.42, 0.06, 0.34), smoothstep(0.4, 0.68, gas)).mul(gas).mul(gas).mul(0.9));
  const sg = vec2(va.mul(7), log(vr.add(0.05)).mul(5).sub(t.mul(1.1)));
  const sf = fract(sg).sub(0.5);
  const streak = step(0.78, hash(floor(sg).add(3)))
    .mul(exp(sf.x.mul(sf.x).mul(90).add(sf.y.mul(sf.y).mul(5)).negate()))
    .mul(smoothstep(0.02, 0.5, vr));
  deep = deep.add(vec3(0.85, 0.95, 1.4).mul(streak).mul(1.5));
  deep = deep.add(vec3(0.75, 0.85, 1.4).mul(exp(vr.mul(-4))).mul(0.85));
  deep = deep.add(vec3(1.2, 0.22, 0.85).mul(exp(inn.mul(-22))).mul(0.9));

  // the flash as it tears (and the spark as it goes)
  col = col.add(vec3(2.0, 1.75, 2.8).mul(uFlash).mul(exp(length(p).mul(-4)).mul(0.9).add(exp(abs(x).mul(-30)).mul(along).mul(1.4))));

  const a = inside.mul(0.97).mul(fade);
  const rgb = col.mul(inside.oneMinus()).add(deep.mul(inside)).mul(fade);
  material.colorNode = rgb;
  material.opacityNode = a;
  material.maskNode = max(max(rgb.r, rgb.g), rgb.b).greaterThanEqual(0.003).or(a.greaterThanEqual(0.003));
  material.uniforms = u;
  return material;
}
