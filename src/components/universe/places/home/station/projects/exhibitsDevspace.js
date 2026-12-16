// Bay D of the Projects station: Devspace, with its holo table and board, the
// editor, terminal and sync panels, the collaborators, the container stack,
// the trophy and the bay’s lamps. Part of the owner’s reference station’s
// exhibits.js, converted one for one onto the site’s kit.

import * as THREE from 'three';
import { createBuilder, mesh, glow, hot, canvasTex, FONT_D, FONT_M } from '../../../../../../lib/three/built/kit';
import { BAYS } from './world';
import { exGroup, live, totem, holo, rig, stop } from './exhibitsKit';

const CODE = [
  '#include <cuda_runtime.h>',
  '',
  '__global__ void saxpy(int n, float a,',
  '                      float* x, float* y) {',
  '  int i = blockIdx.x * blockDim.x',
  '        + threadIdx.x;',
  '  if (i < n) y[i] = a * x[i] + y[i];',
  '}',
  '',
  'int main() {',
  '  const int N = 1 << 20;',
  '  float *x, *y;',
  '  cudaMallocManaged(&x, N * sizeof(float));',
  '  cudaMallocManaged(&y, N * sizeof(float));',
  '  saxpy<<<(N + 255) / 256, 256>>>(N, 2.0f, x, y);',
  '  cudaDeviceSynchronize();',
  '}',
];
const USERS = [
  ['guest1', '#6fd6ff'],
  ['guest2', '#ff7ad9'],
  ['tilak', '#ffb454'],
];
function drawEditor(c, w, h, t) {
  c.fillStyle = 'rgba(6,10,16,.86)';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#6aa8ff';
  c.fillRect(0, 0, w, 8);
  c.fillStyle = '#101824';
  c.fillRect(0, 8, w, 62);
  c.fillStyle = '#c6d2de';
  c.font = `500 28px ${FONT_M}`;
  c.fillText('saxpy.cu  ·  devspace/session-42', 28, 50);
  USERS.forEach(([n, col], i) => {
    c.fillStyle = col;
    c.beginPath();
    c.arc(w - 48 - i * 52, 40, 20, 0, 7);
    c.fill();
    c.fillStyle = '#060a0f';
    c.font = `700 24px ${FONT_D}`;
    c.fillText(n[0].toUpperCase(), w - 56 - i * 52, 49);
  });
  c.font = `500 29px ${FONT_M}`;
  const lh = 38,
    y0 = 116,
    cw = c.measureText('M').width;
  CODE.forEach((l, i) => {
    c.fillStyle = '#4a586a';
    c.fillText(String(i + 1).padStart(2, ' '), 20, y0 + i * lh);
    c.fillStyle = /^#|__global__/.test(l) ? '#ff9aa8' : /cuda|saxpy/.test(l) ? '#8fd0ff' : /int|float|const|if/.test(l) ? '#c7a6ff' : '#dfe8f0';
    c.fillText(l, 84, y0 + i * lh);
  });
  USERS.forEach(([n, col], i) => {
    const ph = t * (0.5 + i * 0.13) + i * 2.4,
      line = Math.floor((Math.sin(ph * 0.37) * 0.5 + 0.5) * (CODE.length - 1)),
      colN = Math.floor((Math.sin(ph) * 0.5 + 0.5) * Math.max(4, CODE[line].length));
    const x = 84 + colN * cw,
      y = y0 + line * lh;
    if (i === 1) {
      c.fillStyle = col;
      c.globalAlpha = 0.22;
      c.fillRect(x, y - 28, cw * 7, 36);
      c.globalAlpha = 1;
    }
    c.fillStyle = col;
    c.fillRect(x, y - 28, 4, 36);
    c.fillRect(x, y - 52, c.measureText(n).width * 0.78 + 14, 24);
    c.fillStyle = '#060a0f';
    c.font = `600 22px ${FONT_M}`;
    c.fillText(n, x + 7, y - 33);
    c.font = `500 29px ${FONT_M}`;
  });
}
const TERM = [
  '$ devspace run --gpus all saxpy.cu',
  'pulling nvcr.io/l4t-cuda:runtime ... cached',
  'container 7f3a91 started on jetson-nano',
  'nvcc -O2 saxpy.cu -o saxpy',
  './saxpy',
  'device: NVIDIA Tegra X1 (128 CUDA cores)',
  'saxpy n=1048576  0.84 ms',
  'max error: 0.000000',
  'exit 0  ·  stream closed',
  '$ python train.py --device cuda',
  'epoch 1/3  loss 0.412',
  'epoch 2/3  loss 0.287',
  'epoch 3/3  loss 0.231',
  'exit 0',
];
let TERM_T0 = -1e3;
function drawTerm(c, w, h, t0) {
  const t = Math.max(0, t0 - TERM_T0);
  c.fillStyle = 'rgba(6,10,16,.86)';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#3ee6b0';
  c.fillRect(0, 0, w, 8);
  c.fillStyle = '#101824';
  c.fillRect(0, 8, w, 62);
  c.fillStyle = '#c6d2de';
  c.font = `500 28px ${FONT_M}`;
  c.fillText('GPU container  ·  Docker + CUDA', 28, 50);
  const n = t0 - TERM_T0 < 60 ? Math.min(TERM.length, Math.floor(t * 2.2)) : Math.floor((t * 1.6) % (TERM.length + 5));
  c.font = `500 30px ${FONT_M}`;
  for (let i = 0; i < Math.min(n, TERM.length); i++) {
    const l = TERM[i];
    c.fillStyle = l[0] === '$' ? '#f2f6fa' : /exit 0|cached|started/.test(l) ? '#3ee6b0' : '#9fb3c6';
    c.fillText(l, 28, 120 + i * 42);
  }
  if (Math.floor(t * 3) % 2) {
    c.fillStyle = '#f2f6fa';
    c.fillRect(28, 96 + Math.min(n, TERM.length) * 42, 16, 30);
  }
}
function drawSync(c, w, h, t) {
  c.fillStyle = 'rgba(6,10,16,.86)';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#ff7ad9';
  c.fillRect(0, 0, w, 8);
  c.fillStyle = '#101824';
  c.fillRect(0, 8, w, 62);
  c.fillStyle = '#c6d2de';
  c.font = `500 28px ${FONT_M}`;
  c.fillText('WebSocket sync  ·  3 collaborators', 28, 50);
  USERS.forEach(([n, col], i) => {
    const y = 130 + i * 72;
    c.fillStyle = col;
    c.beginPath();
    c.arc(56, y, 24, 0, 7);
    c.fill();
    c.fillStyle = '#f2f6fa';
    c.font = `600 38px ${FONT_D}`;
    c.fillText(n, 100, y + 13);
    c.fillStyle = '#3ee6b0';
    c.font = `500 26px ${FONT_M}`;
    c.fillText('● editing', 300, y + 10);
  });
  const ops = ['cursor', 'insert', 'cursor', 'delete', 'insert', 'resolve', 'cursor', 'insert'],
    k0 = Math.floor(t * 2.5);
  c.font = `500 26px ${FONT_M}`;
  for (let i = 0; i < 7; i++) {
    const k = k0 - i,
      u = USERS[((k % 3) + 3) % 3],
      op = ops[((k % 8) + 8) % 8],
      y = 372 + i * 46;
    c.globalAlpha = 1 - i * 0.12;
    c.fillStyle = u[1];
    c.fillText(u[0].padEnd(6, ' '), 28, y);
    c.fillStyle = op === 'resolve' ? '#ffb454' : '#9fb3c6';
    c.fillText(op === 'resolve' ? 'conflict resolved, rebased onto v' + (k + 400) : `${op.padEnd(7, ' ')} L${((((k * 7) % 17) + 17) % 17) + 1}:${(((k * 13) % 30) + 30) % 30}  v${k + 400}`, 150, y);
  }
  c.globalAlpha = 1;
}
export function exDevspace(ctx) {
  const L = ctx.L,
    Z = ctx.zones.bayD,
    g = exGroup(ctx, 'bayD'),
    b = createBuilder(g),
    A = BAYS.bayD.accent;
  // holo table
  b.cyl(L.brushedDark, 1.55, 0.85, 0, 0.425, -0.6, { seg: 56, r2: 1.35, tile: 1 })
    .cyl(L.blackGloss, 1.36, 0.03, 0, 0.865, -0.6, { seg: 56 })
    .cyl(glow(A, 3.5), 1.37, 0.03, 0, 0.84, -0.6, { seg: 56, open: true });
  // Jetson-style board
  const jb = new THREE.Group();
  jb.position.set(0, 1.5, -0.6);
  jb.rotation.set(0.5, 0.3, 0);
  jb.scale.setScalar(1.35);
  g.add(jb);
  const j = createBuilder(jb);
  j.box(L.pcb, 1.4, 0.04, 1.05, 0, 0, 0).box(L.steel, 0.62, 0.05, 0.62, -0.05, 0.05, -0.08);
  for (let k = 0; k < 13; k++) j.box(L.steel, 0.62, 0.24, 0.022, -0.05, 0.19, -0.38 + k * 0.05);
  j.cyl(L.plasticDark, 0.22, 0.06, -0.05, 0.34, -0.08, { seg: 28 }).cyl(L.steel, 0.07, 0.07, -0.05, 0.345, -0.08, { seg: 16 });
  j.box(L.chrome, 0.2, 0.22, 0.26, 0.58, 0.13, -0.34).box(L.chrome, 0.2, 0.22, 0.26, 0.58, 0.13, -0.04).box(L.steel, 0.24, 0.2, 0.3, 0.56, 0.12, 0.3).box(L.chrome, 0.22, 0.1, 0.2, -0.58, 0.07, 0.36);
  j.box(L.plasticDark, 0.95, 0.09, 0.07, -0.08, 0.065, 0.46);
  for (let k = 0; k < 20; k++) for (const dz of [-0.017, 0.017]) j.box(L.gold, 0.012, 0.09, 0.012, -0.52 + k * 0.046, 0.14, 0.46 + dz, { cast: false });
  for (const [x, z, w, d] of [
    [-0.5, -0.3, 0.16, 0.16],
    [0.25, 0.3, 0.2, 0.12],
    [-0.45, 0.1, 0.1, 0.22],
    [0.3, -0.42, 0.12, 0.1],
  ])
    j.box(L.plasticDark, w, 0.04, d, x, 0.04, z);
  for (const [x, z] of [
    [0.34, 0.08],
    [0.4, 0.08],
    [-0.6, -0.05],
    [0.1, 0.38],
  ])
    j.cyl(L.steel, 0.028, 0.08, x, 0.06, z, { seg: 10 });
  j.geo(glow(0x3ee6b0, 6), new THREE.SphereGeometry(0.016, 8, 6), 0.2, 0.03, -0.46, { cast: false });
  j.finish();
  for (const [x, z] of [
    [-0.55, 0.35],
    [0.55, 0.35],
    [0, -0.45],
  ])
    b.cyl(L.steel, 0.018, 0.5, x * 0.9, 1.12, -0.6 + z * 0.8, { seg: 6 });
  holo(
    ctx,
    g,
    canvasTex(512, 96, (c, w, h) => {
      c.fillStyle = 'rgba(6,10,15,.7)';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#6aa8ff';
      c.font = `600 44px ${FONT_M}`;
      c.textAlign = 'center';
      c.fillText('JETSON NANO · CUDA', w / 2, 62);
    }),
    1.3,
    0.24,
    0,
    1.02,
    0.82,
    0,
    1.4,
  );
  hot(
    ctx,
    'bayD',
    g,
    [2.6, 1.6, 2.4],
    [0, 1.55, -0.6],
    'Run saxpy on the Jetson',
    (t) => {
      TERM_T0 = t;
      return 'Container started. The run is on the left panel.';
    },
    10,
  );
  // three live panels on an arc
  const pan = [
    [drawEditor, 0, 10],
    [drawTerm, -0.62, 8],
    [drawSync, 0.62, 8],
  ];
  for (const [fn, a, fps] of pan) holo(ctx, g, live(Z, 1024, 660, fps, fn), 3.1, 2.0, Math.sin(a) * 5.1, 3.2, -0.6 - Math.cos(a) * 4.3 + 0, a * -1 + 0, 1.35).rotation.y = -a;
  // collaborators
  const av = [];
  USERS.forEach(([, col], i) => {
    const x = (i - 1) * 1.7,
      z = 2.3;
    b.cyl(L.brushedDark, 0.34, 0.05, x, 0.025, z, { seg: 32 });
    b.cyl(glow(col, 3), 0.28, 0.012, x, 0.056, z, { seg: 32, cast: false });
    // faceted: a cursor’s marker over its pad, a lit diamond 26 cm across, as the reference drew it
    av.push(mesh(g, new THREE.OctahedronGeometry(0.13), glow(col, 3.5), x, 1.25, z, { cast: false }));
  });
  // container stack
  [
    [0, 0],
    [1.2, 0],
    [0.6, 0.58],
    [0, 1.16 - 0.58],
    [2.4 - 1.2, 0.58],
  ]
    .slice(0, 3)
    .forEach(([x, y]) => b.box(L.crateBlue, 1.1, 0.55, 0.6, -4.9 + x, 0.29 + y, -1.2));
  b.box(L.crateBlue, 1.1, 0.55, 0.6, -4.3, 0.29 + 1.16, -1.2, { ry: 0.08 });
  const run = mesh(g, new THREE.BoxGeometry(1.16, 0.6, 0.66), new THREE.MeshBasicMaterial({ color: 0x6aa8ff, wireframe: true }), -4.3, 1.45, -1.2, { ry: 0.08 });
  ctx.noAO.push(run);
  holo(
    ctx,
    g,
    canvasTex(640, 150, (c, w, h) => {
      c.fillStyle = 'rgba(6,10,15,.74)';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#6aa8ff';
      c.font = `500 34px ${FONT_M}`;
      c.fillText('docker run --gpus all', 20, 60);
      c.fillStyle = '#9fb3c6';
      c.fillText('CUDA · C++ · Python', 20, 112);
    }),
    1.9,
    0.45,
    -4.3,
    2.3,
    -1.2,
    0.5,
    1.4,
  );
  // trophy
  b.box(L.blackGloss, 0.8, 1.0, 0.8, 4.2, 0.5, -1).box(L.gold, 0.86, 0.05, 0.86, 4.2, 1.02, -1);
  const prof = [
    [0, 0],
    [0.2, 0],
    [0.21, 0.03],
    [0.08, 0.07],
    [0.045, 0.16],
    [0.045, 0.3],
    [0.09, 0.36],
    [0.2, 0.5],
    [0.26, 0.7],
    [0.27, 0.86],
    [0.25, 0.88],
    [0.24, 0.7],
    [0.18, 0.52],
    [0, 0.4],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  b.geo(L.gold, new THREE.LatheGeometry(prof, 48), 4.2, 1.05, -1);
  for (const s of [-1, 1]) b.geo(L.gold, new THREE.TorusGeometry(0.13, 0.02, 10, 24, Math.PI), 4.2 + s * 0.3, 1.75, -1, { rz: (-s * Math.PI) / 2 });
  const tp = canvasTex(512, 256, (c, w, h) => {
    c.fillStyle = '#c79a3c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1a1204';
    c.textAlign = 'center';
    c.font = `700 62px ${FONT_D}`;
    c.fillText('HackBeanpot', w / 2, 96);
    c.font = `700 84px ${FONT_D}`;
    c.fillText('1st Place', w / 2, 186);
    c.font = `500 30px ${FONT_M}`;
    c.fillText('DEVSPACE', w / 2, 232);
  });
  mesh(g, new THREE.PlaneGeometry(0.6, 0.3), new THREE.MeshStandardMaterial({ map: tp, metalness: 0.9, roughness: 0.3 }), 4.2, 0.62, -0.595, { cast: false });
  totem(ctx, g, stop('devspace'), -4.6, 4.7, 0.65);
  b.finish();
  Z.tick.push((t) => {
    av.forEach((m, i) => {
      m.position.y = 1.25 + Math.sin(t * 1.4 + i * 2) * 0.08;
      m.rotation.y = t * 0.8 + i;
    });
    run.material.color
      .setScalar(1)
      .multiply(new THREE.Color(0x6aa8ff))
      .multiplyScalar(1.6 + Math.sin(t * 3) * 0.8);
  });
  ctx.blocks.push([...g.userData.W(0, 0, -0.6), 1.95], [...g.userData.W(-4.5, 0, -1.2), 1.5], [...g.userData.W(4.2, 0, -1), 1.0], [...g.userData.W(-4.6, 0, 4.7), 1.1]);
  Z.rig = rig(
    g,
    [
      { p: [1.5, 6, 3.6], t: [0, 1.2, -0.6], c: 0xe9f2ff, i: 420, a: 0.5, pen: 0.8, d: 14 },
      { p: [3.2, 6, 2.2], t: [4.2, 1.4, -1], c: 0xfff1de, i: 360, a: 0.42, pen: 0.7, d: 12 },
      { p: [-3.2, 6, 2.2], t: [-4.5, 1, -1.2], c: 0xe9f2ff, i: 240, a: 0.5, pen: 0.8, d: 12 },
      { p: [-2.6, 6, 5.6], t: [-4.6, 1.6, 4.7], c: 0xfff1de, i: 150, a: 0.6, pen: 0.8, d: 12 },
    ],
    [
      { p: [0, 3.2, -2.6], c: 0x6aa8ff, i: 26, d: 10 },
      { p: [-3.2, 3, -2], c: 0x3ee6b0, i: 8, d: 7 },
      { p: [3.2, 3, -2], c: 0xff7ad9, i: 8, d: 7 },
      { p: [5.9, 1.2, 4.05], c: 0xffc98a, i: 9, d: 6 },
    ],
  );
}
