// A capital ship's own light probe. The space light's probe (components/universe/spaceLight.js) is worked out at
// the flown ship, so a capital far from it took that ship's planet-shine: beside Earth a Destroyer looked as it does
// in open space (the owner's RTX 5090, 2026-12-16, #3202). Each capital ship now reads nine numbers of its own,
// the same sky and the worlds near it seen from its own centre (spaceLight.js's lightAt, the probe's own sum), so
// the same hull at the same place takes the same light whether it is flown or not (#3001 7797885019).
//
// Nine numbers rather than one way and a Lambert term: beside a large disc the world fills a wide part of the sky,
// and one direction cannot hold what the probe holds. The cost is nine vec3 uniforms a capital, set as it is drawn.
//
// Classic renderer only. The probe's lookup is wrapped, not its chunk inlined: a function of our own declared after
// three's and a macro of its name, so the space light's finish (./finish.js), which expands three's light chunk for
// its traced shadow, and any other wrapper of the same lookup (lib/three/hullLightShader.js) compose in either order.
// ./finish.js itself is not changed: it is every ship's.
//
//   ownProbeShader({ fragmentShader }) → { fragmentShader, swapped }   pure strings
//   teachOwnProbe(material) → whether it was taught (once each; lit materials only)
//   ownProbeOn(root, lightOf) → how many meshes took the hook: each, as drawn, sets its material's own probe
//     to lightOf(root) (nine [r, g, b], or null for the scene's probe); copies sharing a material each set theirs
//   OWN_PROBE_KEY          its part of a program's cache key

import * as THREE from 'three';

export const OWN_PROBE_KEY = '|ownProbe';

const PARS = `
uniform float uSlOwn;
uniform vec3 uSlOwnSH[ 9 ];`;

const WRAP = `
vec3 slOwnProbeIrradiance( const in vec3 probe[ 9 ], const in vec3 n ) { return uSlOwn > 0.5 ? getLightProbeIrradiance( uSlOwnSH, n ) : getLightProbeIrradiance( probe, n ); }
#ifdef getLightProbeIrradiance
#undef getLightProbeIrradiance
#endif
#define getLightProbeIrradiance( probe, n ) slOwnProbeIrradiance( probe, n )`;

export function ownProbeShader({ fragmentShader }) {
  if (!fragmentShader.includes('#include <common>') || !fragmentShader.includes('#include <lights_pars_begin>')) return { fragmentShader, swapped: false };
  const fs = fragmentShader.replace('#include <common>', `#include <common>${PARS}`).replace('#include <lights_pars_begin>', `#include <lights_pars_begin>${WRAP}`);
  return { fragmentShader: fs, swapped: true };
}

const LIT = (m) => m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);

export function teachOwnProbe(material) {
  if (!LIT(material) || material.userData.ownProbe) return false;
  const own = { uSlOwn: { value: 0 }, uSlOwnSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) } };
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = function (sh, r) {
    before?.call(this, sh, r);
    const out = ownProbeShader(sh);
    if (!out.swapped) return;
    Object.assign(sh.uniforms, own);
    sh.fragmentShader = out.fragmentShader;
  };
  material.customProgramCacheKey = function () {
    return `${key ? key.call(this) : ''}${OWN_PROBE_KEY}`;
  };
  // (not enumerable: Material.copy carries userData through JSON, and a copy isn't taught)
  Object.defineProperty(material.userData, 'ownProbe', { value: own, enumerable: false, configurable: true });
  material.needsUpdate = true;
  return true;
}

const HOOKED = Symbol('ownProbe');

export function ownProbeOn(root, lightOf) {
  let n = 0;
  root?.traverse?.((o) => {
    if (!o.isMesh || o[HOOKED]) return;
    const mats = [].concat(o.material);
    let any = false;
    for (const m of mats) any = (teachOwnProbe(m) || Boolean(m?.userData?.ownProbe)) || any;
    if (!any) return;
    const before = o.onBeforeRender;
    o.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
      before.call(this, renderer, scene, camera, geometry, material, group);
      const own = material?.userData?.ownProbe;
      if (!own) return;
      const sh = lightOf(root);
      own.uSlOwn.value = sh ? 1 : 0;
      if (sh) for (let i = 0; i < 9; i++) own.uSlOwnSH.value[i].set(sh[i][0], sh[i][1], sh[i][2]);
      // (copies share one material and one program: three uploads a material's uniforms between two of its draws
      // only when told)
      material.uniformsNeedUpdate = true;
    };
    o[HOOKED] = true;
    n++;
  });
  return n;
}
