// ./face.js on the node renderer: the same portal face, its stages written in
// TSL line for line (no GLSL anywhere in its closure), the same uniforms by
// name on `material.uniforms` (so `.value` writes them as before), the same
// funnel, drops and atlas. face.js says what each part does.
//
//   createPortalFaceNodeMaterial(opts) → { material, uniforms, update, dispose }, as face.js’s
//   createPortalFace(opts) → as face.js’s, on node materials
//   createPortalDroplets(opts) → as face.js’s
//   sw (the shared functions, as nodes): hash, noise, fbm, rot, cell, frame,
//     turn, proc, ramp, stop, peak, goo

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import {
  Fn, If, Loop, abs, atan, clamp, cos, dot, exp, faceDirection, float, floor, fract, length, log, max, mix, mod, modelViewMatrix,
  normalView, normalize, positionLocal, positionView, pow, select, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { PEAK_KNEE, PORTAL_BLUE_PALETTE, PORTAL_COLS, PORTAL_FLOW_TOP, PORTAL_FPS, PORTAL_FRAMES, PORTAL_HALF, PORTAL_PEAK, PORTAL_ROWS, PORTAL_SOURCE_PALETTE } from './core';
import { atlasRamp, placeholderTexture, portalLevel } from './assets';
import { createPortalDroplets as dropletsOn } from './geometry';
import { faceOn, faceUniforms, portalUpdate, takeAtlas } from './shared';

const HALF = PORTAL_HALF;
const hash = (p) => {
  const q = fract(vec3(p.x, p.y, p.x).mul(0.1031)).toVar();
  q.addAssign(dot(q, q.yzx.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
};
const hash1 = (v) => {
  const n = fract(float(v).mul(0.1031)).toVar();
  n.mulAssign(n.add(33.33));
  n.mulAssign(n.add(n));
  return fract(n);
};
function noise(p) {
  const i = floor(p).toVar();
  const q = fract(p).toVar();
  const s = q.mul(q).mul(q.mul(-2).add(3));
  return mix(mix(hash(i), hash(i.add(vec2(1, 0))), s.x), mix(hash(i.add(vec2(0, 1))), hash(i.add(vec2(1, 1))), s.x), s.y);
}
function fbm(p) {
  let s = float(0);
  let q = p;
  for (let i = 0, a = 0.5; i < 3; i++, a *= 0.5) {
    s = s.add(noise(q).mul(a));
    // (GLSL's mat2(1.6, 1.2, -1.2, 1.6) * q, written out: its columns are the first two and the last two)
    q = vec2(q.x.mul(1.6).sub(q.y.mul(1.2)), q.x.mul(1.2).add(q.y.mul(1.6)));
  }
  return s;
}
const rot = (p, a) => {
  const c = cos(a);
  const s = sin(a);
  return vec2(c.mul(p.x).sub(s.mul(p.y)), s.mul(p.x).add(c.mul(p.y)));
};
function cell(i, luv) {
  const l = clamp(luv, vec2(0.003), vec2(0.997));
  const c = mod(i, PORTAL_COLS);
  const r = floor(float(i).div(PORTAL_COLS));
  return vec2(c.add(l.x).div(PORTAL_COLS), float(1).sub(r.add(1).sub(l.y).div(PORTAL_ROWS)));
}
function frame(t, seed) {
  const fr = t.mul(PORTAL_FPS).mul(fract(seed.mul(0.7548777)).mul(0.16).add(0.92)).add(fract(seed.mul(0.6180339)).mul(PORTAL_FRAMES)).toVar();
  const a = mod(floor(fr), PORTAL_FRAMES).toVar();
  return { a, b: mod(a.add(1), PORTAL_FRAMES), k: fract(fr) };
}
const turn = (seed, spin, open) => seed.mul(2.39996).add(spin).add(open.oneMinus().mul(5));
// the fluid before its atlas has come: vec4(relief, mask, pigment, glint)
function proc(o, t, seed) {
  const r = length(o);
  const a = select(r.greaterThan(1e-5), atan(o.y, o.x), float(0));
  const ring = vec2(cos(a), sin(a));
  const lump = fbm(ring.mul(1.6).add(vec2(seed.mul(3.1), t.mul(0.35)))).sub(0.5).mul(0.34).add(pow(noise(ring.mul(3.4).add(vec2(seed, t.mul(0.3)))), 4).mul(0.2));
  const d = r.div(lump.add(1)).toVar();
  const mask = smoothstep(0.86, 1.04, d).oneMinus().toVar();
  const wind = log(d.add(0.08)).mul(-3.15);
  const w = rot(o, wind.sub(t.mul(1.6)));
  const n1 = fbm(w.mul(2.4).add(seed)).toVar();
  const n2 = fbm(w.mul(6).sub(seed).add(n1.mul(1.5))).toVar();
  const arm = sin(a.add(wind).sub(t.mul(1.6)).mul(3).add(n1.sub(0.5).mul(4))).mul(0.5).add(0.5);
  const pig = max(clamp(arm.mul(0.55).add(n1.mul(0.3)).add(n2.mul(0.3)).sub(0.1), 0, 1), smoothstep(0, 0.2, d).oneMinus()).toVar();
  return vec4(pow(mask, 0.45).mul(pig.mul(0.45).add(0.38)), mask, pig.mul(mask), clamp(pow(n2, 5).mul(2).mul(mask), 0, 1));
}
const G = PORTAL_SOURCE_PALETTE.map((s) => vec3(...s.linear));
const B = PORTAL_BLUE_PALETTE.map((s) => vec3(...s.linear));
const stop = (i, blue) => mix(G[i], B[i], blue);
function ramp(x, blue) {
  let c = mix(stop(0, blue), stop(1, blue), smoothstep(0, 0.26, x));
  c = mix(c, stop(2, blue), smoothstep(0.26, 0.5, x));
  c = mix(c, stop(3, blue), smoothstep(0.5, 0.74, x));
  c = mix(c, stop(4, blue), smoothstep(0.74, 0.9, x));
  return mix(c, stop(5, blue), smoothstep(0.9, 1, x));
}
function peak(c) {
  const p = max(c.r, max(c.g, c.b)).toVar();
  const span = PORTAL_PEAK - PEAK_KNEE;
  const eased = exp(p.sub(PEAK_KNEE).div(-span)).oneMinus().mul(span).add(PEAK_KNEE);
  return select(p.greaterThan(PEAK_KNEE), c.mul(eased.div(max(p, 1e-4))), c);
}
// the optical flow between two frames: { goo: vec3(relief, mask, pigment), glint }
function goo(swirl, flow, luv, fr) {
  const fl = flow.sample(cell(fr.a, luv)).toVar();
  const vel = fl.rg.sub(0.5).mul(PORTAL_FLOW_TOP / HALF).toVar();
  const A = swirl.sample(cell(fr.a, luv.sub(vel.mul(fr.k)))).rgb;
  const Bs = swirl.sample(cell(fr.b, luv.add(vel.mul(fr.k.oneMinus())))).rgb;
  return { goo: mix(A, Bs, fr.k), glint: mix(fl.b, flow.sample(cell(fr.b, luv)).b, fr.k) };
}
export const sw = { hash, hash1, noise, fbm, rot, cell, frame, turn, proc, ramp, stop, peak, goo };

// lightning: vec2(bolt, halo), three forked threads (face.js’s sw_bolts)
const bolts = Fn(([o, d, strike]) => {
  const a = select(d.greaterThan(1e-5), atan(o.y, o.x), float(0));
  const bolt = float(0).toVar();
  const halo = float(0).toVar();
  Loop(3, ({ i }) => {
    const fi = float(i);
    const b0 = hash1(strike.mul(91.7).add(fi.mul(5.3))).mul(6.2832);
    const jag = noise(vec2(d.mul(9).add(fi.mul(3.1)), strike.mul(40).add(fi))).sub(0.5).mul(0.9).add(noise(vec2(d.mul(23).add(fi), strike.mul(17).add(fi.mul(2)))).sub(0.5).mul(0.35));
    const da = abs(mod(a.add(d.mul(1.2)).sub(b0).sub(jag).add(3.14159), 6.2832).sub(3.14159)).mul(d).toVar();
    const reach = hash1(strike.mul(13.1).add(fi)).mul(0.45).add(0.55);
    const on = smoothstep(0.08, 0.16, d).mul(smoothstep(reach.sub(0.1), reach, d).oneMinus());
    bolt.assign(max(bolt, exp(da.mul(da).mul(-9000)).mul(on)));
    halo.assign(max(halo, exp(da.mul(da).mul(-500)).mul(on)));
  });
  return vec2(bolt, halo);
});

const LIGHT = normalize(vec3(-0.35, 0.55, 0.76));
const FLAGS = { transparent: true, premultipliedAlpha: true, toneMapped: false, fog: false };

export function createPortalFaceNodeMaterial({ atlas = true, blue = false, depthWrite = false, level, radius = 1, depth = 0.16, seed = 0, side = THREE.DoubleSide, aliases = null, renderer = null } = {}) {
  const lvl = portalLevel(level);
  const ramp_ = atlasRamp();
  const swirlTex = texture(placeholderTexture());
  const flowTex = texture(placeholderTexture());
  const uniforms = {
    ...faceUniforms(uniform, { blue, radius, depth, seed }),
    uSwirl: swirlTex,
    uFlow: flowTex,
    uTexel: uniform(1 / 512),
    uHasAtlas: uniform(0).onRenderUpdate(() => ramp_.value),
  };
  const u = uniforms;
  for (const [k, name] of Object.entries(aliases ?? {})) uniforms[k] = uniforms[name];
  const material = new MeshBasicNodeMaterial({ ...FLAGS, depthWrite, side });

  const open = clamp(u.uOpen, 0, 1);
  const swell = u.uSurge.mul(0.06).add(sin(u.uBurp.mul(3.14159)).mul(0.06)).add(1);
  const t = u.uTime;
  const seedN = u.uSeed;

  // the vertex stage: the funnel heaved by the relief, a wave round the lip, grown from a point
  material.positionNode = Fn(() => {
    const o0 = uv().mul(2).sub(1).mul(HALF).div(swell).toVar();
    const o = rot(o0, turn(seedN, u.uSpin, open).negate());
    const luv = o.div(2 * HALF).add(0.5).toVar();
    const fr = frame(t, seedN);
    const ra = mix(swirlTex.sample(cell(fr.a, luv)).level(0).r, swirlTex.sample(cell(fr.b, luv)).level(0).r, fr.k);
    const rp = float(0).toVar();
    If(u.uHasAtlas.lessThan(0.999), () => {
      rp.assign(proc(o, t, seedN).x);
    });
    const rel = mix(rp, ra, u.uHasAtlas);
    const dN = length(o0).toVar();
    const taper = smoothstep(0.92, 1.1, dN).oneMinus();
    const ang = select(dN.greaterThan(1e-5), atan(o0.y, o0.x), float(0));
    const lipBand = exp(dN.sub(1).mul(dN.sub(1)).div(-0.012)).mul(smoothstep(1.0, 1.16, dN).oneMinus());
    const wave = sin(ang.mul(5).add(t.mul(3.1))).mul(0.5).add(sin(ang.mul(9).sub(t.mul(4.3))).mul(0.25)).mul(lipBand);
    const lift = rel.sub(0.45).mul(u.uDepth).mul(taper).mul(u.uSurge.mul(0.6).add(1)).add(wave.mul(0.03)).mul(u.uRadius).div(HALF);
    return positionLocal.add(vec3(0, 0, lift)).mul(open);
  })();

  // the fragment stage: the fluid, its wet light, the show’s colours, the silhouette and the close glow round it
  const shade = Fn(() => {
    const o0 = uv().mul(2).sub(1).mul(HALF).div(swell).toVar();
    const r0 = length(o0).toVar();
    const tn = turn(seedN, u.uSpin, open).toVar();
    const o = rot(o0, tn.negate()).toVar();
    const luv = o.div(2 * HALF).add(0.5).toVar();
    const fr = frame(t, seedN);
    const g0 = goo(swirlTex, flowTex, luv, fr);
    const S = g0.goo.toVar();
    const glint = g0.glint.toVar();
    const e = u.uTexel.mul(2.5);
    const ex = vec2(e, 0);
    const ey = vec2(0, e);
    const slope = vec2(
      swirlTex.sample(cell(fr.a, luv.add(ex))).r.sub(swirlTex.sample(cell(fr.a, luv.sub(ex))).r),
      swirlTex.sample(cell(fr.a, luv.add(ey))).r.sub(swirlTex.sample(cell(fr.a, luv.sub(ey))).r),
    ).div(e.mul(2)).mul(u.uHasAtlas);
    If(u.uHasAtlas.lessThan(0.999), () => {
      const P = proc(o, t, seedN).toVar();
      S.assign(mix(P.xyz, S, u.uHasAtlas));
      glint.assign(mix(P.w, glint, u.uHasAtlas));
    });
    const relief = S.x;
    const alpha = smoothstep(0.1, 0.34, S.y).toVar();
    const pig = pow(clamp(S.z.add(glint.mul(0.16)), 0, 1), 0.8).toVar();

    const g = rot(slope, tn).mul(u.uDepth).div(2 * HALF).mul(1.2);
    const tx = normalize(modelViewMatrix.mul(vec4(1, 0, 0, 0)).xyz);
    const ty = normalize(modelViewMatrix.mul(vec4(0, 1, 0, 0)).xyz);
    const N = normalize(normalView.sub(tx.mul(g.x)).sub(ty.mul(g.y))).mul(faceDirection).toVar();
    const V = normalize(positionView.negate()).toVar();
    const H = normalize(LIGHT.add(V));
    const ndh = max(dot(N, H), 0).toVar();
    const spec = pow(ndh, 90).mul(1.1).add(pow(ndh, 16).mul(0.12));
    const fres = pow(clamp(abs(dot(N, V)), 0, 1).oneMinus(), 4);

    const hot = stop(5, u.uBlue);
    const col = ramp(pig, u.uBlue).mul(smoothstep(0.12, 0.88, relief).mul(0.5).add(0.62)).mul(1.15).toVar();
    const shine = mix(stop(3, u.uBlue), mix(hot, vec3(1), 0.15), smoothstep(0.3, 0.8, pig)).toVar();
    col.addAssign(shine.mul(glint.mul(glint).mul(0.6)));
    col.addAssign(shine.mul(spec).mul(glint.mul(0.5).add(0.12).add(smoothstep(0.45, 0.85, relief).mul(0.55))));
    col.addAssign(stop(3, u.uBlue).mul(fres.mul(0.4)));
    col.addAssign(hot.mul(exp(dot(o0, o0).div(-0.014)).mul(u.uSurge.mul(0.8).add(0.9))));
    const sd = r0.sub(u.uBurp.mul(1.7)).mul(13);
    const shock = exp(sd.mul(sd).negate()).mul(u.uBurp.oneMinus()).toVar();
    col.addAssign(hot.mul(shock.mul(1.4)));
    If(u.uArc.greaterThan(0), () => {
      const b = bolts(o0, r0, u.uStrike);
      col.addAssign(stop(3, u.uBlue).mul(b.y.mul(0.8)).add(hot.mul(b.x.mul(2))).mul(u.uArc));
    });
    col.assign(peak(mix(col, hot.mul(1.2), u.uFlash)));

    const out = max(r0.sub(1), 0);
    const halo = smoothstep(0, 0.14, S.y).mul(0.55)
      .add(exp(out.mul(-6)).mul(0.22).mul(u.uSurge.mul(0.9).add(u.uArc.mul(0.4)).add(1)))
      .add(shock.mul(0.6))
      .mul(smoothstep(HALF * 0.82, HALF, r0.mul(swell)).oneMinus())
      .mul(alpha.oneMinus())
      .toVar();
    const rgb = col.mul(alpha).add(mix(stop(2, u.uBlue), stop(3, u.uBlue), 0.35).mul(0.55).mul(halo)).mul(u.uFade);
    const a = max(alpha, halo.mul(0.3)).mul(u.uFade);
    return vec4(rgb, a);
  })().toVar();
  // (the node material multiplies by the alpha itself where premultipliedAlpha is set, so it is divided out here)
  material.colorNode = shade.rgb.div(max(shade.a, 0.004));
  material.opacityNode = shade.a;
  material.maskNode = shade.a.greaterThanEqual(0.004);
  material.uniforms = uniforms;

  const stopLoad = !atlas ? () => {} : takeAtlas(lvl, renderer, (set) => {
    swirlTex.value = set.swirl;
    flowTex.value = set.flow;
    uniforms.uTexel.value = 1 / set.cell;
  }, ramp_);
  return {
    material,
    uniforms,
    update: portalUpdate(uniforms),
    dispose() {
      stopLoad();
      material.dispose();
    },
  };
}

// a globule of the goo, as face.js’s
export function createPortalDroplets({ blue = false, uniforms = null, ...opts } = {}) {
  const u = { uBlue: uniforms?.uBlue ?? uniform(blue ? 1 : 0), uFade: uniforms?.uFade ?? uniform(1) };
  const material = new MeshBasicNodeMaterial({ ...FLAGS, depthWrite: false, side: THREE.FrontSide });
  const N = normalize(normalView);
  const V = normalize(positionView.negate());
  const fres = pow(clamp(abs(dot(N, V)), 0, 1).oneMinus(), 2.2);
  const col = mix(mix(stop(3, u.uBlue), stop(4, u.uBlue), 0.5).mul(1.15), stop(1, u.uBlue).mul(0.7), fres)
    .add(stop(5, u.uBlue).mul(pow(max(dot(N, normalize(LIGHT.add(V))), 0), 70).mul(1.3)));
  material.colorNode = peak(col);
  material.opacityNode = u.uFade;
  material.uniforms = u;
  const d = dropletsOn({ ...opts, blue, node: true, material });
  return { ...d, material, dispose: () => (d.dispose(), material.dispose()) };
}

export const createPortalFace = (opts = {}) => faceOn(createPortalFaceNodeMaterial, createPortalDroplets, opts);
