// The menu boards over the pass, painted: every dish the house makes, in
// English and Telugu, its price in rupees, in four columns (from the tawa,
// steamed and fried, the meals, to drink), chalk on green as a tiffin
// centre's boards are. Painted once the Telugu face is in (../signs.js).
//
// paintMenu(material) → Promise (the board's material: ./house.js's
//   anchors.menuMat, a 9.4 × 1.1 m plane)

import * as THREE from 'three';
import { teluguReady } from '../signs';
import { DISHES } from './menu';

const W = 4096;
const H = 480;
const COLUMNS = [
  { title: 'Dosa · దోశ', of: (d) => d.station === 'tawa' },
  { title: 'Tiffins · టిఫిన్లు', of: (d) => d.station === 'steamer' || d.station === 'fryer' || (d.station === 'stove' && d.kind === 'tiffin') },
  { title: 'Meals · భోజనం', of: (d) => d.kind === 'meal' },
  { title: 'Coffee · కాఫీ', of: (d) => d.kind === 'drink' },
];

export async function paintMenu(material) {
  await teluguReady();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  g.fillStyle = '#16331f';
  g.fillRect(0, 0, W, H);
  // (the chalk's haze)
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`;
    g.fillRect(Math.random() * W, Math.random() * H, 40 + Math.random() * 160, 2 + Math.random() * 6);
  }
  const col = W / COLUMNS.length;
  const dishes = Object.entries(DISHES).map(([id, d]) => ({ id, ...d }));
  COLUMNS.forEach((c, i) => {
    const x0 = i * col + 60;
    const x1 = (i + 1) * col - 60;
    g.fillStyle = '#f2c562';
    g.font = "700 54px 'Noto Sans Telugu', 'Inter', sans-serif";
    g.textAlign = 'left';
    g.fillText(c.title, x0, 70);
    g.fillRect(x0, 86, x1 - x0, 3);
    const list = dishes.filter(c.of);
    const step = Math.min(56, (H - 120) / Math.max(1, list.length));
    list.forEach((d, j) => {
      const y = 132 + j * step;
      g.fillStyle = '#f4f1e8';
      g.font = `600 ${Math.round(step * 0.62)}px 'Inter', sans-serif`;
      g.textAlign = 'left';
      g.fillText(d.name, x0, y);
      g.textAlign = 'right';
      g.fillStyle = '#f2c562';
      g.font = `700 ${Math.round(step * 0.62)}px 'Inter', sans-serif`;
      g.fillText(`₹${d.price}`, x1, y);
      const priceW = g.measureText(`₹${d.price}`).width;
      g.fillStyle = '#b9d9c0';
      g.font = `600 ${Math.round(step * 0.5)}px 'Noto Sans Telugu', sans-serif`;
      g.fillText(d.te, x1 - priceW - 28, y);
    });
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  material.map = tex;
  material.emissiveMap = tex;
  material.color.set(0xffffff);
  material.emissiveIntensity = 0.35;
  material.needsUpdate = true;
  return tex;
}
