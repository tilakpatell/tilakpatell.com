// A picture of your lead as they stand at a home station’s screen, for the
// page they go into (lib/homeLanded.js, HomeLanded.jsx): the scene drawn
// once more, into a small target of the same kind the map draws into (the
// post chain’s, so no material is made again for it), with everything but
// them hidden and nothing behind them, from in front and a little to one
// side; read back without waiting on the frame (readRenderTargetPixelsAsync)
// and made a WebP. Null where it can’t be had (no post chain, a renderer
// that can’t read back, a failure): the page names the crew instead.
//
//   shootLead({ renderer, scene, who, like, w?, h? }) → Promise<string | null>  a data URL
//     who: the figure’s group (dockScene.js’s holder, in metres); like: the target the map draws into

import * as THREE from 'three';

const W = 256; // (four bytes a pixel, a row a multiple of 256 bytes: no row padding to undo, on either backend)
const H = 320;

// linear light to the screen’s, a channel 0 … 1
const encode = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export async function shootLead({ renderer, scene, who, like, w = W, h = H }) {
  if (!renderer?.readRenderTargetPixelsAsync || !like || !who || typeof document === 'undefined') return null;
  const rt = new THREE.RenderTarget(w, h, { type: like.texture?.type ?? THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, samples: like.samples ?? 0 });
  const cam = new THREE.PerspectiveCamera(30, w / h, 0.05, 50);
  const hidden = [];
  const bg = scene.background;
  const env = scene.backgroundNode;
  const clear = renderer.getClearColor(new THREE.Color());
  const alpha = renderer.getClearAlpha();
  const was = renderer.getRenderTarget();
  try {
    // (who alone: every other branch from their own up to the scene hidden for the one draw)
    for (let o = who; o && o.parent; o = o.parent) for (const sib of o.parent.children) if (sib !== o && sib.visible && !sib.isLight) (sib.visible = false), hidden.push(sib);
    who.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(who);
    if (box.isEmpty()) return null;
    const mid = box.getCenter(new THREE.Vector3());
    const tall = box.max.y - box.min.y;
    // (in front of them, a little to their right and above their middle: a figure’s face is +z, turned with them)
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(who.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    const side = new THREE.Vector3(front.z, 0, -front.x);
    const dist = (tall * 0.62) / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    cam.position.copy(mid).addScaledVector(front, dist).addScaledVector(side, dist * 0.32).add(new THREE.Vector3(0, tall * 0.06, 0));
    cam.lookAt(mid);
    cam.updateMatrixWorld();
    scene.background = null;
    if (env !== undefined) scene.backgroundNode = null;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, cam);
  } catch {
    return null;
  } finally {
    renderer.setRenderTarget(was);
    renderer.setClearColor(clear, alpha);
    scene.background = bg;
    if (env !== undefined) scene.backgroundNode = env;
    for (const o of hidden) o.visible = true;
  }
  try {
    const raw = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h);
    const half = raw instanceof Uint16Array;
    const read = half ? (i) => THREE.DataUtils.fromHalfFloat(raw[i]) : (i) => raw[i] / 255;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    // (the WebGL backend reads from the bottom row up, WebGPU’s from the top)
    const flip = !renderer.backend?.isWebGPUBackend;
    for (let y = 0; y < h; y++) {
      const from = (flip ? h - 1 - y : y) * w * 4;
      const to = y * w * 4;
      for (let x = 0; x < w * 4; x += 4) {
        const a = Math.min(1, Math.max(0, read(from + x + 3)));
        for (let k = 0; k < 3; k++) {
          // (drawn linear and unmapped, as the post chain’s target is: a soft shoulder, then the screen’s curve)
          const v = read(from + x + k) / (a || 1);
          img.data[to + x + k] = Math.round(255 * encode(Math.min(1, v / (1 + v * 0.18))));
        }
        img.data[to + x + 3] = Math.round(255 * a);
      }
    }
    ctx.putImageData(img, 0, 0);
    const url = c.toDataURL('image/webp', 0.86);
    return url.startsWith('data:image/webp') ? url : c.toDataURL('image/png');
  } catch {
    return null;
  } finally {
    rt.dispose();
  }
}
