// What a part of Cybertron's scene holds on the graphics chip, and giving
// it back. A model is parsed once and kept for the page's life
// (lib/three/gltf's cache), so its pictures and its meshes' buffers stay on
// the chip after the area that showed them is gone, unless they're let go:
// before this, Iacon's 473 MB of pictures were still there in Team Prime's
// base. And every skinned copy has a skeleton of its own, whose bone
// texture nothing else frees: 34 more of them at every bridge crossed.
//
//   heldBy(root, into?) → { pictures, geometries, skeletons }: what's under
//       `root`, read before its own dispose (which may take it apart)
//   letGo(gone, kept) → how many were freed: everything in `gone` that
//       isn't in `kept` (what's still in the scene), off the chip. The
//       pictures and the meshes themselves stay, so the next area that
//       shows them sends them again and downloads nothing. A render
//       target's picture is its buffer's to free, and is left.
//   costOf(renderer, scene, drawn) → the scene's count, for
//       scripts/cybertron-cost.mjs: the frame's calls and triangles, what
//       the chip holds (renderer.info), and every picture on a material in
//       the scene as megabytes on the chip with its mips
//
// Pure but for three's own objects; tested beside.

import { picturesIn, textureBytes } from '../../../lib/three/gpuWork';

const materialsOf = (o) => (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []);

export function heldBy(root, into = { pictures: new Set(), geometries: new Set(), skeletons: new Set() }) {
  root?.traverse?.((o) => {
    if (o.geometry) into.geometries.add(o.geometry);
    if (o.isSkinnedMesh && o.skeleton) into.skeletons.add(o.skeleton);
    for (const m of materialsOf(o)) for (const t of picturesIn(m)) into.pictures.add(t);
  });
  return into;
}

export function letGo(gone, kept) {
  let n = 0;
  for (const k of gone.skeletons) {
    if (kept.skeletons.has(k)) continue;
    k.dispose();
    n++;
  }
  for (const t of gone.pictures) {
    if (kept.pictures.has(t) || t.isRenderTargetTexture) continue;
    t.dispose();
    n++;
  }
  for (const g of gone.geometries) {
    if (kept.geometries.has(g)) continue;
    g.dispose();
    n++;
  }
  return n;
}

export function costOf(renderer, scene, drawn) {
  const materials = new Set();
  const pictures = new Set();
  let meshes = 0;
  let lights = 0;
  scene.traverse((o) => {
    if (o.isLight) lights++;
    if (!o.isMesh && !o.isPoints && !o.isLine && !o.isSprite) return;
    meshes++;
    for (const m of materialsOf(o)) {
      materials.add(m);
      for (const t of picturesIn(m)) pictures.add(t);
    }
  });
  let bytes = 0;
  let over = 0; // (pictures past 1024 on a side)
  for (const t of pictures) {
    // (a compressed picture carries its own mips; three makes a third more for the rest)
    bytes += textureBytes(t) * (t.isCompressedTexture || t.generateMipmaps === false ? 1 : 4 / 3);
    const img = Array.isArray(t.image) ? t.image[0] : t.image;
    if (Math.max(img?.width ?? 0, img?.height ?? 0) > 1024) over++;
  }
  return { ...drawn, meshes, materials: materials.size, lights, pictures: pictures.size, over, mb: +(bytes / 1048576).toFixed(1), programs: renderer.info.programs?.length ?? 0, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries };
}
