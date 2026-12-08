// A set of bins' heaps, each drawn once from straight above into one picture
// (an atlas, a tile a bin), so a bin shows its heap as a flat picture of
// itself: sharp at any distance, and one quad to draw instead of its pieces.
// Lit as a cartoon's (the pieces' own toon steps), from behind and above as
// the lamp over the make-line lights them, each piece's own shadow on what's
// under it, and outlined. The atlas is mipmapped, so a far bin is smoothed,
// never stair-stepped.
//
// shootBins(renderer, heaps, { w, d, tile }) → { texture, uvs: [[u0, v0, u1, v1]], dispose() }
//   heaps: [{ group (the heap, its pan's middle at the origin, the pan's
//   floor at y 0), clear (the colour round its pieces: its bed's, or the pan's) }]

import * as THREE from 'three';

const PAD = 8; // pixels round a tile, so a far (mipmapped) tile doesn't take its neighbour's colour
const HIGH = 0.5; // the eye over the pan's floor

export function shootBins(renderer, heaps, { w, d, tile = 384 }) {
  const n = heaps.length;
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const [tw, th] = [tile, Math.round((tile * d) / w)];
  const [cw, ch] = [tw + 2 * PAD, th + 2 * PAD];
  const target = new THREE.WebGLRenderTarget(cols * cw, rows * ch, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  target.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() ?? 1);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8a7a6a, 1.5));
  const sun = new THREE.DirectionalLight(0xfff3e2, 2.2);
  sun.position.set(0.12, 0.5, -0.25); // (from behind, as the lamp: shadows fall toward the cook)
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -w * 0.7, right: w * 0.7, top: w * 0.7, bottom: -w * 0.7, near: 0.05, far: 1.2 });
  Object.assign(sun.shadow, { bias: -0.0004, normalBias: 0.0006, radius: 2 });
  scene.add(sun, sun.target);
  // (the eye takes in the pad round a tile too, so the pad is the heap's own edge)
  const [ew, ed] = [(w / 2) * (cw / tw), (d / 2) * (ch / th)];
  const eye = new THREE.OrthographicCamera(-ew, ew, ed, -ed, 0.01, 1);
  eye.position.set(0, HIGH, 0);
  eye.up.set(0, 0, -1); // (the picture's top is the bin's back)
  eye.lookAt(0, 0, 0);

  const was = { target: renderer.getRenderTarget(), clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.enabled, auto: renderer.shadowMap.autoUpdate };
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = true;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  const uvs = [];
  heaps.forEach(({ group, clear }, i) => {
    const [x, y] = [(i % cols) * cw, (rows - 1 - Math.floor(i / cols)) * ch];
    target.viewport.set(x, y, cw, ch);
    target.scissor.set(x, y, cw, ch);
    target.scissorTest = true;
    renderer.setRenderTarget(target);
    renderer.setClearColor(clear ?? 0xd5d9de, 1);
    renderer.clear();
    group.traverse((o) => {
      if (o.isMesh) o.receiveShadow = true;
    });
    scene.add(group);
    renderer.render(scene, eye);
    scene.remove(group);
    const [W, H] = [target.width, target.height];
    uvs.push([(x + PAD) / W, (y + PAD) / H, (x + PAD + tw) / W, (y + PAD + th) / H]);
  });
  target.scissorTest = false;
  target.viewport.set(0, 0, target.width, target.height);
  renderer.setRenderTarget(was.target);
  renderer.setClearColor(was.clear, was.alpha);
  renderer.shadowMap.enabled = was.shadows;
  renderer.shadowMap.autoUpdate = was.auto;
  sun.shadow.dispose();
  return {
    texture: target.texture,
    uvs,
    dispose() {
      target.dispose();
    },
  };
}
