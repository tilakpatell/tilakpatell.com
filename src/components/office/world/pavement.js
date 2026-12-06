// One lot-sized wear mask holds irregular surface cracks and oil patches. The aggregate scan tiles at its own scale over the mask.
import * as THREE from 'three';
import { rng } from '../../../lib/texture';
import { loadTexture, sharpen } from '../../../lib/three/textures';
import { BAY_WIDTH, LOT } from './layout';

function wearMap() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const random = rng(1725);
  ctx.scale(size / LOT.w, size / LOT.d);
  ctx.translate(-LOT.x, -LOT.z);
  ctx.fillStyle = '#fff';
  ctx.fillRect(LOT.x, LOT.z, LOT.w, LOT.d);
  // Soft engine-oil patches in the parking bays.
  for (const x of [62, 72, 78]) {
    for (let bay = -4; bay <= 4; bay++) {
      ctx.save();
      ctx.translate(x + (random() - 0.5) * 1.4, bay * BAY_WIDTH);
      ctx.scale(1.1 + random(), 0.4 + random() * 0.55);
      const stain = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      stain.addColorStop(0, 'rgba(40,35,30,0.48)');
      stain.addColorStop(1, 'rgba(40,35,30,0)');
      ctx.fillStyle = stain;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
  }
  ctx.strokeStyle = 'rgba(40,40,40,0.50)';
  ctx.lineWidth = 0.06;
  for (let i = 0; i < 27; i++) {
    let x = LOT.x + random() * LOT.w;
    let z = LOT.z + random() * LOT.d;
    const dir = random() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, z);
    for (let j = 0; j < 5; j++) {
      const heading = dir + (random() - 0.5) * 1.5;
      x += Math.cos(heading) * (0.3 + random());
      z += Math.sin(heading) * (0.3 + random());
      ctx.lineTo(x, z);
    }
    ctx.stroke();
  }
  return sharpen(new THREE.CanvasTexture(canvas), { color: false });
}

export function pavement() {
  const wear = wearMap();
  const material = new THREE.MeshStandardMaterial({ color: 0x777879, roughness: 0.93, aoMap: wear, normalScale: new THREE.Vector2(0.52, 0.52) });
  const local = [];
  let started = false;
  let disposed = false;
  // The source texture belongs to the shared loader. Each clone owns its UV
  // scale, and leaving during decode never attaches a late clone to the scene.
  function detail(slot, url, color) {
    loadTexture(url, { color }).then((source) => {
      if (disposed) return;
      const map = sharpen(source.clone(), { color, repeat: [LOT.w / 3.8, LOT.d / 3.8] });
      local.push(map);
      material[slot] = map;
      if (color) material.color.setHex(0xe8e9e6);
      material.needsUpdate = true;
    }).catch(() => {}); // the worn asphalt base is usable while offline
  }
  return {
    material,
    load() {
      if (started || disposed) return;
      started = true;
      detail('map', '/hq/tex/asphalt/color-512.webp', true);
      detail('normalMap', '/hq/tex/asphalt/normal-512.jpg', false);
    },
    dispose() {
      disposed = true;
      wear.dispose();
      local.forEach((t) => t.dispose());
      material.dispose();
    },
  };
}
