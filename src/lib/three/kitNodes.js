// kit.js for a 'nodes' world: the same kit, pools and puffs, its materials
// node materials (MeshLambertNodeMaterial, or houseNodes' when a house is
// given) wearing foliageNodes', recolourNodes' and puffsNodes' hooks.
// Shared loader and pool logic live in ./kitCore.js (free of GLSL).

import * as THREE from 'three';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { diffuseColor, normalGeometry, positionGeometry, positionWorld, sin, smoothstep, vec3 } from 'three/tsl';
import { faceless, spherifyNormals, wind as windOn, wrapLighting } from './foliageNodes';
import { onColor } from './hookNodes';
import { CUT, WEIGHT, createKitLoader, createPool } from './kitCore';
import { puffFor } from './puffsNodes';
import { REF, measureMap, recolour } from './recolourNodes';

export { createPool };

const PUFF_LIFT = 1.5;
function tonesOf(tones, tint) {
  const leaf = Object.entries(tint ?? {}).find(([k, v]) => k.startsWith('Leaves') && v?.recolour != null)?.[1];
  if (!leaf) return tones;
  const c = new THREE.Color(leaf.recolour).multiplyScalar(PUFF_LIFT);
  return [
    [c.r, c.g, c.b],
    [c.r * 1.27, c.g * 1.27, c.b * 1.27],
  ];
}

function crownShade(m, def, { wrap = 0.5, backScatter = 0.65, through = 0.3 } = {}, house = null) {
  if (def.leaf) {
    wrapLighting(m, { wrap, backScatter });
    onColor(
      m,
      (d) => {
        const up = normalGeometry.y.mul(0.5).add(0.5);
        const lift = smoothstep(0.35, 1, up);
        const under = smoothstep(0.6, 0, up);
        const shade = vec3(1, 1, 1).add(vec3(0.22, 0.2, 0.1).mul(lift)).add(vec3(0.2, 0.24, 0.06).mul(under));
        const p = positionWorld;
        const drift = sin(p.x.mul(0.061).add(sin(p.z.mul(0.047)).mul(2.1))).mul(sin(p.z.mul(0.053).add(p.x.mul(0.019))));
        const stand = vec3(1, 1, 1).add(vec3(0.07, 0.05, -0.03).mul(drift));
        return d.rgb.mul(shade).mul(stand);
      },
      'kit:crown',
    );
    if (house?.uniforms?.uLookRef) m.emissiveNode = diffuseColor.rgb.mul(house.uniforms.uLookRef).mul(smoothstep(0.6, 0, normalGeometry.y.mul(0.5).add(0.5))).mul(through);
  } else if (def.wind === 'tree') {
    onColor(m, (d) => d.rgb.mul(smoothstep(0, 1.2, positionGeometry.y).mul(0.18).add(0.82)), 'kit:bark-foot');
  }
}

export function kitMaterial(def = {}, { house = null, wind = null, tint = null, crowns = null } = {}) {
  const opts = def.leaf ? { alphaTest: CUT, side: THREE.DoubleSide } : {};
  const m = house ? house.material(opts) : new MeshLambertNodeMaterial(opts);
  if (tint?.recolour != null) recolour(m, tint.recolour);
  else if (tint != null) m.color.set(tint);
  if (def.leaf) faceless(m);
  if (def.wind) windOn(m, { kind: def.wind, weight: WEIGHT, time: wind?.time, ...(wind?.dir ? { dir: wind.dir } : {}) });
  if (crowns && def.wind) crownShade(m, def, crowns, house);
  return m;
}

const DEPS = {
  kitMaterial,
  puffFor,
  REF,
  measureMap,
  floatWeight: true,
  onBendGeometry: (g, def, crowns) => {
    if (!crowns || !def.leaf) return false;
    spherifyNormals(g, { keep: crowns.keep ?? 0.35 });
    return true;
  },
  puffTones: (tones, tint, crowns) => (crowns ? tonesOf(tones, tint) : tones),
};

export function loadKit(pack, opts = {}) {
  return createKitLoader(DEPS, pack, opts);
}
