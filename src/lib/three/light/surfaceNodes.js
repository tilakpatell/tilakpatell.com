// lighting engine v2's surface terms on the node renderer: ./surface.js's four, as node hooks
// (../hookNodes.js) on a standard node material, the same numbers (SURFACE). Three's PhysicalLightingModel
// already does Lagarde's specular occlusion and its multiple-scattering compensation; these are what it leaves
// out, put on after it:
//
// - the lobe widened by the shading normal's screen spread (setupVariants: roughness after three's own);
// - each direct light micro-shadowed by the occlusion map's cone (onDirect; a material with an occlusion map);
// - the bounce back in the occlusion's shade by the albedo (onIndirect, after the model's own occlusion;
//   not on a material whose shade the space light's finish forms: `ownShade`);
// - the environment's reflection faded under the geometry's horizon (onIndirect).
//
//   surfaceTerms(material, { bounce }) → material, hooked once (a standard node material; anything else as it was)
//   specularAANode(roughness, normal), microShadowNode(ao, nDotL), bounceGainNode(ao, albedo), horizonNode(r, ng)

import { abs, clamp, dFdx, dFdy, diffuseColor, dot, float, materialAO, max, metalness, min, normalView, normalViewGeometry, reflectView, roughness, sqrt, vec3 } from 'three/tsl';
import { onDirect, onIndirect, wrap } from '../hookNodes';
import { SURFACE } from './surface';

export const specularAANode = (r, n) => {
  const dndx = dFdx(n);
  const dndy = dFdy(n);
  const variance = min(float(SURFACE.specAA.sigma2).mul(dot(dndx, dndx).add(dot(dndy, dndy))), SURFACE.specAA.max);
  const a2 = r.mul(r).mul(r).mul(r);
  return max(r, sqrt(sqrt(clamp(a2.add(variance), 0, 1))));
};

export const microShadowNode = (ao, nDotL) => clamp(abs(nDotL).add(ao.mul(ao).mul(2)).sub(1), 0, 1);

export const bounceGainNode = (ao, albedo) => {
  const { a, b, c } = SURFACE.bounce;
  const A = albedo.mul(a[0]).add(a[1]);
  const B = albedo.mul(b[0]).add(b[1]);
  const C = albedo.mul(c[0]).add(c[1]);
  return max(vec3(1), ao.mul(A).add(B).mul(ao).add(C));
};

export const horizonNode = (r, ng) => {
  const h = clamp(dot(r, ng).mul(SURFACE.horizon).add(1), 0, 1);
  return h.mul(h);
};

export function surfaceTerms(m, { bounce = true } = {}) {
  if (!m?.isMeshStandardNodeMaterial || m.userData.surfaceTerms) return m;
  Object.defineProperty(m.userData, 'surfaceTerms', { value: true, enumerable: false, configurable: true });
  wrap(
    m,
    'setupVariants',
    (out) => {
      roughness.assign(specularAANode(roughness, normalView));
      return out;
    },
    'v2:specAA',
  );
  const occluded = Boolean(m.aoMap);
  if (occluded) {
    const ao = clamp(materialAO, 0, 1);
    onDirect(m, (input, call) => call({ ...input, lightColor: input.lightColor.mul(microShadowNode(ao, dot(normalView, input.lightDirection))) }), 'v2:micro');
  }
  onIndirect(
    m,
    (reflected) => {
      if (occluded && bounce) reflected.indirectDiffuse.mulAssign(bounceGainNode(clamp(materialAO, 0, 1), diffuseColor.rgb.mul(metalness.oneMinus())));
      reflected.indirectSpecular.mulAssign(horizonNode(reflectView, normalViewGeometry));
    },
    `v2:indirect${occluded && bounce ? ':bounce' : ''}`,
  );
  return m;
}
