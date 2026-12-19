// The clock tower’s dial, set in front of the plain disc the tower’s kit draws
// (parts.js’s `dial`): a dark, recessed, weathered face of iron-grey stone, a
// gilded bronze bezel round it with a beaded inner ring, the minute track, the
// hours in crisp Roman numerals, and a twelve-point star at its heart; the
// hands cut as spades, gilded. Painted once on a canvas (no network, no GLSL)
// and read by a standard material: the gilding answers the light as metal, and
// at dusk the numerals and the bezel take a faint warm glow from within, as a
// lit dial does, strongest at night.
//
//   dialPainting(size) → canvas | null (null with no canvas to draw on: under Node)
//   createClockFace({ r, night }) → { disc(): Mesh, hands(): { hour, minute } geometries, material, handMaterial, dispose() }
//     r: the dial’s radius in metres; night: a node (0…1), the castle’s night

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { float, mix, smoothstep, texture, vec3 } from 'three/tsl';
import { hasCanvas, makeCanvas } from '../../../../lib/canvas';

const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const TAU = Math.PI * 2;

export function dialPainting(size = 1024) {
  if (!hasCanvas()) return null;
  const c = makeCanvas(size, size);
  const g = c.getContext('2d');
  if (!g) return null;
  const R = size / 2;
  g.translate(R, R);
  // the face: dark iron-grey stone, paler toward the middle where the rain does not reach
  const face = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.9);
  face.addColorStop(0, '#2b2926');
  face.addColorStop(0.7, '#1c1b19');
  face.addColorStop(1, '#100f0e');
  g.fillStyle = face;
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.fill();
  // weathering: speckle, rain streaks down from the top, a verdigris stain at the foot
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.save();
  g.beginPath();
  g.arc(0, 0, R * 0.9, 0, TAU);
  g.clip();
  for (let i = 0; i < 2600; i++) {
    const x = (rnd() - 0.5) * size;
    const y = (rnd() - 0.5) * size;
    g.fillStyle = `rgba(${rnd() > 0.5 ? '120,112,98' : '8,8,8'},${0.04 + rnd() * 0.09})`;
    g.fillRect(x, y, 1 + rnd() * 2.5, 1 + rnd() * 2.5);
  }
  for (let i = 0; i < 70; i++) {
    const x = (rnd() - 0.5) * size * 0.95;
    const y0 = -R * 0.9 + rnd() * R;
    const len = 60 + rnd() * 300;
    const grad = g.createLinearGradient(0, y0, 0, y0 + len);
    grad.addColorStop(0, 'rgba(20,38,34,0)');
    grad.addColorStop(0.2, `rgba(${rnd() > 0.5 ? '34,56,48' : '60,58,52'},${0.1 + rnd() * 0.16})`);
    grad.addColorStop(1, 'rgba(20,38,34,0)');
    g.fillStyle = grad;
    g.fillRect(x, y0, 2 + rnd() * 5, len);
  }
  g.restore();
  // the bezel: gilded bronze, a bevel light from above-left, a beaded ring inside it
  const ring = (r0, r1, stops) => {
    const grad = g.createLinearGradient(-r1 * 0.7, -r1 * 0.7, r1 * 0.7, r1 * 0.7);
    stops.forEach(([k, col]) => grad.addColorStop(k, col));
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, r1, 0, TAU);
    g.arc(0, 0, r0, 0, TAU, true);
    g.fill();
  };
  ring(R * 0.9, R, [[0, '#f0cf84'], [0.35, '#a87a2c'], [0.6, '#5d3f12'], [1, '#c79b4a']]);
  ring(R * 0.925, R * 0.975, [[0, '#7a5518'], [0.5, '#e0bb68'], [1, '#6a4814']]);
  ring(R * 0.84, R * 0.9, [[0, '#6b4a16'], [0.5, '#d0a653'], [1, '#5a3c10']]);
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * TAU;
    const rg = g.createRadialGradient(Math.cos(a) * R * 0.87 - 2, Math.sin(a) * R * 0.87 - 2, 0, Math.cos(a) * R * 0.87, Math.sin(a) * R * 0.87, R * 0.012);
    rg.addColorStop(0, '#f5dc9c');
    rg.addColorStop(1, '#7a5518');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(Math.cos(a) * R * 0.87, Math.sin(a) * R * 0.87, R * 0.011, 0, TAU);
    g.fill();
  }
  // the minute track: sixty ticks, the quarters and hours heavier
  g.strokeStyle = '#c9a050';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU;
    const hour = i % 5 === 0;
    g.lineWidth = hour ? R * 0.016 : R * 0.006;
    g.beginPath();
    g.moveTo(Math.sin(a) * R * (hour ? 0.7 : 0.76), -Math.cos(a) * R * (hour ? 0.7 : 0.76));
    g.lineTo(Math.sin(a) * R * 0.8, -Math.cos(a) * R * 0.8);
    g.stroke();
  }
  g.lineWidth = R * 0.008;
  for (const r of [0.8, 0.675]) {
    g.beginPath();
    g.arc(0, 0, R * r, 0, TAU);
    g.stroke();
  }
  // the hours, upright toward the middle, in gilt
  g.fillStyle = '#e4bf6c';
  g.font = `bold ${Math.round(R * 0.15)}px Georgia, "Times New Roman", serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,0.6)';
  g.shadowBlur = R * 0.01;
  g.shadowOffsetY = R * 0.006;
  ROMAN.forEach((n, i) => {
    const a = (i / 12) * TAU;
    g.save();
    g.translate(Math.sin(a) * R * 0.57, -Math.cos(a) * R * 0.57);
    g.rotate(a);
    g.fillText(n, 0, 0);
    g.restore();
  });
  g.shadowColor = 'transparent';
  // the twelve-point star at the heart, and a dark boss under the hands
  g.strokeStyle = 'rgba(198,160,80,0.55)';
  g.lineWidth = R * 0.006;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.sin(a) * R * (i % 2 ? 0.25 : 0.38), -Math.cos(a) * R * (i % 2 ? 0.25 : 0.38));
    g.stroke();
  }
  g.beginPath();
  g.arc(0, 0, R * 0.05, 0, TAU);
  g.fillStyle = '#7a5518';
  g.fill();
  return c;
}

// a spade hand cut from a shape: a tail with a counterweight, a stem, a leaf of a spade (or two) on it
function spade(len, { stem, leaf, at, tail = 0.5 }) {
  const sh = new THREE.Shape();
  const w = stem / 2;
  sh.moveTo(-w, -tail);
  sh.lineTo(-w * 2.2, -tail);
  sh.lineTo(-w * 2.2, -tail + 0.08);
  sh.lineTo(-w, -tail + 0.24);
  sh.lineTo(-w, at - leaf * 0.6);
  sh.bezierCurveTo(-leaf * 0.7, at - leaf * 0.1, -leaf * 0.5, at + leaf * 0.6, 0, at + leaf * 1.1);
  sh.bezierCurveTo(leaf * 0.5, at + leaf * 0.6, leaf * 0.7, at - leaf * 0.1, w, at - leaf * 0.6);
  sh.lineTo(w, len - 0.4);
  sh.lineTo(0, len);
  sh.lineTo(-w, len - 0.4);
  sh.lineTo(-w, -tail);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -0.045);
  return g;
}

export function createClockFace({ r = 4.8, night = float(0) } = {}) {
  const canvas = dialPainting(1024);
  const map = canvas ? new THREE.CanvasTexture(canvas) : null;
  if (map) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 16;
    map.generateMipmaps = true;
    map.minFilter = THREE.LinearMipmapLinearFilter;
  }
  const material = new MeshStandardNodeMaterial({ color: 0x1c1b19, roughness: 0.5, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const dial = map ? texture(map) : null;
  if (dial) {
    // (the gilt is what is bright in the painting: it is metal, glossier; the stone dark and dull)
    const lum = dial.rgb.dot(vec3(0.3, 0.55, 0.15));
    const gilt = smoothstep(0.16, 0.34, lum);
    material.colorNode = dial.rgb;
    material.metalnessNode = gilt.mul(0.85);
    material.roughnessNode = mix(float(0.62), float(0.34), gilt);
    // (a faint warm light from within: the numerals and bezel, and a glow in the face’s middle, by night)
    material.emissiveNode = vec3(1.0, 0.52, 0.16).mul(dial.rgb.mul(gilt)).mul(night.mul(1.9).add(0.04));
  }
  const handMaterial = new MeshStandardNodeMaterial({ color: new THREE.Color(0xc9993f), roughness: 0.34, metalness: 0.9 });
  handMaterial.emissiveNode = vec3(0.9, 0.45, 0.12).mul(night).mul(0.35);
  const hands = { hour: spade(r * 0.55, { stem: 0.2, leaf: 0.55, at: r * 0.38, tail: 0.5 }), minute: spade(r * 0.86, { stem: 0.13, leaf: 0.3, at: r * 0.66, tail: 0.65 }) };
  const discs = [];
  return {
    material,
    handMaterial,
    hands,
    disc() {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r + 0.18, 64), material);
      discs.push(m.geometry);
      m.name = 'castle:clock-dial';
      return m;
    },
    dispose() {
      map?.dispose();
      for (const g of discs) g.dispose();
      material.dispose();
      handMaterial.dispose();
      hands.hour.dispose();
      hands.minute.dispose();
    },
  };
}
