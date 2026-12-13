// A far tree as two crossed cards wearing a picture of the real one: the
// kit model (its LOD1's parts, bark and leaves with their own maps) drawn
// once from the front and once from the side into a small picture, unlit
// and still, and that picture on two upright cards crossed at the trunk.
// Four triangles a tree where the kit's far stand-in, its puff, is about 170
// made in code, and nothing at its edge moves, so a tree line 150 m off in
// the haze neither looks made of blobs nor crawls (the puff's cut-out turns
// with the wind by design). The scene lights the cards: their normals lean
// out from the crown's middle, so the moon rounds the crown as it would.
//
// The picture is drawn the first time the cards are (in their own
// onBeforeRender, as three's Reflector draws its own, into a buffer of its
// own size, which lib/three/frameGuard.js leaves alone), so no renderer is
// asked for up front.
//
// cardFrame(box) → { x0, x1, y0, y1, z0, z1, cx, cz } (pure: a model's
//   bounds, as the two views frame them)
// cardGeometry(frame) → BufferGeometry: the two cards, the front on the
//   picture's left half, the side on its right (pure)
// treeCards(parts, count, { size }) → { mesh: InstancedMesh, dispose() }

import * as THREE from 'three';

export function cardFrame(box) {
  const { min, max } = box;
  return { x0: min.x, x1: max.x, y0: Math.max(0, min.y), y1: max.y, z0: min.z, z1: max.z, cx: (min.x + max.x) / 2, cz: (min.z + max.z) / 2 };
}

export function cardGeometry(f) {
  const mid = f.y0 + (f.y1 - f.y0) * 0.6; // (where the crown's middle is, about)
  // the front card in the plane z = cz, left to right along +x; the side card in x = cx, left to right along −z (as the side view sees it)
  const corners = [
    [f.x0, f.y0, f.cz, 0, 0],
    [f.x1, f.y0, f.cz, 0.5, 0],
    [f.x1, f.y1, f.cz, 0.5, 1],
    [f.x0, f.y1, f.cz, 0, 1],
    [f.cx, f.y0, f.z1, 0.5, 0],
    [f.cx, f.y0, f.z0, 1, 0],
    [f.cx, f.y1, f.z0, 1, 1],
    [f.cx, f.y1, f.z1, 0.5, 1],
  ];
  const position = [];
  const normal = [];
  const uv = [];
  const n = new THREE.Vector3();
  for (const [x, y, z, u, v] of corners) {
    position.push(x, y, z);
    uv.push(u, v);
    n.set(x - f.cx, (y - mid) * 0.6 + (f.y1 - f.y0) * 0.25, z - f.cz).normalize();
    normal.push(n.x, n.y, n.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  g.computeBoundingSphere();
  return g;
}

export function treeCards(parts, count, { size = 256 } = {}) {
  // the model as it stands, each part in its own place, unlit (its maps as they are, the leaves cut out)
  const model = new THREE.Scene();
  const flats = [];
  const box = new THREE.Box3();
  const bound = new THREE.Box3();
  for (const { geometry, material, local } of parts) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    box.union(bound.copy(geometry.boundingBox).applyMatrix4(local));
    const flat = new THREE.MeshBasicMaterial({ map: material.map ?? null, color: material.color ?? 0xffffff, alphaTest: material.alphaTest || (material.transparent ? 0.5 : 0), side: THREE.DoubleSide });
    flats.push(flat);
    const mesh = new THREE.Mesh(geometry, flat);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(local);
    model.add(mesh);
  }
  const frame = cardFrame(box);
  const target = new THREE.WebGLRenderTarget(size * 2, size, { depthBuffer: true });
  target.texture.generateMipmaps = true;
  target.texture.minFilter = THREE.LinearMipmapLinearFilter;
  target.texture.anisotropy = 4;
  const material = new THREE.MeshLambertMaterial({ map: target.texture, alphaTest: 0.4, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(cardGeometry(frame), material, count);
  mesh.name = 'tree cards';

  const clear = new THREE.Color();
  let drawn = false;
  mesh.onBeforeRender = (renderer) => {
    if (drawn) return;
    drawn = true;
    const was = { target: renderer.getRenderTarget(), xr: renderer.xr.enabled, shadows: renderer.shadowMap.autoUpdate, alpha: renderer.getClearAlpha(), autoClear: renderer.autoClear };
    renderer.getClearColor(clear);
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    const { x0, x1, y0, y1, z0, z1, cx, cz } = frame;
    const reach = Math.max(x1 - x0, z1 - z0) * 2 + 10;
    // the front (looking along −z) into the left half, the side (looking along −x) into the right
    const front = new THREE.OrthographicCamera(x0 - cx, x1 - cx, y1, y0, 0.1, reach);
    front.position.set(cx, 0, z1 + 5);
    front.lookAt(cx, 0, cz - 1e3);
    const side = new THREE.OrthographicCamera(cz - z1, cz - z0, y1, y0, 0.1, reach); // (its right is −z)
    side.position.set(x1 + 5, 0, cz);
    side.lookAt(cx - 1e3, 0, cz);
    for (const [camera, left] of [[front, 0], [side, size]]) {
      camera.updateMatrixWorld();
      target.viewport.set(left, 0, size, size);
      target.scissor.set(left, 0, size, size);
      target.scissorTest = true;
      renderer.setRenderTarget(target);
      renderer.render(model, camera);
    }
    target.scissorTest = false;
    target.viewport.set(0, 0, size * 2, size);
    renderer.setClearColor(clear, was.alpha);
    renderer.autoClear = was.autoClear;
    renderer.xr.enabled = was.xr;
    renderer.shadowMap.autoUpdate = was.shadows;
    renderer.setRenderTarget(was.target);
  };

  return {
    mesh,
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      target.dispose();
      for (const m of flats) m.dispose();
      mesh.dispose();
    },
  };
}
