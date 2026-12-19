// ./tunnel.js on the node renderer: the same tunnel wall in TSL, line for
// line (no GLSL anywhere in its closure), the same uniforms by name on
// `material.uniforms`. tunnel.js says what each part does.
//
//   createPortalTunnelNodeMaterial(opts) → { material, uniforms, update, dispose }, as tunnel.js’s

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, If, abs, clamp, cos, dot, exp, float, fract, mix, normalView, normalize, positionLocal, positionView, pow, sin, smoothstep, texture, uniform, uv, vec2, vec4 } from 'three/tsl';
import { TUNNEL_DOMAIN, TUNNEL_FLOW_TOP } from './core';
import { atlasRamp, placeholderTexture, portalLevel } from './assets';
import { sw } from './faceNodes';
import { takeTunnel, tunnelUniforms, tunnelUpdate } from './shared';

const { cell, fbm, frame, peak, ramp, stop } = sw;
const FLOW = (2 * TUNNEL_FLOW_TOP) / TUNNEL_DOMAIN;

// the wall’s fluid between two frames, wrapped round its tile both ways (tunnel.js’s tn_goo)
function goo(main, flow, tuv, fr) {
  const luv = fract(tuv).toVar();
  const fl = flow.sample(cell(fr.a, luv)).toVar();
  const vel = fl.rg.sub(0.5).mul(FLOW).toVar();
  const A = main.sample(cell(fr.a, fract(luv.sub(vel.mul(fr.k))))).rgb;
  const B = main.sample(cell(fr.b, fract(luv.add(vel.mul(fr.k.oneMinus()))))).rgb;
  return { goo: mix(A, B, fr.k), glint: mix(fl.b, flow.sample(cell(fr.b, luv)).b, fr.k) };
}
// before the atlas has come (tunnel.js’s tn_proc)
function proc(around, flow, t) {
  const a = around.mul(6.2831853);
  const wound = a.add(flow.mul(0.045)).sub(t.mul(0.6));
  const q = vec2(cos(wound), sin(wound)).mul(1.4).add(vec2(flow.mul(0.035), t.mul(-0.3))).toVar();
  const n = fbm(q).toVar();
  const n2 = fbm(q.mul(3).add(vec2(n.mul(1.7), t.mul(0.25)))).toVar();
  const arms = sin(a.mul(3).add(flow.mul(0.11)).sub(t.mul(2.2)).add(n.mul(5))).mul(0.5).add(0.5);
  const pig = smoothstep(0.2, 0.85, arms.mul(0.46).add(n.mul(0.3)).add(n2.mul(0.24))).toVar();
  return vec4(pig.mul(0.75).add(0.25), 1, pig, pow(abs(n2.mul(2).sub(1)).oneMinus(), 7).mul(pig));
}

export function createPortalTunnelNodeMaterial({ atlas = true, blue = false, level, len = 150, rad = 4.6, mouth = null, speed = 42, renderer = null } = {}) {
  const ramp_ = atlasRamp();
  const main = texture(placeholderTexture());
  const flowTex = texture(placeholderTexture());
  const uniforms = {
    ...tunnelUniforms(uniform, { blue, len, rad, mouth, speed }),
    uTunnel: main,
    uTunnelFlow: flowTex,
    uHasAtlas: uniform(0).onRenderUpdate(() => ramp_.value),
  };
  const u = uniforms;
  const material = new MeshBasicNodeMaterial({ side: THREE.BackSide, toneMapped: false, fog: false });
  const vZ = positionLocal.z.negate().toVarying('vZ');
  material.colorNode = Fn(() => {
    const t = u.uTime;
    const flow = vZ.add(t.mul(u.uSpeed)).toVar();
    const tile = u.uRad.mul(Math.PI);
    const tuv = vec2(uv().x.mul(2).add(vZ.mul(0.012)).sub(t.mul(0.04)), flow.div(tile));
    const fr = frame(t, float(0));
    const g = goo(main, flowTex, tuv, fr);
    const S = g.goo.toVar();
    const glint = g.glint.toVar();
    If(u.uHasAtlas.lessThan(0.999), () => {
      const P = proc(uv().x, flow, t).toVar();
      S.assign(mix(P.xyz, S, u.uHasAtlas));
      glint.assign(mix(P.w, glint, u.uHasAtlas));
    });
    const rel = S.x;
    const pig = S.z;
    const hot = stop(5, u.uBlue);
    const col = ramp(pig, u.uBlue).mul(smoothstep(0.2, 0.9, rel).mul(0.7).add(0.45)).mul(1.15).toVar();
    col.addAssign(hot.mul(glint.mul(glint).mul(0.5)));
    const V = normalize(positionView.negate());
    col.addAssign(stop(3, u.uBlue).mul(pow(clamp(abs(dot(normalize(normalView), V)), 0, 1).oneMinus(), 3).mul(0.12).mul(smoothstep(0.4, 0.9, rel))));
    const near = smoothstep(30, 95, vZ).oneMinus();
    col.assign(mix(mix(stop(1, u.uBlue), stop(2, u.uBlue), 0.5).mul(0.9), col, near.mul(0.6).add(0.4)));
    const rr = fract(flow.div(16).add(pig.mul(0.06))).sub(0.5).div(0.05);
    col.addAssign(mix(stop(3, u.uBlue), stop(4, u.uBlue), 0.5).mul(exp(rr.mul(rr).negate()).mul(0.5).add(exp(abs(rr).mul(-0.45)).mul(0.1))).mul(near.mul(0.7).add(0.3)));
    const exitK = smoothstep(u.uMouth.mul(0.5), u.uMouth, vZ);
    col.assign(mix(col, mix(stop(4, u.uBlue), hot, 0.55).mul(u.uExit.mul(0.2).add(1.25)), exitK));
    return peak(col).mul(u.uFade);
  })();
  material.uniforms = uniforms;
  const stopLoad = !atlas ? () => {} : takeTunnel(portalLevel(level), renderer, (set) => {
    main.value = set.tunnel;
    flowTex.value = set.flow;
  }, ramp_);
  return {
    material,
    uniforms,
    update: tunnelUpdate(uniforms),
    dispose() {
      stopLoad();
      material.dispose();
    },
  };
}
