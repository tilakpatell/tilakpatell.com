// The kolam in front of the gate, drawn the way it is at dawn on a festival
// day: rice flour let fall from the fingers in lines round a diamond of dots
// (./gateplan.js's kolamDots), the gaps filled with coloured powder, and a
// ring of marigold and rose petals round it all. It's its own mesh, laid on
// the courtyard: the flour is a picture with holes (the stone shows through
// between its grains) and a relief worked out from how thick the powder
// lies, so it stands off the flags and catches the lamps' light.
//
// kolam({ keep, size, low }) → Mesh, `size` metres a side, flat on y = 0

import * as THREE from 'three';
import { anisotropyFor } from '../../lib/three/textures';
import { kolamDots } from './gateplan';
import { reliefOf } from './surfaces';
import { rng } from './textures';

function canvas(w) {
  const c = document.createElement('canvas');
  c.width = c.height = w;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

// the design, as thickness of powder (white) on nothing (black), and its colours
function draw(N) {
  const [shape, g] = canvas(N);
  const [paint, p] = canvas(N);
  const r = rng(17);
  const n = 7;
  const step = N / 22;
  const C = N / 2;
  const both = (fn) => {
    fn(g, true);
    fn(p, false);
  };
  // the coloured fills first: a petal in every gap between four dots
  const hues = ['#d81b60', '#ffb300', '#2e9a4a', '#e53935', '#7b3fb8'];
  for (const [i, j] of kolamDots(n - 1)) {
    const x = C + (i + 0.5) * step;
    const y = C + (j + 0.5) * step;
    const ring = Math.abs(i + 0.5) + Math.abs(j + 0.5);
    if (ring > n - 0.5) continue;
    both((q, mask) => {
      q.fillStyle = mask ? '#9a9a9a' : hues[Math.floor(ring) % hues.length];
      q.beginPath();
      q.moveTo(x, y - step * 0.36);
      q.quadraticCurveTo(x + step * 0.3, y, x, y + step * 0.36);
      q.quadraticCurveTo(x - step * 0.3, y, x, y - step * 0.36);
      q.fill();
    });
  }
  // the flour: a loop round every dot, the dots, the diamond's outline with a curl at each tip
  both((q, mask) => {
    q.strokeStyle = q.fillStyle = mask ? '#ffffff' : '#f7f3ea';
    q.lineWidth = step * 0.085;
    q.lineCap = q.lineJoin = 'round';
    for (const [i, j] of kolamDots(n)) {
      q.beginPath();
      q.arc(C + i * step, C + j * step, step * 0.42, 0, Math.PI * 2);
      q.stroke();
      q.beginPath();
      q.arc(C + i * step, C + j * step, step * 0.09, 0, Math.PI * 2);
      q.fill();
    }
    const R = (n + 0.9) * step;
    q.beginPath();
    q.moveTo(C, C - R);
    q.lineTo(C + R, C);
    q.lineTo(C, C + R);
    q.lineTo(C - R, C);
    q.closePath();
    q.stroke();
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ]) {
      q.beginPath();
      q.arc(C + dx * (R + step * 0.5), C + dy * (R + step * 0.5), step * 0.5, 0, Math.PI * 2);
      q.stroke();
    }
  });
  // the petals round it, two rings
  for (let ring = 0; ring < 2; ring++) {
    const rad = (n + 2.2 + ring * 0.55) * step;
    const count = 84 + ring * 18;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + r() * 0.02;
      both((q, mask) => {
        q.fillStyle = mask ? '#b0b0b0' : ring === 0 ? (k % 2 ? '#ff9a1a' : '#ffc21a') : k % 3 ? '#c8102e' : '#ff6a1a';
        q.beginPath();
        q.ellipse(C + Math.cos(a) * rad, C + Math.sin(a) * rad, step * 0.2, step * 0.11, a, 0, Math.PI * 2);
        q.fill();
      });
    }
  }
  return { shape, paint };
}

export function kolam({ keep, size = 12, low = false }) {
  const N = low ? 1024 : 2048;
  const { shape, paint } = draw(N);
  // the powder's grain: each pixel of it a little more or less, and its edge broken
  const r = rng(23);
  const sd = shape.getContext('2d').getImageData(0, 0, N, N);
  const pc = paint.getContext('2d');
  const pd = pc.getImageData(0, 0, N, N);
  for (let i = 0; i < N * N; i++) {
    const a = sd.data[i * 4] / 255;
    if (a <= 0) {
      pd.data[i * 4 + 3] = 0;
      continue;
    }
    const grain = 0.55 + r() * 0.45;
    const k = 0.88 + r() * 0.2;
    pd.data[i * 4] *= k;
    pd.data[i * 4 + 1] *= k;
    pd.data[i * 4 + 2] *= k;
    pd.data[i * 4 + 3] = Math.min(255, a * grain * 330);
    sd.data[i * 4] = sd.data[i * 4 + 1] = sd.data[i * 4 + 2] = a * grain * 255;
  }
  pc.putImageData(pd, 0, 0);
  shape.getContext('2d').putImageData(sd, 0, 0);
  const [soft, sg] = canvas(N);
  sg.filter = 'blur(1.5px)';
  sg.drawImage(shape, 0, 0);

  const map = keep(new THREE.CanvasTexture(paint));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropyFor(8);
  const normalMap = low ? null : keep(reliefOf(soft, 4));
  if (normalMap) normalMap.wrapS = normalMap.wrapT = THREE.ClampToEdgeWrapping;
  const mat = keep(
    new THREE.MeshStandardMaterial({
      map,
      normalMap,
      alphaTest: 0.32,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(size, size)), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.004;
  mesh.receiveShadow = true;
  return mesh;
}
