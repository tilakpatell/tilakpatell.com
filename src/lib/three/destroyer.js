// The close Imperial II, in its own metre frame. The fleet’s distant
// silhouette stays available when a textured cut fails to decode.
import { InstancedBufferAttribute, PointLight } from 'three';
import { detailLevel } from '../detail';
import { applyDestroyerAO } from './destroyerAO';
import { applyHullLight } from './hullLightLoad';
import { loadGLTF, cloneScene } from './gltfCache';
import { imperialHull } from './imperial';
import { lighterUrl } from './lighter';
import { loadTurrets } from './destroyerTurrets';
import { mountDestroyerFixtures } from './destroyerFixtures';
import { paintGain } from './hullLevel';
import { dressShip } from './shipLook';


const KEY = 2.35; // (the map's key in the home system: components/universe/lighting.js's KEY, which lib may not import)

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

// The ports and the bridge's windows are lit rooms seen through glass. The
// file gives them 2.5, set in the viewer's studio: thirteen times the paint
// beside them at its brightest under the map's key (albedo · key / π = 0.19),
// so 7,808 of them speckled a sunlit hull white. A lit room is far dimmer
// than paint in hard sun, and far brighter than the same paint in shade. Here
// a port gives `share` of what a plate square to the key gives: the sun loses
// it on the lit side, and it reads against the shade, where the hull is a
// twentieth of that or less.
//   portGlow(key, gain = 1) → the emissive strength for that key light (`gain`: the paint's level beside it,
//     ./hullLevel.js's paintGain, so a port stays half of the plate it sits in when the hull is brightened)
//   dimPorts(root, key = KEY, gain = 1) → root, its 'Warm lights' and 'Cool lights' at portGlow(key, gain)
// the least of destroyerAO.bin's open sky a material takes (light/finish.js's uSlAoFloor; none: all of it)
export const AO_FLOOR = Object.freeze({ 'Service galleries': 0.28, 'Drive casings': 0.38 });
export const PORT = Object.freeze({ share: 0.72, albedo: 0.26, names: /^(Warm|Cool) lights$/ });
export const portGlow = (key = KEY, gain = 1) => (PORT.share * PORT.albedo * Math.max(1, gain) * Math.max(0, key)) / Math.PI;
export function dimPorts(root, key = KEY, gain = 1) {
  const glow = portGlow(key, gain);
  root?.traverse?.((o) => {
    for (const m of o.isMesh ? [].concat(o.material) : []) if (PORT.names.test(m.name ?? '') && m.emissive) m.emissiveIntensity = glow;
  });
  return root;
}

export async function loadDestroyer(file = imperialHull('destroyer').url, { plate: teach = null, turrets = false, white = null } = {}) {
  const model = await loadGLTF(file === far ? small : file) ?? await loadGLTF(far);
  if (!model) return null;
  const hull = dressShip(cloneScene(model), { authoredLights: true });
  // (`white`: what a white face reads in the scene that will draw it; the ports keep their share of the plate)
  dimPorts(hull, KEY, paintGain(white));
  // (the paint read at the ship's size, ./hullSurface.js's plateHull: handed in by a scene on the classic renderer.
  // It is GLSL, and this file is reached by node scenes too, which may reach none: runtime/shading.test.js)
  teach?.(hull);
  // (a gun house on each of his eight turret drums, an addition a scene asks for: ./destroyerTurrets.js)
  if (turrets) await loadTurrets(hull);
  await applyDestroyerAO(hull);
  // (the light baked on the plating's second UVs, where the bake is published and fits this model: ./hullLightLoad.js)
  await applyHullLight(hull);
  // (lit primary/secondary ventral hangar bays and twin tractor-beam emitter eyes, seated in the hull's metre frame)
  mountDestroyerFixtures(hull);
  if (file === far) trimGalleries(hull, 4);
  else if (detailLevel() === 'mid') trimGalleries(hull, 2);
  hull.userData.destroyer = true;
  // (destroyerAO.bin's contact shade held off the flush greeble boxes, which it turned charcoal, and only its very
  // deepest on the plating, so the trenches keep their depth: AO_FLOOR)
  hull.traverse((o) => {
    for (const m of o.isMesh ? [].concat(o.material) : []) if (AO_FLOOR[m?.name]) m.userData.aoFloor = AO_FLOOR[m.name];
  });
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
  lamp('Ventral bay', 0xf0f6ff, 17500, 225, 0, -68, -112);
  lamp('Port watch', 0xceeaff, 215, 46, -386, -9, 268);
  lamp('Starboard watch', 0xffd9a1, 215, 46, 386, -9, 272);
}
