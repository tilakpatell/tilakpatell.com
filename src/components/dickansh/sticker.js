// His face as a sticker, stuck where stickers go: on the front of the net
// centre's computer, the one a visitor uses (./cafe.js). It's the cut-out
// face the owner seals with `use: ['sticker']` (../../scripts/dickansh-seal.mjs),
// drawn as a die-cut sticker: round, a white border, a little shine, cropped
// round the photo's focus. Nothing stands in for it: until a sticker photo
// has opened, and where none is sealed, there's no sticker and no draw.
//
// stickOn(parent, { at, size, ry }) → { dispose } — at: [x, y, z] in the
//   parent's space, on a face looking down +z (turned by ry)

import * as THREE from 'three';
import { assign, coverCrop } from './photofit';
import { onPhotos, worldPhotos } from './photostore';

const PX = 256;

function draw(g, img, p) {
  g.clearRect(0, 0, PX, PX);
  const r = PX / 2;
  g.fillStyle = '#fbfbf6';
  g.beginPath();
  g.arc(r, r, r - 2, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.beginPath();
  g.arc(r, r, r - 14, 0, Math.PI * 2);
  g.clip();
  const c = coverCrop({ w: img.naturalWidth || p.w, h: img.naturalHeight || p.h, focus: p.focus }, 1);
  g.drawImage(img, c.sx, c.sy, c.sw, c.sh, 14, 14, PX - 28, PX - 28);
  // (the vinyl's shine, across the top)
  const shine = g.createLinearGradient(0, 0, PX, PX);
  shine.addColorStop(0, 'rgba(255,255,255,0.28)');
  shine.addColorStop(0.35, 'rgba(255,255,255,0)');
  g.fillStyle = shine;
  g.fillRect(0, 0, PX, PX);
  g.restore();
}

export function stickOn(parent, { at, size = 0.14, ry = 0 }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PX;
  const g = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(size, size);
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.5, roughness: 0.35 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...at);
  mesh.rotation.y = ry;
  mesh.rotation.z = -0.12; // (stuck on by hand, not quite straight)
  mesh.visible = false;
  parent.add(mesh);
  let gen = 0;
  const show = (list) => {
    const k = assign([{ w: 1, h: 1 }], list, ['sticker'])[0];
    const mine = ++gen;
    if (k < 0) {
      mesh.visible = false;
      return;
    }
    const p = list[k];
    const img = new Image();
    img.onload = () => {
      if (mine !== gen) return;
      draw(g, img, p);
      tex.needsUpdate = true;
      mesh.visible = true;
    };
    img.src = p.url;
  };
  const stop = onPhotos(show);
  show(worldPhotos());
  return {
    dispose() {
      gen += 1;
      stop();
      parent.remove(mesh);
      geo.dispose();
      mat.dispose();
      tex.dispose();
      canvas.width = canvas.height = 0;
    },
  };
}
