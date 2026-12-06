// The Pushpa 2 popcorn bucket: red and gold, the film's name round it, heaped
// over the brim. One is in your hand as you walk the picture hall
// (./hallwalk.js) and every other visitor carries theirs.
//
// makeBucket({ keep, plain }) → a Group, its base at the origin, 0.24 tall to
// the brim (`plain`: no painted band, for a figure drawn in one material)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canTelugu } from './signs';
import { rng } from './textures';
import { lumpy } from '../../lib/three/grain';

const TOP = 0.115;
const BASE = 0.082;
const TALL = 0.24;

function bandTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  // red and cream stripes down it, as a cinema's tub has
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? '#f6ead2' : '#b3122e';
    g.fillRect(i * 32, 0, 32, 256);
  }
  // a gold band round the middle, the name on it twice (front and back)
  g.fillStyle = '#7a0814';
  g.fillRect(0, 70, 512, 116);
  g.fillStyle = '#f2c562';
  g.fillRect(0, 70, 512, 8);
  g.fillRect(0, 178, 512, 8);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const te = canTelugu();
  g.font = te ? "700 62px 'Noto Sans Telugu', 'Kohinoor Telugu', 'Nirmala UI', Gautami, 'Lohit Telugu', sans-serif" : '700 50px Cinzel, Georgia, serif';
  g.fillStyle = '#ffd24a';
  for (const x of [128, 384]) g.fillText(te ? 'పుష్ప 2' : 'PUSHPA 2', x, 130, 230);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function makeBucket({ keep = (x) => x, plain = false } = {}) {
  const g = new THREE.Group();
  const tubGeo = keep(new THREE.CylinderGeometry(TOP, BASE, TALL, 28, 1, true).translate(0, TALL / 2, 0));
  const tub = new THREE.Mesh(tubGeo, plain ? keep(new THREE.MeshStandardMaterial()) : keep(new THREE.MeshStandardMaterial({ map: keep(bandTexture()), roughness: 0.7, side: THREE.DoubleSide })));
  g.add(tub);
  // the popcorn: a heap of rough kernels over the brim, and the tub's floor
  const r = rng(808);
  const bits = [new THREE.CylinderGeometry(BASE, BASE, 0.01, 20).translate(0, 0.005, 0), new THREE.TorusGeometry(TOP, 0.007, 6, 28).rotateX(Math.PI / 2).translate(0, TALL, 0)];
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2;
    const rad = Math.sqrt(r()) * (TOP - 0.02);
    const k = lumpy(0.02 + r() * 0.012, { detail: 1, amount: 0.35, seed: i + 1 });
    k.rotateX(r() * 3).rotateZ(r() * 3);
    k.translate(Math.cos(a) * rad, TALL - 0.012 + (1 - rad / TOP) * 0.055 + r() * 0.012, Math.sin(a) * rad);
    bits.push(k);
  }
  // (all without an index, to merge)
  const heapGeo = keep(mergeGeometries(bits.map((b) => (b.index ? b.toNonIndexed() : b))));
  bits.forEach((b) => b.dispose());
  const heap = new THREE.Mesh(heapGeo, keep(new THREE.MeshStandardMaterial({ color: 0xffe9a8, roughness: 0.9, emissive: 0x3a2a08 })));
  g.add(heap);
  return g;
}
