// ../explosions.js on the node renderer: the same plan and pool
// (./blastCore.js), drawn by node materials with the same flags and their
// uniforms on `material.uniforms` under the GLSL's names, so the core's
// `u.uK.value = k` writes them as before. Line for line with the GLSL: the
// card turned by its spin, each frame slid along its motion, the six ways
// weighed by the sun, the fire coloured by the blackbody at the temperature
// seen, each pixel at the depth of the ball's near side; the sparks as
// streaks of a shutter's flight, never under a pixel wide.
//
// createExplosions(opts) → what ../explosions.js's does

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Discard, Fn, If, attribute, cameraFar, cameraNear, cameraProjectionMatrix, clamp, dot, exp, float, floor, fract, int, length, max, min, mix, modelViewMatrix, normalize, positionGeometry, select, sqrt, step, texture, uniform, uniformArray, varying, vec2, vec4, viewZToPerspectiveDepth } from 'three/tsl';
import { BB, createExplosionsWith } from './blastCore';

const blank = new THREE.Texture();

// the blackbody's colour at u (0…1) from the table's BB steps
const blackbodyOf = (table) => (x) => {
  const k = clamp(x, 0, 1).mul(BB - 1);
  const i = int(floor(k));
  return mix(table.element(i), table.element(min(i.add(1), int(BB - 1))), fract(k));
};

// (exported for the twins' comparison: scripts/twin-parity)
export function blastMaterial(table) {
  const u = {
    uPos: texture(blank), uNeg: texture(blank), uMv: texture(blank), uGrid: uniform(new THREE.Vector2(1, 1)), uTileA: uniform(new THREE.Vector2()), uTileB: uniform(new THREE.Vector2()), uScaleA: uniform(1), uScaleB: uniform(1),
    uK: uniform(0), uMotion: uniform(0), uLightTop: uniform(1), uHeatTop: uniform(1), uSunPos: uniform(new THREE.Vector3()), uSunNeg: uniform(new THREE.Vector3()),
    uSunCol: uniform(new THREE.Color()), uAmb: uniform(new THREE.Color()), uAlbedo: uniform(new THREE.Color()), uTint: uniform(new THREE.Color(1, 1, 1)),
    uFire: uniform(1), uSelf: uniform(0), uFade: uniform(1), uSpin: uniform(new THREE.Vector2(1, 0)), uRadius: uniform(0), uHalf: uniform(1.6), uBB: uniformArray(table, 'color'),
  };
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false, fog: false });
  const bb = blackbodyOf(u.uBB);
  const centre = modelViewMatrix.mul(vec4(0, 0, 0, 1));
  const vCentre = varying(centre.xyz, 'vCentre');
  const vP = varying(positionGeometry.xy, 'vP');
  mat.vertexNode = cameraProjectionMatrix.mul(vec4(centre.xy.add(positionGeometry.xy.mul(u.uRadius)), centre.z, 1));
  const tileUv = (tile, q) => vec2(tile.x.add(q.x).div(u.uGrid.x), u.uGrid.y.sub(1).sub(tile.y).add(q.y).div(u.uGrid.y));
  mat.fragmentNode = Fn(() => {
    // the card's point in the bake's frame: turned back by the card's spin
    const p = vec2(vP.x.mul(u.uSpin.x).add(vP.y.mul(u.uSpin.y)), vP.x.negate().mul(u.uSpin.y).add(vP.y.mul(u.uSpin.x)));
    const q = p.mul(0.5).add(0.5);
    If(q.x.lessThan(0.004).or(q.y.lessThan(0.004)).or(q.x.greaterThan(0.996)).or(q.y.greaterThan(0.996)), () => {
      Discard();
    });
    // the point in each frame's own tile (the card is as wide as the wider frame)
    const qA = q.sub(0.5).mul(u.uScaleA).add(0.5);
    const qB = q.sub(0.5).mul(u.uScaleB).add(0.5);
    // each frame slid along its gas's motion toward the moment between them
    const vA = u.uMv.sample(tileUv(u.uTileA, clamp(qA, 0.004, 0.996))).rg.mul(2).sub(1).mul(u.uMotion);
    const vB = u.uMv.sample(tileUv(u.uTileB, clamp(qB, 0.004, 0.996))).rg.mul(2).sub(1).mul(u.uMotion);
    const ra = qA.sub(vA.mul(u.uK));
    const rb = qB.add(vB.mul(u.uK.oneMinus()));
    // (1 inside a tile, 0 outside it: a frame's tile frames only its own gas, and is empty past it)
    const inside = (x) => step(0.004, x.x).mul(step(0.004, x.y)).mul(step(x.x, 0.996)).mul(step(x.y, 0.996));
    const ia = inside(ra);
    const ib = inside(rb);
    const qa = clamp(ra, 0.004, 0.996);
    const qb = clamp(rb, 0.004, 0.996);
    const P = mix(u.uPos.sample(tileUv(u.uTileA, qa)).mul(ia), u.uPos.sample(tileUv(u.uTileB, qb)).mul(ib), u.uK);
    const N = mix(u.uNeg.sample(tileUv(u.uTileA, qa)).mul(ia), u.uNeg.sample(tileUv(u.uTileB, qb)).mul(ib), u.uK);
    const seenT = mix(u.uMv.sample(tileUv(u.uTileA, qa)).a.mul(ia), u.uMv.sample(tileUv(u.uTileB, qb)).a.mul(ib), u.uK);
    // the six ways it was lit (sqrt-encoded), weighed by where the sun is
    const lp = P.rgb.mul(P.rgb).mul(u.uLightTop);
    const ln = N.rgb.mul(N.rgb).mul(u.uLightTop);
    const sun = dot(lp, u.uSunPos).add(dot(ln, u.uSunNeg));
    const around = lp.r.add(lp.g).add(lp.b).add(ln.r).add(ln.g).add(ln.b).div(6);
    const alpha = P.a.mul(u.uFade);
    const lit = u.uAlbedo.mul(u.uSunCol.mul(sun).add(u.uAmb.add(bb(float(0.7)).mul(u.uSelf)).mul(around)));
    // its fire: the heat the eye sees, the colour of the temperature it sees
    const heat = N.a.mul(N.a).mul(u.uHeatTop);
    const col = lit.add(bb(seenT).mul(u.uTint).mul(heat).mul(u.uFire));
    return vec4(col.mul(u.uFade), alpha);
  })();
  // at the depth of the ball's near side (the gas's own radius is uRadius / uHalf)
  const rg = u.uRadius.div(u.uHalf);
  const off = vP.mul(u.uRadius);
  mat.depthNode = viewZToPerspectiveDepth(vCentre.z.add(sqrt(max(rg.mul(rg).sub(dot(off, off)), 0))), cameraNear, cameraFar);
  mat.uniforms = u;
  return mat;
}

export function sparkMaterial(table) {
  const u = { uPixel: uniform(0.001), uBB: uniformArray(table, 'color') };
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
  const bb = blackbodyOf(u.uBB);
  const hw = attribute('aHW', 'vec2');
  const h = modelViewMatrix.mul(vec4(attribute('aHead', 'vec3'), 1));
  const t = modelViewMatrix.mul(vec4(attribute('aTail', 'vec3'), 1));
  const d = h.xy.div(max(h.z.negate(), 1e-4)).sub(t.xy.div(max(t.z.negate(), 1e-4)));
  const dir = select(length(d).greaterThan(1e-6), normalize(d), vec2(1, 0));
  const n = vec2(dir.y.negate(), dir.x);
  const along = positionGeometry.x.mul(0.5).add(0.5);
  const at = mix(t, h, along);
  const w = max(hw.y, u.uPixel.mul(max(at.z.negate(), 1e-4)).mul(0.75));
  mat.vertexNode = cameraProjectionMatrix.mul(vec4(at.xy.add(n.mul(positionGeometry.y).mul(w)).add(dir.mul(positionGeometry.x).mul(w)), at.z, at.w));
  const vHeat = varying(hw.x.mul(hw.y).div(w), 'vHeat');
  const vUv = varying(vec2(along, positionGeometry.y), 'vUv');
  mat.fragmentNode = Fn(() => {
    const k = exp(vUv.y.mul(vUv.y).mul(-3)).mul(mix(0.2, 1, vUv.x));
    return vec4(bb(clamp(vHeat, 0, 1).mul(0.6).add(0.25)).mul(vHeat).mul(vHeat.mul(14).add(2)).mul(k), 0);
  })();
  mat.uniforms = u;
  return mat;
}

export const createExplosions = (opts) => createExplosionsWith({ blastMaterial, sparkMaterial }, opts);
