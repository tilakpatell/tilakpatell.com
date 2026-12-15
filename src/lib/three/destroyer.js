// The close Imperial II, in its own metre frame. The fleet’s distant
// silhouette stays available when a textured cut fails to decode.
import { InstancedBufferAttribute, PointLight } from 'three';
import { detailLevel } from '../detail';
import { applyDestroyerAO } from './destroyerAO';
import { loadGLTF, cloneScene } from './gltfCache';
import { imperialHull } from './imperial';
import { lighterUrl } from './lighter';
import { dressShip } from './shipLook';

const master = imperialHull('destroyer', 'near', 'ultra').url;
const far = imperialHull('destroyer', 'far').url;
const small = lighterUrl(master, 512);

export const isDestroyer = file => file === master || file === far || file === small;

// Retain every port and every hull triangle. Thin the repeated machinery
// across the full length of the trenches. The same instance indices must
// address transforms, tints and baked occlusion, even on a cached clone.
function trimGalleries(root, stride) {
  const sample = (attribute, count) => {
    const { array, itemSize, normalized } = attribute;
    const kept = new InstancedBufferAttribute(new array.constructor(count * itemSize), itemSize, normalized);
    for (let i = 0; i < count; i++) kept.copyAt(i, attribute, i * stride);
    return kept;
  };
  root.traverse(mesh => {
    if (!mesh.isInstancedMesh || mesh.material.name !== 'Service galleries') return;
    const count = Math.ceil(mesh.count / stride);
    mesh.instanceMatrix = sample(mesh.instanceMatrix, count);
    if (mesh.instanceColor) mesh.instanceColor = sample(mesh.instanceColor, count);
    const ao = mesh.geometry.attributes._ao;
    if (ao) {
      // Geometry is shared with every formation. This copy owns its small
      // base shape and the shorter instance attribute, never the textures.
      mesh.geometry = mesh.geometry.clone();
      mesh.geometry.userData = { ...mesh.geometry.userData, shared: false };
      mesh.geometry.setAttribute('_ao', sample(ao, count));
    }
    mesh.count = count;
  });
}

export async function loadDestroyer(file = imperialHull('destroyer').url) {
  const model = await loadGLTF(file === far ? small : file) ?? await loadGLTF(far);
  if (!model) return null;
  const hull = dressShip(cloneScene(model), { authoredLights: true });
  await applyDestroyerAO(hull);
  if (file === far) trimGalleries(hull, 4);
  else if (detailLevel() === 'mid') trimGalleries(hull, 2);
  hull.userData.destroyer = true;
  const plate = hull.getObjectByName('Hull');
  if (plate) plate.material.userData.destroyer = true;
  return hull;
}

// PointLight positions inherit the parent's transform. Their reach and
// candela do not. Fit them once when the copy takes its flight scale.
// The ports are measured on Amber_ports and Blue_ports. The ventral
// aperture extends from z −200 to −25, with its lip around y −60.
export function lightDestroyer(root, metre = 1) {
  if (!root.userData.destroyer || root.getObjectByName('Ventral bay')) return;
  const lamp = (name, colour, candela, reach, x, y, z) => {
    const light = new PointLight(colour, candela * metre * metre, reach * metre);
    light.name = name;
    light.position.set(x, y, z);
    root.add(light);
  };
  lamp('Ventral bay', 0xc4e4ff, 10500, 184, 0, -72, -117);
  lamp('Port watch', 0xceeaff, 215, 46, -386, -9, 268);
  lamp('Starboard watch', 0xffd9a1, 215, 46, 386, -9, 272);
}
