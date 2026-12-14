// The skin of a batch of figures on the node renderer (lane FL6): skin.js's
// TSL twin. The same palette (./palette.js: a row a figure, three texels a
// bone, ./pose.js's rows), read by instanceIndex and bone; positions,
// normals and, where the geometry has them, tangents turned, as three's own
// skinning (nodes/accessors/Skinning.js) turns them, and then three's
// instancing places the copy. A node material's positionNode comes after
// the instancing, so the skin goes where three's own does: in the
// material's setupPosition, before it.
//
// toNodeMaterial(material) → a node material of the same kind with its
//   values (as the node renderer makes one from a classic material), or the
//   material itself if it is one already
// withSkinNodes(material, palette) → a node material skinned from the
//   palette (a new one, made from the classic material given): pass it as
//   createFigureBatch's `skin` on the node renderer

import { MeshBasicNodeMaterial, MeshLambertNodeMaterial, MeshMatcapNodeMaterial, MeshPhongNodeMaterial, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, MeshToonNodeMaterial } from 'three/webgpu';
import { Fn, attribute, instanceIndex, int, ivec2, mat4, normalLocal, positionLocal, tangentLocal, textureLoad, vec4 } from 'three/tsl';

const KINDS = {
  MeshBasicMaterial: MeshBasicNodeMaterial,
  MeshLambertMaterial: MeshLambertNodeMaterial,
  MeshMatcapMaterial: MeshMatcapNodeMaterial,
  MeshPhongMaterial: MeshPhongNodeMaterial,
  MeshPhysicalMaterial: MeshPhysicalNodeMaterial,
  MeshStandardMaterial: MeshStandardNodeMaterial,
  MeshToonMaterial: MeshToonNodeMaterial,
};

export function toNodeMaterial(material) {
  if (material.isNodeMaterial) return material;
  const Kind = KINDS[material.type];
  if (!Kind) throw new Error(`gpuFigures skinNodes: no node material for ${material.type}`);
  const made = new Kind();
  // (as three's NodeLibrary.fromMaterial makes one: every value it has; its own type kept)
  const type = made.type;
  for (const key in material) made[key] = material[key];
  made.type = type;
  return made;
}

// a bone's row, as a matrix (its top three rows; the fourth 0, 0, 0, 1)
const boneAt = (bones, bone) => {
  const x = int(bone).mul(3);
  const y = int(instanceIndex);
  const a = textureLoad(bones, ivec2(x, y));
  const b = textureLoad(bones, ivec2(x.add(1), y));
  const c = textureLoad(bones, ivec2(x.add(2), y));
  return mat4(vec4(a.x, b.x, c.x, 0), vec4(a.y, b.y, c.y, 0), vec4(a.z, b.z, c.z, 0), vec4(a.w, b.w, c.w, 1));
};

export const skinOf = (texture) =>
  Fn((builder) => {
    const index = attribute('skinIndex', 'uvec4');
    const weight = attribute('skinWeight', 'vec4');
    const m = boneAt(texture, index.x)
      .mul(weight.x)
      .add(boneAt(texture, index.y).mul(weight.y))
      .add(boneAt(texture, index.z).mul(weight.z))
      .add(boneAt(texture, index.w).mul(weight.w))
      .toVar('figSkin');
    positionLocal.assign(m.mul(vec4(positionLocal, 1)).xyz);
    if (builder.hasGeometryAttribute('normal')) {
      normalLocal.assign(m.mul(vec4(normalLocal, 0)).xyz);
      if (builder.hasGeometryAttribute('tangent')) tangentLocal.assign(m.mul(vec4(tangentLocal, 0)).xyz);
    }
  }, 'void');

export function withSkinNodes(material, palette) {
  const made = toNodeMaterial(material);
  const skin = skinOf(palette.texture);
  const own = Object.getPrototypeOf(made).setupPosition;
  made.setupPosition = function (builder) {
    skin();
    return own.call(this, builder);
  };
  made.needsUpdate = true;
  return made;
}
