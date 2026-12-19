// What both renderers’ portal faces and tunnels share, with no shader of
// either kind in it (./face.js, ./faceNodes.js, ./tunnel.js and
// ./tunnelNodes.js import it; the node renderer’s closure must reach no
// GLSL): the uniforms by name, a caller’s per-frame writes, the atlas taken
// up as it comes, and the face built on its funnel with its drops.
//
//   faceUniforms(make, { blue, radius, depth, seed }) → the shared uniforms,
//     `make` turning a value into a uniform of the renderer’s kind
//   portalUpdate(uniforms) → update(t, open, { surge, burp, spin, arc, strike, fade, flash, blue, seed })
//   takeAtlas(level, renderer, take, ramp) → stop(): hands the atlas to `take`
//     once loaded (at once, and with no fade, if it already was)
//   faceOn(makeMaterial, makeDroplets, { lip, rings, segs, funnel, droplets, ...material’s })
//   tunnelUniforms(make, { blue, len, rad, mouth, speed }), tunnelUpdate(uniforms)
//     → update(t, { fade, exit, blue, speed }), takeTunnel(level, renderer, take, ramp)

import * as THREE from 'three';
import { PORTAL_HALF } from './core';
import { loadPortalSwirl, loadPortalTunnel, portalSwirlNow, portalTunnelNow } from './assets';
import { createPortalFunnelGeometry } from './geometry';

export const OPTS = { surge: 'uSurge', burp: 'uBurp', spin: 'uSpin', arc: 'uArc', strike: 'uStrike', fade: 'uFade', flash: 'uFlash', blue: 'uBlue', seed: 'uSeed' };
// a caller’s per-frame writes: the time, the opening, and any of OPTS
export function portalUpdate(uniforms) {
  return (t, open, opts = {}) => {
    if (t != null) uniforms.uTime.value = t;
    if (open != null) uniforms.uOpen.value = open;
    for (const k in OPTS) if (opts[k] != null) uniforms[OPTS[k]].value = typeof opts[k] === 'boolean' ? Number(opts[k]) : opts[k];
  };
}

// The uniforms both renderers’ faces share, as `make` (a value → a uniform) builds them.
export function faceUniforms(make, { blue = false, radius = 1, depth = 0.16, seed = 0 } = {}) {
  return {
    uTime: make(0), uOpen: make(1), uSeed: make(seed), uBlue: make(blue ? 1 : 0), uSurge: make(0), uBurp: make(1),
    uSpin: make(0), uArc: make(0), uStrike: make(0), uFade: make(1), uFlash: make(0), uRadius: make(radius), uDepth: make(depth),
  };
}

// the atlas into a face’s uniforms once it has come (at once, if it already had)
export function takeAtlas(level, renderer, take, ramp) {
  let live = true;
  const have = portalSwirlNow(level);
  if (have) {
    take(have);
    ramp.start(true);
  } else {
    loadPortalSwirl(level, { renderer }).then(
      (set) => {
        if (!live) return;
        take(set);
        ramp.start();
      },
      () => {},
    );
  }
  return () => {
    live = false;
  };
}

// The face on its funnel, `lip` across, with its drops: what most callers want.
export function faceOn(make, makeDroplets, { lip = 1, rings, segs, funnel = 0.28, droplets = 14, ...opts } = {}) {
  const face = make({ ...opts, radius: lip * PORTAL_HALF });
  const geometry = createPortalFunnelGeometry({ rings, segs, depth: funnel, radius: lip * PORTAL_HALF });
  const mesh = new THREE.Mesh(geometry, face.material);
  const drops = droplets > 0 ? makeDroplets({ count: droplets, radius: lip * PORTAL_HALF, seed: (opts.seed ?? 0) + 1, blue: opts.blue, light: opts.light, uniforms: face.uniforms }) : null;
  if (drops) mesh.add(drops.mesh);
  const write = face.update;
  return {
    mesh,
    material: face.material,
    uniforms: face.uniforms,
    droplets: drops,
    update(t, open, o) {
      write(t, open, o);
      drops?.update(t ?? face.uniforms.uTime.value, open ?? face.uniforms.uOpen.value);
    },
    dispose() {
      face.dispose();
      geometry.dispose();
      drops?.dispose();
    },
  };
}

// the uniforms both renderers’ tunnels share, as `make` builds them
export function tunnelUniforms(make, { blue = false, len = 150, rad = 4.6, mouth = null, speed = 42 } = {}) {
  return { uTime: make(0), uFade: make(1), uBlue: make(blue ? 1 : 0), uSpeed: make(speed), uLen: make(len), uRad: make(rad), uMouth: make(mouth ?? len * 0.97), uExit: make(0) };
}
export const tunnelUpdate = (u) => (t, { fade, exit, blue, speed } = {}) => {
  if (t != null) u.uTime.value = t;
  if (fade != null) u.uFade.value = fade;
  if (exit != null) u.uExit.value = exit;
  if (blue != null) u.uBlue.value = Number(blue);
  if (speed != null) u.uSpeed.value = speed;
};
// the atlas into a tunnel’s uniforms once it has come
export function takeTunnel(level, renderer, take, ramp) {
  let live = true;
  const have = portalTunnelNow(level);
  if (have) {
    take(have);
    ramp.start(true);
  } else {
    loadPortalTunnel(level, { renderer }).then((set) => live && (take(set), ramp.start()), () => {});
  }
  return () => {
    live = false;
  };
}
