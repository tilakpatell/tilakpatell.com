// puffs.js on the node renderer: Bruno Simon's crowns of cards, their
// cut-out turned by the wind and their two tones, as node hooks
// (./hookNodes.js). Shared geometry and pool logic live in ./puffsCore.js
// (free of GLSL).

import * as THREE from 'three';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { Discard, If, attribute, cos, dot, length, mat2, mix, modelWorldMatrix, normalWorldGeometry, normalize, select, sin, smoothstep, texture as tslTexture, uniform, uv, vec4 } from 'three/tsl';
import { spherifyNormals } from './foliageNodes';
import { instanceMatrixOf, onColor } from './hookNodes';
import { blob, buildCrownGeometry, buildPuffForGeometry, createPuffsBase, sharedPuffMaps } from './puffsCore';

export { blob };
export const puffGeometry = (opts) => buildCrownGeometry(spherifyNormals, opts);

function puffHooks(m, u, { trunk = false, wind = null } = {}) {
  const tag = `puff${trunk ? ':trunk' : ''}${wind ? '' : ':still'}`;
  onColor(
    m,
    (d, builder) => {
      const flag = trunk ? attribute('puffTrunk', 'float').toVarying('vPuffTrunk') : null;
      const im = instanceMatrixOf(builder);
      const at = modelWorldMatrix.mul(im ? im.mul(vec4(0, 0, 0, 1)) : vec4(0, 0, 0, 1)).xz.toVarying('vPuffXz');
      let puv = uv();
      if (wind) {
        const a = length(wind.windOffset(at)).mul(2.2);
        const q = puv.sub(0.5);
        puv = mat2(cos(a), sin(a).negate(), sin(a), cos(a)).mul(q).add(0.5);
      }
      const cut = u.uPuffBlob.sample(puv).r.sub(0.3);
      const thin = cut.lessThan(0.1);
      If(flag ? thin.and(flag.lessThan(0.5)) : thin, () => {
        Discard();
      });
      const tone = mix(u.uPuffA, u.uPuffB, smoothstep(0, 1, dot(normalize(normalWorldGeometry), normalize(u.uPuffSun))));
      return d.rgb.mul(flag ? select(flag.greaterThan(0.5), u.uPuffBark, tone) : tone);
    },
    tag,
    { ...u, ...(wind?.uniforms ?? {}) },
  );
  return m;
}

const DEPS = {
  spherifyNormals,
  makeCrownMaterial({ texture, white, species, wind, sun }) {
    const uniforms = {
      uPuffBlob: tslTexture(texture),
      uPuffA: uniform(new THREE.Color(species.a)),
      uPuffB: uniform(new THREE.Color(species.b)),
      uPuffSun: uniform(new THREE.Vector3(...sun).normalize()),
    };
    const material = puffHooks(new MeshLambertNodeMaterial({ color: 0xffffff, map: white, side: THREE.DoubleSide }), uniforms, { wind });
    return { material, uniforms };
  },
  makeTrunkMaterial: (bark) => new MeshLambertNodeMaterial({ color: bark }),
};

export const createPuffs = (opts) => createPuffsBase(DEPS, opts);

export function puffFor(tones, { radius, height, trunk = 0, wind = null, sun = [0.4, 1, 0.3], bark = [0.16, 0.11, 0.07], seed = 1, house = null } = {}) {
  const geometry = buildPuffForGeometry(spherifyNormals, { radius, height, trunk, seed });
  const { blob: cut, white } = sharedPuffMaps();
  const uniforms = {
    uPuffBlob: tslTexture(cut),
    uPuffA: uniform(new THREE.Color().fromArray(tones[0])),
    uPuffB: uniform(new THREE.Color().fromArray(tones[1])),
    uPuffSun: uniform(new THREE.Vector3(...sun).normalize()),
    uPuffBark: uniform(new THREE.Color().fromArray(bark)),
  };
  const opts = { color: 0xffffff, map: white, side: THREE.DoubleSide };
  const material = house ? house.material(opts) : new MeshLambertNodeMaterial(opts);
  material.name = 'puff';
  puffHooks(material, uniforms, { trunk: true, wind });
  return { geometry, material };
}
