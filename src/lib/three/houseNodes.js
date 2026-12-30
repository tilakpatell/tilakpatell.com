// house.js on the node renderer: the one look every world wears, its
// shade a colour with its form kept and its fog the sky, as node hooks (./hookNodes.js)
// on node materials. Shared pure helpers live in ./houseCore.js (free of GLSL).

import { MeshLambertNodeMaterial, MeshPhongNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { clamp, diffuseColor, dot, emissive, max, metalness, mix, normalWorldGeometry, normalize, positionWorld, pow, select, smoothstep, uniform, vec3 } from 'three/tsl';
import { asNode, onColor, onFog, onLight, viewRay } from './hookNodes';
import { surfaceTerms } from './light/surfaceNodes';
import { LIT, LOOK, PHYSICAL, STANDARD, createHouseBase, envLevel, houseOnWith, makeLookUniforms, ownShade, shadowFor, shadowFromEnv } from './houseCore';

export { LOOK, PHYSICAL, envLevel, shadowFor, shadowFromEnv };

const lookLuma = (c) => dot(c, vec3(0.2126, 0.7152, 0.0722));
const houseSky = (u, d) => {
  const c = select(d.y.lessThan(0), u.uLookFogLow.mul(u.uLookFogBelow), mix(u.uLookFogLow, u.uLookFogHigh, pow(max(d.y, 0), 0.5)));
  return c.add(u.uLookHalo.mul(pow(max(dot(d, u.uLookSunDir), 0), 6)));
};

function sheened(opts, { specular = 0x111111, shininess = 30 } = {}) {
  const node = (v) => v != null && typeof v === 'object' && v.isNode;
  const m = new MeshPhongNodeMaterial({ ...opts, ...(node(specular) ? {} : { specular }), ...(node(shininess) ? {} : { shininess }) });
  if (node(specular)) m.specularNode = specular;
  if (node(shininess)) m.shininessNode = shininess;
  return m;
}

function finished(opts, standard) {
  const { roughness, metalness: met, ...rest } = { ...STANDARD, ...(standard === true ? {} : standard) };
  const m = new MeshStandardNodeMaterial({ ...rest, ...(roughness?.isNode ? {} : { roughness }), ...(met?.isNode ? {} : { metalness: met }), ...opts });
  if (roughness?.isNode) m.roughnessNode = roughness;
  if (met?.isNode) m.metalnessNode = met;
  return m;
}

export function createHouse(look = {}) {
  const physical = look.physical === true;
  const fog = look.fog !== false;
  const uniforms = makeLookUniforms(uniform);
  let grounded = null;
  const patched = new Set();
  const twins = new WeakMap();
  const own = { ...uniforms };
  const tag = () => `house${grounded ? ':ground' : ''}${fog ? '' : ':nofog'}`;

  const patch = (m) => {
    if (!LIT(m) || m.userData.house || m.userData.noHouse) return false;
    const u = uniforms;
    onColor(
      m,
      (d) => {
        if (!grounded) return null;
        const p = positionWorld;
        const at = p.xz.sub(grounded.uniforms.uGroundRect.xy).mul(grounded.uniforms.uGroundRect.zw);
        const inside = at.x.greaterThan(0).and(at.y.greaterThan(0)).and(at.x.lessThan(1)).and(at.y.lessThan(1));
        const near = pow(clamp(p.y.sub(grounded.groundHeight(p.xz)).div(u.uLookBounce.x).oneMinus(), 0, 1), 2).mul(u.uLookBounce.y);
        const down = clamp(normalize(normalWorldGeometry).y.negate().add(u.uLookBounce.z).mul(1.5), 0, 1);
        return select(inside, mix(d.rgb, grounded.groundColour(p.xz), near.mul(down)), d.rgb);
      },
      tag,
      own,
    );
    onLight(
      m,
      (light) => {
        const albedo = diffuseColor.rgb;
        const lit = light.sub(emissive);
        const k = lookLuma(lit).div(max(lookLuma(albedo.mul(u.uLookRef)), 1e-4));
        let shade = smoothstep(u.uLookEdge.x, u.uLookEdge.y, k).oneMinus().mul(u.uLookMix);
        if (m.isMeshStandardMaterial) shade = shade.mul(metalness.oneMinus());
        const flat = albedo.mul(u.uLookShadow);
        if (ownShade(m)) return mix(lit, flat, shade).add(emissive);
        const formed = clamp(lit.mul(u.uLookTint), flat.mul(u.uLookForm.y), flat.mul(u.uLookForm.z));
        return mix(lit, mix(flat, formed, u.uLookForm.x), shade).add(emissive);
      },
      () => (ownShade(m) ? 'house:look:flat' : 'house:look'),
    );
    if (fog) onFog(m, (fogColor) => mix(fogColor, houseSky(u, viewRay()), u.uLookFogMix), 'house:fog');
    surfaceTerms(m, { bounce: !ownShade(m) });
    patched.add(m);
    Object.defineProperty(m.userData, 'house', { value: uniforms, enumerable: false, configurable: true });
    return true;
  };

  const nodeOf = (m) => {
    if (!m || m.isNodeMaterial || !LIT(m)) return m;
    if (!twins.has(m)) twins.set(m, asNode(m));
    return twins.get(m);
  };

  return createHouseBase({
    look,
    uniforms,
    patched,
    patch,
    adoptMaterial: nodeOf,
    makeMaterial: ({ sheen = null, standard = physical && !sheen ? true : null, ...opts } = {}) =>
      standard ? finished(opts, standard) : sheen ? sheened(opts, sheen) : new MeshLambertNodeMaterial(opts),
    onGround: (map) => {
      grounded = map;
    },
  });
}

export function houseOn(opts) {
  return houseOnWith(createHouse, opts);
}
