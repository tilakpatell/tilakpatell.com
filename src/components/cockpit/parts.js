// The real-world parts a cockpit is fitted with in place of hand-built ones (scripts/cockpit-parts.mjs fetched them:
// public/models/cockpit/parts/, credited as cockpit/<name>): a real aircraft's or spacecraft's, never any film's, so
// the cockpits stay the site's own design.
//
//   partUrl(name, level) → the cut for a quality level: `hq` at high and ultra, the full file at mid, `lo` at low
//   loadPart(name, level) → Promise<Object3D>: a copy of the part, its meshes casting and taking shadows
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';

const CUT = { ultra: 'hq', high: 'hq', mid: '', low: 'lo' };
export const partUrl = (name, level = 'high') => `${import.meta.env?.BASE_URL ?? '/'}models/cockpit/parts/${name}${CUT[level] ?? ''}.glb`.replace(/\/\/+/g, '/');

export async function loadPart(name, level) {
  const gltf = await loadGLTF(partUrl(name, level));
  if (!gltf) throw new Error(`cockpit part ${name} did not load`);
  const root = cloneScene(gltf);
  root.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return root;
}
