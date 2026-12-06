// The red sandalwood that tumbles round the island (the film's smuggled
// timber): each log a trunk that isn't quite round (fissured lengthwise,
// a little bent, thicker at one end) in the house's bark scan
// (public/cc0/galaxy/bark, Poly Haven's, as lib/three/core loads it once
// for the page), stained the dark red-brown of the wood; its sawn ends the
// blood-red heartwood, ringed, split by cracks running in from the bark and
// standing proud where the saw went ragged. One geometry, instanced.
//
// logGeometry() → BufferGeometry, groups [bark, one end, the other end],
//   LOG.r round and LOG.h long, stood along y (as a CylinderGeometry is)
// logMaterials(keep) → [bark, heartwood, heartwood] (the picture hall's pile wears them too)

import * as THREE from 'three';
import { budget } from '../../lib/device';
import { CORE, loadCore } from '../../lib/three/core';
import { anisotropyFor } from '../../lib/three/textures';
import { reliefOf } from './surfaces';
import { rng } from './textures';

export const LOG = { r: 0.44, h: 4.2 };
const AROUND = 18;
const ALONG = 8;
const RINGS = 4;
const CRACKS = [0.4, 2.3, 4.4]; // where the ends split, radians round

// how far out the bark is at angle `a`, `v` along (0 to 1)
function girth(a, v) {
  const fissure = Math.abs(Math.sin(a * 7 + v * 2.1)) ** 10 * 0.05 + Math.abs(Math.sin(a * 13 + 1.3 + v * 3.3)) ** 14 * 0.03;
  return LOG.r * (1.04 - 0.08 * v + 0.05 * Math.sin(a * 3 + 0.7) + 0.03 * Math.sin(a * 5 + v * 4) - fissure);
}
const bend = (v) => 0.06 * Math.sin(Math.PI * v);

export function logGeometry() {
  const pos = [];
  const uv = [];
  const idx = [];
  const groups = [];
  const barkM = CORE.bark?.metres ?? 1;
  const circ = 2 * Math.PI * LOG.r;
  // the bark: rings of corners along the log (the seam's corner twice, for its UVs)
  for (let j = 0; j <= ALONG; j++) {
    const v = j / ALONG;
    for (let i = 0; i <= AROUND; i++) {
      const a = (i / AROUND) * Math.PI * 2;
      const r = girth(a, v);
      pos.push(Math.cos(a) * r + bend(v), (v - 0.5) * LOG.h, Math.sin(a) * r);
      uv.push(((i / AROUND) * circ) / barkM, (v * LOG.h) / barkM);
    }
  }
  const W = AROUND + 1;
  for (let j = 0; j < ALONG; j++) for (let i = 0; i < AROUND; i++) idx.push(j * W + i, (j + 1) * W + i, j * W + i + 1, j * W + i + 1, (j + 1) * W + i, (j + 1) * W + i + 1);
  groups.push([0, idx.length, 0]);
  // the ends: rings in from the bark to the pith, the cracks sunk, the face a little ragged
  const r = rng(61);
  for (const [v, side] of [
    [1, 1],
    [0, -1],
  ]) {
    const start = idx.length;
    const base = pos.length / 3;
    const y0 = (v - 0.5) * LOG.h;
    for (let k = 0; k <= RINGS; k++) {
      const f = 1 - k / RINGS; // 1 at the bark, 0 at the pith
      for (let i = 0; i <= AROUND; i++) {
        const a = (i / AROUND) * Math.PI * 2;
        const rr = girth(a, v) * f * (k === 0 ? 1 : 0.97);
        const crack = CRACKS.reduce((m, c) => Math.max(m, Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))) * 9)), 0);
        // (the sapwood ring rounds over; a crack sinks deepest at the bark and closes toward the pith)
        const drop = (k === 0 ? 0.03 : 0) + crack * f * 0.1 + (k > 0 && k < RINGS ? r() * 0.012 : 0);
        pos.push(Math.cos(a) * rr + bend(v), y0 + side * (0.012 - drop), Math.sin(a) * rr);
        uv.push(0.5 + Math.cos(a) * f * 0.5, 0.5 + Math.sin(a) * f * 0.5);
      }
    }
    for (let k = 0; k < RINGS; k++)
      for (let i = 0; i < AROUND; i++) {
        const a = base + k * W + i;
        const b = base + (k + 1) * W + i;
        if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1);
        else idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    groups.push([start, idx.length - start, groups.length]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  for (const [s, n, m] of groups) geo.addGroup(s, n, m);
  geo.computeVertexNormals();
  return geo;
}

// the heartwood's face: blood red, its rings, the cracks dark, saw marks across it
function heartwood() {
  const N = 512;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true });
  const h = document.createElement('canvas');
  h.width = h.height = N;
  const hg = h.getContext('2d', { willReadFrequently: true });
  const r = rng(5);
  g.fillStyle = '#3a0c08';
  g.fillRect(0, 0, N, N);
  hg.fillStyle = '#808080';
  hg.fillRect(0, 0, N, N);
  for (let rad = N * 0.48; rad > 2; rad -= 4 + r() * 7) {
    const sap = rad > N * 0.43;
    g.fillStyle = sap ? `hsl(28, 40%, ${46 + r() * 8}%)` : `hsl(${356 + r() * 8}, ${72 + r() * 14}%, ${22 + (1 - rad / (N * 0.48)) * 12 + r() * 5}%)`;
    g.beginPath();
    g.arc(N / 2 + (r() - 0.5) * 4, N / 2 + (r() - 0.5) * 4, rad, 0, Math.PI * 2);
    g.fill();
    hg.strokeStyle = `rgb(${150 + r() * 40},${150 + r() * 40},${150 + r() * 40})`;
    hg.lineWidth = 1.5;
    hg.beginPath();
    hg.arc(N / 2, N / 2, rad, 0, Math.PI * 2);
    hg.stroke();
  }
  // the saw's marks, faint arcs across the face
  for (let k = 0; k < 40; k++) {
    hg.strokeStyle = `rgba(${r() < 0.5 ? '40,40,40' : '200,200,200'},0.35)`;
    hg.lineWidth = 2 + r() * 3;
    hg.beginPath();
    hg.arc(-N * 0.6, N / 2, N * 0.8 + k * 9, -0.6, 0.6);
    hg.stroke();
  }
  // the cracks, in from the bark (where the geometry sinks too)
  for (const a of CRACKS)
    for (const [ctx, colour] of [
      [g, '#120302'],
      [hg, '#000'],
    ]) {
      ctx.strokeStyle = colour;
      ctx.lineCap = 'round';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(N / 2 + Math.cos(a) * N * 0.5, N / 2 + Math.sin(a) * N * 0.5);
      ctx.lineTo(N / 2 + Math.cos(a + 0.05) * N * 0.18, N / 2 + Math.sin(a + 0.05) * N * 0.18);
      ctx.stroke();
    }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropyFor(8);
  return { map, normalMap: reliefOf(h, 2.2) };
}

export function logMaterials(keep) {
  const bark = keep(new THREE.MeshStandardMaterial({ color: 0x5a2a1e, roughness: 0.92 }));
  // (the lowest tier wears the scan's 512 set: a quarter of the download)
  loadCore('bark', { small: budget().tier === 'low' })
    .then((scan) => {
      if (!scan?.map) return;
      bark.map = scan.map;
      if (budget().tier !== 'low' && scan.normalMap) bark.normalMap = scan.normalMap;
      bark.color.set(0x4a2016).multiplyScalar(1 / (CORE.bark?.mean ?? 0.78) ** 2.2);
      bark.needsUpdate = true;
    })
    .catch(() => {});
  const face = heartwood();
  keep(face.map);
  keep(face.normalMap);
  face.normalMap.wrapS = face.normalMap.wrapT = THREE.ClampToEdgeWrapping;
  const heart = keep(new THREE.MeshStandardMaterial({ map: face.map, normalMap: face.normalMap, roughness: 0.62, emissive: 0x2a0000 }));
  return [bark, heart, heart];
}
