// Walt and Jesse's RV, from the driver's seat: the 1986 Fleetwood Bounder of
// Breaking Bad, a Class A motorhome. This is rv.js on the node renderer: the
// same exports, build and frame via ./rvCore.js, supplying node materials,
// node shaders (./rvNodesLand.js), node space (../spaceNodes.js), node kit
// (../kitNodes.js), node wardrobe (wearNodes.js) and instanced sprites for
// the distant town lights.

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import { attribute, mix, texture, uniform, uv, vec3, vec4 } from 'three/tsl';
import { dress } from '../../rickmorty/wardrobe/wearNodes';
import { asNode } from '../../../lib/three/hookNodes';
import { glowTexture } from '../kitCore';
import { glassMat, glowSprite } from '../kitNodes';
import { sky as starField } from '../spaceNodes';
import { GROUND_TILE } from './rvNodesKit';
import { hazy, landMaterial, skyMaterial } from './rvNodesLand';
import { buildRv, prefetchRv } from './rvCore';

function groundMacro(macro) {
  return (c, m) => {
    if (!m.map) return null;
    // (vMapUv: the map’s own, its scroll in it; the scales as the GLSL wrote them, to five places)
    const vMapUv = uniform(m.map.matrix).mul(vec3(uv(), 1)).xy;
    return vec4(c.rgb.mul(mix(0.74, 1.14, texture(macro, vMapUv.mul(Number((GROUND_TILE / 280).toFixed(5)))).r)).mul(mix(0.9, 1.06, texture(macro, vMapUv.mul(Number((GROUND_TILE / 38).toFixed(5)))).g)), c.a);
  };
}

function makeTown(townPts, townCol, small) {
  const townGeo = new THREE.InstancedBufferGeometry();
  townGeo.setIndex([0, 1, 2, 0, 2, 3]);
  townGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  townGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  townGeo.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(townPts), 3));
  townGeo.setAttribute('color', new THREE.InstancedBufferAttribute(new Float32Array(townCol), 3));
  townGeo.instanceCount = townPts.length / 3;
  // (the node renderer draws a point one pixel wide: each light a sprite of
  // the points’ size, instanced, its place and colour stepped once a light)
  const town = new THREE.Sprite(new PointsNodeMaterial({ map: glowTexture(), size: small ? 5 : 7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  town.material.positionNode = attribute('aAt', 'vec3');
  town.geometry = townGeo;
  town.count = townPts.length / 3;
  return town;
}

const BACKEND = {
  std: (o) => new MeshStandardNodeMaterial(o),
  basic: (o) => new MeshBasicNodeMaterial(o),
  glassMat,
  glowSprite,
  starField,
  dress,
  heroOpts: { material: asNode },
  makeUniform: (v) => uniform(v),
  makeTexUniform: (t) => (t ? texture(t) : { value: null }),
  skyMaterial,
  landMaterial,
  hazy,
  groundMacro,
  makeTown,
  sunColor: 0xffb67a,
};

export function prefetch() {
  return prefetchRv();
}

export async function build(opts) {
  return buildRv(opts, BACKEND);
}
