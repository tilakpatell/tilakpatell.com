// A set of bins' heaps, each drawn once into one picture (an atlas, a tile a
// bin) from where the cook's eye sees it, and laid over its pan's mouth: an
// anamorphic picture, as a pavement artist's, so from the station it looks
// just as the heap in 3D did (what stands over the rim too, the quad reaching
// past the back rim for it), yet it's one quad to draw and as sharp as its
// picture. Lit as a cartoon's (the pieces' own toon steps), from behind and
// above as the lamp over the make-line lights them, each piece's own shadow
// on what's under it, and outlined. Where there's no heap the picture is
// clear, so the pan's own walls show through. The atlas is mipmapped, so a far
// bin is smoothed, never stair-stepped.
//
// shootBins(renderer, heaps, { tile }) → { texture, uvs: [[[u, v] × 4]], dispose() }
//   heaps: [{ group (the heap, in its bin's own frame), corners (the quad's
//   four corners in that frame, a flat quad), dir (from the eye toward the
//   bin, in that frame: unit) }]; uvs: each corner's place in the atlas

import * as THREE from 'three';

const PAD = 8; // pixels round a tile, so a far (mipmapped) tile doesn't take its neighbour's colour
const BACK = 0.6; // how far back along its line of sight the eye is put (an orthographic eye: only its direction matters)
const ASPECT = 0.8; // a tile's height to its width (a bin is seen from its front, a little foreshortened)
const INK = 0x3b1d10; // (the clear colour: what an edge's soft fringe fades to, the outline's)

export function shootBins(renderer, heaps, { tile = 384 } = {}) {
  const n = heaps.length;
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const [tw, th] = [tile, Math.round(tile * ASPECT)];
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
  Object.assign(sun.shadow.camera, { left: -0.12, right: 0.12, top: 0.12, bottom: -0.12, near: 0.05, far: 1.2 });
  Object.assign(sun.shadow, { bias: -0.0004, normalBias: 0.0006, radius: 2 });
  scene.add(sun, sun.target);
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 2 * BACK);
  const mid = new THREE.Vector3();
  const p = new THREE.Vector3();

  const was = { target: renderer.getRenderTarget(), clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.enabled, auto: renderer.shadowMap.autoUpdate };
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = true;
  renderer.setRenderTarget(target);
  renderer.setClearColor(INK, 0);
  renderer.clear();
  const uvs = [];
  heaps.forEach(({ group, corners, dir }, i) => {
    // the eye: back along its line of sight from the quad's middle, upright
    mid.set(0, 0, 0);
    for (const c of corners) mid.add(c);
    mid.divideScalar(corners.length);
    eye.position.copy(mid).addScaledVector(dir, -BACK);
    eye.up.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.999) eye.up.set(0, 0, -1); // (straight down: the bin's back at the top)
    eye.lookAt(mid);
    eye.updateMatrixWorld();
    // its frame: the quad as it's seen, a little room round it, widened to the tile's shape
    let [l, r, b, t] = [Infinity, -Infinity, Infinity, -Infinity];
    const seen = corners.map((c) => p.copy(c).applyMatrix4(eye.matrixWorldInverse).clone());
    for (const s of seen) [l, r, b, t] = [Math.min(l, s.x), Math.max(r, s.x), Math.min(b, s.y), Math.max(t, s.y)];
    const [cx, cy] = [(l + r) / 2, (b + t) / 2];
    let [hw, hh] = [(r - l) / 2, (t - b) / 2];
    if (hw * ASPECT > hh) hh = hw * ASPECT;
    else hw = hh / ASPECT;
    // (the pad is the picture going on past the tile's edge)
    const [pw, ph] = [hw * (cw / tw), hh * (ch / th)];
    Object.assign(eye, { left: cx - pw, right: cx + pw, top: cy + ph, bottom: cy - ph });
    eye.updateProjectionMatrix();

    const [x, y] = [(i % cols) * cw, (rows - 1 - Math.floor(i / cols)) * ch];
    target.viewport.set(x, y, cw, ch);
    target.scissor.set(x, y, cw, ch);
    target.scissorTest = true;
    renderer.setRenderTarget(target);
    renderer.clear();
    group.traverse((o) => {
      if (o.isMesh) o.receiveShadow = true;
    });
    sun.target.position.copy(mid);
    sun.position.copy(mid).add(p.set(0.12, 0.5, -0.25));
    scene.add(group);
    renderer.render(scene, eye);
    scene.remove(group);
    // each corner where it falls in the tile
    const [W, H] = [target.width, target.height];
    uvs.push(seen.map((s) => [(x + PAD + ((s.x - (cx - hw)) / (2 * hw)) * tw) / W, (y + PAD + ((s.y - (cy - hh)) / (2 * hh)) * th) / H]));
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
