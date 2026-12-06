// A spray of broad leaves with daylight between the twigs. All six trees
// and the box hedge sample this single mipmapped cutout.
import * as THREE from 'three';
import { rng } from '../../../lib/texture';
import { coverageTexture, sharpen } from '../../../lib/three/textures';
import { faceless, spherifyNormals } from '../../../lib/three/foliage';

export function leafMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const random = rng(68);
  for (const [endX, endY] of [[18, 62], [29, 32], [57, 12], [88, 17], [106, 44], [114, 71]]) {
    const dx = endX - 62;
    const dy = endY - 110;
    const angle = Math.atan2(dy, dx);
    ctx.strokeStyle = '#675b39';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(62, 110);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    for (let i = 1; i <= 7; i++) {
      const t = i / 7;
      for (const sign of [-1, 1]) {
        ctx.save();
        ctx.translate(62 + dx * t, 110 + dy * t);
        ctx.rotate(angle + sign * (0.52 + random() * 0.68));
        const size = 8 + random() * 7;
        ctx.fillStyle = ['#a9b273', '#8d9b60', '#bec582', '#9aaa67'][Math.floor(random() * 4)];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(size * 0.4, -size * 0.45, size, 0);
        ctx.quadraticCurveTo(size * 0.4, size * 0.43, 0, 0);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  const cut = 0.32;
  const map = coverageTexture(sharpen(new THREE.CanvasTexture(canvas), { color: true }), { cut });
  return faceless(new THREE.MeshStandardMaterial({ map, roughness: 0.94, vertexColors: true, side: THREE.DoubleSide, alphaTest: cut }));
}

export function leafCrown(ends, random) {
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  const muted = new THREE.Color(0x72814e);
  const sunlit = new THREE.Color(0xc2cd8d);
  const center = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const up = new THREE.Vector3();
  const p = new THREE.Vector3();
  const tint = new THREE.Color();
  for (const tip of ends) {
    const radius = 0.92 + random() * 0.42;
    const count = 32;
    const phase = random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + 0.5)) / count;
      const theta = phase + i * 2.39996;
      const spread = Math.sqrt(1 - y * y) * radius;
      center.set(Math.cos(theta) * spread, y * radius * 0.84, Math.sin(theta) * spread).add(tip);
      // Tangential leaves round the perimeter, tilted up across the top.
      const yaw = theta + (random() - 0.5) * 0.95;
      axis.set(-Math.sin(yaw), 0, Math.cos(yaw));
      up.set(-Math.cos(yaw) * y, 1 - Math.abs(y) * 0.6, -Math.sin(yaw) * y).normalize();
      const width = 0.48 + random() * 0.24;
      const height = width * (0.85 + random() * 0.22);
      tint.copy(muted).lerp(sunlit, THREE.MathUtils.clamp(0.49 + y * 0.32 + (random() - 0.5) * 0.24, 0, 1));
      const first = positions.length / 3;
      for (const [x, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        p.copy(center).addScaledVector(axis, x * width).addScaledVector(up, v * height);
        positions.push(p.x, p.y, p.z);
        colors.push(tint.r, tint.g, tint.b);
        uvs.push((x + 1) / 2, (v + 1) / 2);
      }
      indices.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return spherifyNormals(geo, { keep: 0 });
}
