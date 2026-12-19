// Volumetric hyperspace tunnel in TSL (WebGPU/WebGL node twin of
// space.js's Houdini Pyro tunnel dome and hyperspace3d/tunnelVolume.js).
// Kept separate from spaceNodes.js so every file stays well under 800 lines.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import {
  Break, Fn, If, Loop, abs, atan, cameraProjectionMatrix, clamp, cos, dot, exp, float, floor, fract,
  length, max, min, mix, modelViewMatrix, normalize, positionLocal, pow, screenCoordinate, select,
  sin, smoothstep, sqrt, texture3D, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { BAKE, DETAIL, STEPS_MOST, detailRound } from '../hyperspace3d/tunnelVolume';
import { TUNNEL_LOOK } from '../hyperspace3d/tunnel';

const TAU = 6.2831853;
const MARCH_STEPS = Math.min(STEPS_MOST, 16);
const fmod = (x, y) => x.sub(y.mul(floor(x.div(y))));
const toLinear = ([r, g, b]) => {
  const c = new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
  return new THREE.Vector3(c.r, c.g, c.b);
};

function standIn() {
  const t = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
  t.needsUpdate = true;
  return t;
}

export function tunnelUniformsNodes({ srgb = false } = {}) {
  return {
    uTime: uniform(0),
    uOn: uniform(0),
    uSrgb: uniform(srgb ? 1 : 0),
    uWind: uniform(0.025),
    uTurn: uniform(TUNNEL_LOOK.turn),
    uFlow: uniform(TUNNEL_LOOK.flow),
    uRound: uniform(TUNNEL_LOOK.round),
    uDeep: uniform(toLinear(TUNNEL_LOOK.deep)),
    uMid: uniform(toLinear(TUNNEL_LOOK.mid)),
    uAzure: uniform(toLinear(TUNNEL_LOOK.azure)),
    uViolet: uniform(toLinear(TUNNEL_LOOK.violet)),
    uPale: uniform(toLinear(TUNNEL_LOOK.pale)),
    uCore: uniform(toLinear(TUNNEL_LOOK.core)),
    uVol: texture3D(standIn()),
    uVolOn: uniform(0),
    uVolSize: uniform(1),
    uVolSteps: uniform(16),
    uVolTop: uniform(new THREE.Vector2(1, 1)),
    uVolShell: uniform(new THREE.Vector4(BAKE.rhoIn, BAKE.rhoOut, BAKE.segments, BAKE.period)),
    uDetail: texture3D(standIn()),
    uDetailOn: uniform(0),
    uDetailMap: uniform(new THREE.Vector4(detailRound(), 1 / DETAIL.block, 1, DETAIL.wide)),
  };
}

const hash3 = Fn(([q]) => {
  const p = fract(q.mul(0.3183099).add(0.1)).mul(17).toVar();
  return fract(p.x.mul(p.y).mul(p.z).mul(p.x.add(p.y).add(p.z)));
}).setLayout({ name: 'cockpitTunnelHash', type: 'float', inputs: [{ name: 'q', type: 'vec3' }] });

const noise3 = Fn(([x]) => {
  const i = floor(x).toVar();
  const g = fract(x);
  const f = g.mul(g).mul(vec3(3).sub(g.mul(2))).toVar();
  const h = (a, b, c) => hash3(i.add(vec3(a, b, c)));
  return mix(
    mix(mix(h(0, 0, 0), h(1, 0, 0), f.x), mix(h(0, 1, 0), h(1, 1, 0), f.x), f.y),
    mix(mix(h(0, 0, 1), h(1, 0, 1), f.x), mix(h(0, 1, 1), h(1, 1, 1), f.x), f.y),
    f.z,
  );
}).setLayout({ name: 'cockpitTunnelNoise', type: 'float', inputs: [{ name: 'x', type: 'vec3' }] });

const cloudOctaves = (q, octaves) => {
  const p = q.toVar();
  const sum = float(0).toVar();
  let a = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum.addAssign(noise3(p).mul(a));
    p.assign(p.mul(2.03).add(vec3(1.7, 9.2, 3.1)));
    a *= 0.5;
  }
  return sum;
};

export function tunnelMaterial(u) {
  const mat = new MeshBasicNodeMaterial({
    side: THREE.BackSide,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    depthTest: false,
    fog: false,
    toneMapped: false,
  });

  // View-centered dome: cancel camera translation so looking around stays centered on the eye
  mat.vertexNode = cameraProjectionMatrix.mul(vec4(modelViewMatrix.mul(vec4(positionLocal, 0)).xyz, 1));
  const vDir = normalize(positionLocal).toVarying('vDir');

  // Explicit .level(0) keeps 3D texture reads legal inside non-uniform Loop/Break/If in WGSL
  // (loadSliceAtlas volumes use LinearFilter with no mipmaps).
  const volAt = (uCoord, d, rho) => {
    const segs = u.uVolShell.z;
    const t = fract(d.sub(float(0.5).div(segs.mul(u.uVolSize)))).mul(segs);
    const seg = min(segs.sub(1), floor(t));
    const y = t.sub(seg).mul(u.uVolSize);
    const next = clamp(y.sub(u.uVolSize.sub(1)), 0, 1);
    const after = fmod(seg.add(1), segs);
    const n = u.uVolSize.div(segs);
    const k = clamp(rho.sub(u.uVolShell.x).div(u.uVolShell.y.sub(u.uVolShell.x)).mul(n), 0.5, n.sub(0.5));
    const half_ = float(0.5).div(u.uVolSize);
    const a = u.uVol.sample(vec3(uCoord, clamp(y.add(0.5).div(u.uVolSize), half_, float(1).sub(half_)), seg.mul(n).add(k).div(u.uVolSize))).level(0).rgb.toVar();
    If(next.greaterThan(0.001), () => {
      const b = u.uVol.sample(vec3(uCoord, half_, after.mul(n).add(k).div(u.uVolSize))).level(0).rgb;
      a.assign(mix(a, b, next));
    });
    return a;
  };

  const detailAt = (ang, depth, rho, time, near) => {
    const q = vec3(
      ang.add(depth.mul(u.uWind)).add(time.mul(u.uTurn)).div(TAU).mul(u.uDetailMap.x),
      depth.mul(0.8).add(time.mul(u.uFlow).mul(0.3)).mul(u.uDetailMap.y),
      rho.mul(u.uDetailMap.y),
    );
    const a = u.uDetail.sample(q).level(0).r.mul(u.uDetailMap.z).toVar();
    If(near.greaterThan(0.15), () => {
      const w = float(1).div(u.uDetailMap.w);
      const b = u.uDetail.sample(q.mul(w).add(vec3(0.37, 0.61, 0.13))).level(0).r.mul(u.uDetailMap.z);
      a.assign(mix(a, a.mul(b), smoothstep(0.15, 0.35, near)));
    });
    return a;
  };

  const marchVolume = (ang, r, time, deep, body, lit, hot, pale) => {
    const rin = u.uVolShell.x;
    const rout = u.uVolShell.y;
    const dr = rout.sub(rin).div(u.uVolSteps);
    const rr = max(r, 0.012);
    const slope = float(0.5).div(rr);
    const ds = dr.mul(sqrt(float(1).add(slope.mul(slope))));
    const acc = vec3(0).toVar();
    const T = float(1).toVar();
    const jp = screenCoordinate.xy.add(floor(time.mul(60)).mul(5.588238));
    const jitter = fract(float(52.9829189).mul(fract(dot(jp, vec2(0.06711056, 0.00583715)))));
    const near = u.uDetailOn.mul(smoothstep(0.18, 0.85, rr));

    Loop(MARCH_STEPS, ({ i }) => {
      If(float(i).greaterThanEqual(u.uVolSteps).or(T.lessThan(0.02)), () => Break());
      const rho = rin.add(float(i).add(jitter).mul(dr));
      const depth = slope.mul(rho);
      const around = ang.add(depth.mul(u.uWind)).add(time.mul(u.uTurn)).div(TAU);
      const down = depth.mul(0.8).add(time.mul(u.uFlow).mul(0.3)).div(u.uVolShell.w);
      const s = volAt(around, down, rho).toVar();
      const fine = float(1).toVar();
      If(near.greaterThan(0.001), () => {
        fine.assign(clamp(detailAt(ang, depth, rho, time, near), 0.25, 2.1));
      });
      const dens = s.r.mul(s.r).mul(u.uVolTop.x).mul(mix(1, fine, near.mul(0.72)));
      const light = s.g.mul(s.g).mul(u.uVolTop.y).mul(mix(1, mix(0.68, 1.24, clamp(fine.mul(0.5), 0, 1)), near));
      // Karma-matched scatter & extinction curve
      const l = clamp(light.div(max(u.uVolTop.y, 1e-4)), 0, 1);
      const c = mix(deep.mul(1.4), body, smoothstep(0.02, 0.16, l)).toVar();
      c.assign(mix(c, lit, smoothstep(0.14, 0.58, l)));
      c.assign(mix(c, pale, smoothstep(0.62, 1.0, l).mul(0.65)));
      c.assign(mix(c, hot, smoothstep(0.55, 0.95, s.b).mul(0.42)));
      const a = float(1).sub(exp(dens.mul(ds).mul(-22.0)));
      const lum = float(0.28).add(pow(l, 0.75).mul(2.15));
      acc.addAssign(T.mul(c.mul(lum).add(deep.mul(0.22))).mul(a));
      T.mulAssign(float(1).sub(a));
    });
    acc.assign(float(1.18).mul(float(1).sub(exp(acc.mul(-0.92)))));
    return vec4(acc.add(T.mul(deep)), float(1).sub(T));
  };

  mat.colorNode = Fn(() => {
    const d = normalize(vDir).toVar();
    const lenXY = length(d.xy);
    const ang = select(lenXY.greaterThan(1e-5), atan(d.y, d.x), 0);
    const r = lenXY.div(max(d.z.negate(), 0.001));
    const rWall = min(lenXY.div(max(abs(d.z), 0.15)), 3.2);
    const ahead = smoothstep(-0.15, 0.25, d.z.negate());
    const depth = float(0.5).div(max(rWall, 0.012));
    const flow = u.uTime.mul(u.uFlow);
    const turn = ang.add(depth.mul(u.uWind)).add(u.uTime.mul(u.uTurn));
    const ring = vec2(cos(turn), sin(turn));
    const far = smoothstep(2.2, 10.0, depth).mul(ahead);

    const n = float(0).toVar();
    const c = vec3(0).toVar();
    If(u.uVolOn.greaterThan(0.5), () => {
      const vol = marchVolume(ang, rWall, u.uTime, u.uDeep, u.uMid, u.uAzure, u.uViolet, u.uPale);
      c.assign(vol.rgb);
      n.assign(vol.a);
    }).Else(() => {
      n.assign(cloudOctaves(vec3(ring.mul(2.2), depth.mul(1.6).add(flow.mul(0.6))), 4));
      c.assign(mix(u.uDeep, u.uMid, smoothstep(0.18, 0.7, n)));
      const w = cloudOctaves(vec3(ring.mul(4.2).add(3), depth.mul(1.4).add(flow.mul(0.55))), 3).div(0.875);
      const ridge = pow(float(1).sub(abs(w.mul(2).sub(1))), 4);
      const lit = ridge.mul(smoothstep(0.3, 0.7, n));
      const lav = smoothstep(0.55, 0.8, noise3(vec3(ring.mul(1.8).add(11), depth.mul(0.6).add(flow.mul(0.25)))));
      c.assign(mix(c, mix(u.uAzure, u.uViolet, lav.mul(0.75)), smoothstep(0.12, 0.55, lit).mul(0.85)));
      c.assign(mix(c, u.uPale, smoothstep(0.5, 0.95, lit).mul(0.45)));
    });

    const d2 = float(0.28).div(max(rWall, 0.012));
    const v = cloudOctaves(vec3(ring.mul(3.2).add(7), d2.mul(2.4).add(flow.mul(0.9))), 3).div(0.875);
    c.addAssign(mix(u.uMid, u.uAzure, 0.7).mul(smoothstep(0.58, 0.9, v)).mul(float(1).sub(far)).mul(0.22));
    const band = pow(float(0.5).add(sin(depth.mul(0.32).add(flow.mul(0.45)).mul(TAU).add(n.mul(2.5))).mul(0.5)), 6);
    c.mulAssign(float(0.88).add(band.mul(0.24)));
    // looking aft (d.z >= 0): fade smoothly into dark ultramarine tunnel walls behind you
    c.assign(mix(u.uDeep.add(c.mul(0.28)), c, ahead));
    // cockpit linear HDR exposure factor on the tunnel walls before adding the forward heart
    c.mulAssign(0.58);
    // blazing blue-white heart ahead (-d.z > 0) + subtle violet/blue haze
    const fwdGate = smoothstep(0.0, 0.18, d.z.negate());
    c.assign(mix(c, mix(u.uMid, u.uPale, 0.3).mul(0.58), far.mul(0.32)));
    c.mulAssign(float(1).add(float(0.07).div(r.add(0.045)).mul(fwdGate)));
    const heart = mix(u.uPale, u.uCore, float(1).sub(smoothstep(0, 0.06, r))).mul(float(0.0016).div(r.mul(r).add(0.00045)));
    const haze = u.uViolet.mul(0.58).mul(exp(r.mul(r).negate().div(0.05))).mul(0.12);
    c.addAssign(heart.add(haze).mul(fwdGate));
    // clean filmic highlight shoulder so low never clips flat white
    const over = max(c.sub(0.62), 0);
    const out = min(c, 0.62).add(float(0.38).mul(float(1).sub(exp(over.negate().div(0.38))))).toVar();
    If(u.uSrgb.greaterThan(0.5), () => {
      out.assign(pow(max(out, 0), vec3(1 / 2.2)));
    });
    return out;
  })();

  mat.opacityNode = u.uOn;
  mat.uniforms = u;
  return mat;
}
