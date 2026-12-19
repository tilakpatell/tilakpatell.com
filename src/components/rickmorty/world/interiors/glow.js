// The glows the lab, the secret lab and the house share: a crossed pair, a
// vertical fade, a round spot, a ring, and the soft light they lay on a
// floor, a wall or a bench top.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sharpen } from '../../../../lib/three/textures';
import { hot } from '../../stage';
import { at, mergeParts } from '../kit';
import { PLANE } from './shell';

// two planes crossed at right angles, standing, w × h, for a glow seen from anywhere round it
export function crossed(w, h) {
  const a = new THREE.PlaneGeometry(w, h);
  const b = new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2);
  const g = mergeGeometries([a, b], false);
  a.dispose();
  b.dispose();
  return g;
}

// a soft glow, bright at the foot and gone by the top, faded at the sides
// (`down` turns it over: bright at the top)
export function fadeUp(down = false) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const g = c.getContext('2d');
  const v = g.createLinearGradient(0, down ? 0 : 128, 0, down ? 128 : 0);
  v.addColorStop(0, 'rgba(255,255,255,1)');
  v.addColorStop(0.45, 'rgba(255,255,255,0.4)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 32, 128);
  g.globalCompositeOperation = 'destination-in';
  const s = g.createLinearGradient(0, 0, 32, 0);
  s.addColorStop(0, 'rgba(0,0,0,0)');
  s.addColorStop(0.5, 'rgba(0,0,0,1)');
  s.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = s;
  g.fillRect(0, 0, 32, 128);
  const t = new THREE.CanvasTexture(c);
  sharpen(t);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a soft round spot, for the portal's light
export function glowSpot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  sharpen(t);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a thin ring of light, soft either side: a caustic on a floor, a bubble's rim
export function glowRing() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [s, a] of [[0, 0.1], [0.6, 0.04], [0.78, 0.55], [0.84, 1], [0.9, 0.3], [1, 0]]) gr.addColorStop(s, `rgba(255,255,255,${a})`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  sharpen(t);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Soft light on the floor and the walls (each spill [x, y, z, w, h, rx, ry,
// colour, k]): one additive mesh, its material handed back so its brightness
// can hum (`map`: another glow than the round spot)
export function softLight(R, spills, map = glowSpot()) {
  const parts = spills.map(([x, y, z, w, h, rx, ry, color, k]) => ({ geo: PLANE, color: hot(color, k), matrix: at(x, y, z, ry, w, h, 1, rx) }));
  const mat = R.own(new THREE.MeshBasicMaterial({ map: R.own(map), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const mesh = new THREE.Mesh(R.own(mergeParts(parts)), mat);
  mesh.renderOrder = 1;
  R.add(mesh, { ink: false });
  return mat;
}
