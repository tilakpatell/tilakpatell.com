// The real-world parts a cockpit is fitted with in place of hand-built ones (scripts/cockpit-parts.mjs fetched them:
// public/models/cockpit/parts/, credited as cockpit/<name>): a real aircraft's or spacecraft's, never any film's, so
// the cockpits stay the site's own design.
//
//   partUrl(name, level) → the cut for a quality level: `hq` at high and ultra, the full file at mid, `lo` at low
//   loadPart(name, level) → Promise<Object3D>: a copy of the part, its meshes casting and taking shadows
//   scanUrls(name, level, root) → { color, normal, arm }: a scanned set's maps under public/<root>/<name>/ (root
//     `hq/tex`, the site's legacy sets with `.jpg` data maps, unless said; WebP everywhere else), the 512 px cut at mid and low   (pure)
//   scanned(material, name, { level, repeat, root }) → Promise<material>: the set's maps put on a built material as they
//     load (colour over its own as a tint, the normal, and the ARM map as occlusion, roughness and metalness), each
//     repeated `repeat` times over the material's UVs
import * as THREE from 'three';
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

const FULL = { ultra: true, high: true };
export const scanUrls = (name, level = 'high', root = 'hq/tex') => {
  const base = `${import.meta.env?.BASE_URL ?? '/'}${root}/${name}/`.replace(/\/\/+/g, '/');
  const cut = FULL[level] ? '' : '-512';
  const data = root === 'hq/tex' ? 'jpg' : 'webp';
  return { color: `${base}color${cut}.webp`, normal: `${base}normal${cut}.${data}`, arm: `${base}arm${cut}.${data}` };
};

export async function scanned(material, name, { level = 'high', repeat = 1, root } = {}) {
  const urls = scanUrls(name, level, root);
  const loader = new THREE.TextureLoader();
  const [color, normal, arm] = await Promise.all([urls.color, urls.normal, urls.arm].map((u) => loader.loadAsync(u)));
  for (const t of [color, normal, arm]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = 8;
  }
  color.colorSpace = THREE.SRGBColorSpace;
  Object.assign(material, { map: color, normalMap: normal, aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 1 });
  material.needsUpdate = true;
  return material;
}
