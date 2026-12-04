// A loose page, as the spells you find hang in the rooms (play/grimoire.js):
// parchment, a few lines of brown ink above and below, and in the middle the
// spell’s own figure in its colour, so it reads as a page from across the
// room. All painted in code on one small canvas the pages share, a square for
// each spell’s page (parchment, ink, figure), and a page is a little curled
// card whose UVs are its square: no texture transform, one texture for all.
// Its material glows faintly in the spell’s colour.
//
//   pageGeometry(spell) → a curled card for that spell’s page (kept)
//   pageMaterial(spell) → the page’s material (one a spell, kept)
//   disposePages()

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { FOUND } from '../rules/grimoire';

const W = 0.17;
const H = 0.23;
const CELL = 128; // px: a page's square
const COLS = 5;
const SIZE = [COLS * CELL, 2 * CELL];

let canvas = null;
let atlas = null;
const geos = new Map();
const mats = new Map();

// the spell's figure, in its colour, in the middle of its page
function figure(g, look, colour, x, y, s) {
  const c = s / 2;
  g.save();
  g.translate(x + c, y + c);
  g.strokeStyle = colour;
  g.fillStyle = colour;
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.shadowColor = colour;
  g.shadowBlur = 6;
  const r = s * 0.2;
  g.beginPath();
  switch (look) {
    case 'thorns':
      g.moveTo(-r, 0);
      g.lineTo(r, 0);
      for (let i = -2; i <= 2; i++) {
        g.moveTo(i * r * 0.4, 0);
        g.lineTo(i * r * 0.4 + r * 0.25, (i % 2 ? -1 : 1) * r * 0.45);
      }
      break;
    case 'ink':
      g.arc(0, 0, r, 0.4, Math.PI * 2 - 0.4);
      g.arc(r * 0.35, 0, r * 0.7, Math.PI * 2 - 0.6, 0.6, true);
      g.fill();
      break;
    case 'fork':
      g.moveTo(-r * 0.2, -r);
      g.lineTo(r * 0.2, -r * 0.1);
      g.lineTo(-r * 0.2, 0);
      g.lineTo(r * 0.3, r);
      g.moveTo(r * 0.2, -r * 0.1);
      g.lineTo(r * 0.7, r * 0.3);
      break;
    case 'rope':
      for (let i = 0; i <= 24; i++) {
        const t = (i / 24) * 2 - 1;
        g.lineTo(t * r, Math.sin(t * 9) * r * 0.35);
      }
      g.moveTo(-r, 0);
      for (let i = 0; i <= 24; i++) {
        const t = (i / 24) * 2 - 1;
        g.lineTo(t * r, -Math.sin(t * 9) * r * 0.35);
      }
      break;
    case 'ribbon':
      g.moveTo(-r, r * 0.3);
      g.bezierCurveTo(-r * 0.3, -r, r * 0.3, r, r, -r * 0.3);
      break;
    case 'mask':
      g.ellipse(0, 0, r, r * 0.6, 0, 0, Math.PI * 2);
      g.moveTo(-r * 0.25, -r * 0.05);
      g.arc(-r * 0.4, -r * 0.05, r * 0.15, 0, Math.PI * 2);
      g.moveTo(r * 0.55, -r * 0.05);
      g.arc(r * 0.4, -r * 0.05, r * 0.15, 0, Math.PI * 2);
      break;
    case 'ring':
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.moveTo(r * 0.6, 0);
      g.arc(0, 0, r * 0.6, 0, Math.PI * 2);
      break;
    case 'clean':
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.moveTo(0, -r * 0.6);
      g.lineTo(0, r * 0.6);
      g.moveTo(-r * 0.6, 0);
      g.lineTo(r * 0.6, 0);
      break;
    case 'wall':
      g.rect(-r, -r * 0.7, r * 2, r * 1.4);
      g.moveTo(-r, 0);
      g.lineTo(r, 0);
      for (const u of [-0.5, 0.5]) {
        g.moveTo(u * r, -r * 0.7);
        g.lineTo(u * r, 0);
      }
      g.moveTo(0, 0);
      g.lineTo(0, r * 0.7);
      break;
    default:
      // (the spiral: Celeritas, and any other)
      for (let i = 0; i <= 40; i++) {
        const a = i * 0.45;
        g.lineTo(Math.cos(a) * r * (i / 40), Math.sin(a) * r * (i / 40));
      }
  }
  g.stroke();
  g.restore();
}

function paint() {
  if (canvas !== null) return canvas || null;
  canvas = false;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  [c.width, c.height] = SIZE;
  const g = c.getContext?.('2d');
  if (!g) return null;
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  FOUND.forEach((spell, k) => {
    const ox = (k % COLS) * CELL;
    const oy = Math.floor(k / COLS) * CELL;
    // the parchment: warm, darker at the edges, a little foxed
    const grad = g.createRadialGradient(ox + CELL / 2, oy + CELL / 2, 10, ox + CELL / 2, oy + CELL / 2, CELL * 0.75);
    grad.addColorStop(0, '#f6e0ae');
    grad.addColorStop(1, '#bf9758');
    g.fillStyle = grad;
    g.fillRect(ox, oy, CELL, CELL);
    for (let i = 0; i < 12; i++) {
      g.fillStyle = `rgba(120, 84, 40, ${0.05 + r() * 0.08})`;
      g.beginPath();
      g.arc(ox + r() * CELL, oy + r() * CELL, 2 + r() * 6, 0, Math.PI * 2);
      g.fill();
    }
    // the ink: a few lines above the figure and a few below, uneven as a hand writes
    g.strokeStyle = 'rgba(58, 35, 20, 0.85)';
    g.lineWidth = 1.6;
    for (const [y0, n] of [
      [12, 3],
      [98, 3],
    ])
      for (let i = 0; i < n; i++) {
        const y = oy + y0 + i * 7;
        let x = ox + 12;
        const end = ox + CELL - 12 - (i === n - 1 ? 30 + r() * 30 : r() * 10);
        g.beginPath();
        while (x < end) {
          const w = 5 + r() * 12;
          g.moveTo(x, y + (r() - 0.5));
          g.lineTo(Math.min(end, x + w), y + (r() - 0.5) * 1.5);
          x += w + 3;
        }
        g.stroke();
      }
    figure(g, spell.look, spell.colour, ox + CELL * 0.2, oy + CELL * 0.2, CELL * 0.6);
  });
  canvas = c;
  return c;
}

export function pageGeometry(spell) {
  if (geos.has(spell.id)) return geos.get(spell.id);
  const g = new THREE.PlaneGeometry(W, H, 8, 2);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  const k = Math.max(0, FOUND.findIndex((s) => s.id === spell.id));
  // (its square of the canvas: a canvas's rows run down, a texture's v up)
  const u0 = (k % COLS) / COLS;
  const v0 = 1 - (Math.floor(k / COLS) + 1) / 2;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / (W / 2);
    const v = p.getY(i) / (H / 2);
    // (curled along its width, one corner lifted)
    p.setZ(i, 0.028 * u * u + (u > 0.5 && v > 0.5 ? 0.02 * (u - 0.5) * (v - 0.5) * 4 : 0));
    uv.setXY(i, u0 + uv.getX(i) / COLS, v0 + uv.getY(i) / 2);
  }
  g.computeVertexNormals();
  geos.set(spell.id, g);
  return g;
}

export function pageMaterial(spell) {
  if (mats.has(spell.id)) return mats.get(spell.id);
  const c = paint();
  if (c && !atlas) {
    atlas = new THREE.CanvasTexture(c);
    atlas.colorSpace = THREE.SRGBColorSpace;
  }
  const m = new MeshStandardNodeMaterial({ ...(atlas ? { map: atlas } : { color: new THREE.Color('#efe3c4') }), emissive: new THREE.Color(spell.colour), emissiveIntensity: 0.1, roughness: 0.95, side: THREE.DoubleSide });
  mats.set(spell.id, m);
  return m;
}

export function disposePages() {
  for (const m of mats.values()) m.dispose();
  mats.clear();
  for (const g of geos.values()) g.dispose();
  geos.clear();
  atlas?.dispose();
  atlas = null;
}
