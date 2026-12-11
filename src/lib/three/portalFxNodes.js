// What the portal gun does to someone it kills, for the node renderer: the
// same swallow as portalFx.js (portalFxCore.js's, whose header says what it
// does), its disc compiled from Rick’s shared portal (rickPortal.js), with the same flags and the same uniforms, t, seed, open and
// flash, on `material.uniforms`, so the swallow's `u.open.value = …`
// writes them as before.
//
// createPortalFx({ parent }) → { swallow(fig, opts), update(dt), count, dispose }
// meshyJoints(model, unit, tall) → ragdoll.js's [{ obj, len }]
// swirl(o, t, open, seed) → vec4: the portal in premultiplied linear light

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { max, mix, uniform, uv, vec3 } from 'three/tsl';
import { portalLinear as swirl } from './rickPortalFaceNodes';
import { PAD, createPortalFx as createWith, meshyJoints } from './portalFxCore';

export { swirl };

// ── the disc ──

const portalMat = () => {
  const uniforms = { t: uniform(0), seed: uniform(0), open: uniform(0), flash: uniform(0) };
  const material = new MeshBasicNodeMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const c = swirl(uv().mul(2).sub(1).mul(PAD), uniforms.t, uniforms.open, uniforms.seed);
  // the flash as it shuts: the whole disc goes to the lip's light
  const rgb = mix(c.rgb, vec3(0.93, 1.0, 0.7).mul(c.a), uniforms.flash);
  // (the GLSL wrote its colour premultiplied; the node material multiplies
  // by the alpha itself where premultipliedAlpha is set, so it's divided out
  // here: nothing under 0.004 is drawn at all)
  material.colorNode = rgb.div(max(c.a, 0.004));
  material.opacityNode = c.a;
  material.maskNode = c.a.greaterThanEqual(0.004);
  material.uniforms = uniforms;
  return material;
};

export const createPortalFx = ({ parent }) => createWith({ parent, portalMat });
export { meshyJoints };
