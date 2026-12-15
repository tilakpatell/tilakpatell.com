// Bay C of the Projects station: GPU checkpoint-restart, with its racks, the
// vault, the floor conduits, the ring overhead, the wall’s flame graph and the
// bay’s lamps. Part of the owner’s reference station’s exhibits.js, converted
// one for one onto the site’s kit.

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, hot, TAU, smooth, canvasTex, FONT_D, FONT_M, seeded } from '../../../../../../lib/three/built/kit';
import { BAYS } from './world';
import { exGroup, live, totem, holo, rig, stop } from './exhibitsKit';

function drawFlame(c, w, h, t) {
  c.fillStyle = '#060a0f';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#3ee6b0';
  c.fillRect(0, 0, w, 8);
  c.font = `500 30px ${FONT_M}`;
  c.fillText('MANA CHECKPOINT OVERHEAD  ·  FLAMEGRAPH', 36, 62);
  const rows = [
    [['main', 0, 1]],
    [
      ['train_step', 0, 0.62],
      ['mana_checkpoint', 0.62, 0.38],
    ],
    [
      ['forward', 0, 0.2],
      ['ncclAllReduce', 0.2, 0.3],
      ['optimizer', 0.5, 0.12],
      ['drain_mpi_messages', 0.62, 0.24],
      ['write_image', 0.86, 0.14],
    ],
    [
      ['cuda_kernel', 0, 0.18],
      ['MPI_Waitall', 0.2, 0.17],
      ['ring_reduce', 0.37, 0.13],
      ['MPI_Iprobe', 0.62, 0.13],
      ['MPI_Recv wrapper', 0.75, 0.11],
      ['memcpy', 0.86, 0.1],
    ],
    [
      ['p2p_progress', 0.2, 0.12],
      ['ucx_poll', 0.32, 0.05],
      ['lower-half switch', 0.62, 0.1],
      ['lower-half switch', 0.75, 0.09],
    ],
    [
      ['shm_copy', 0.2, 0.07],
      ['fs-register swap', 0.62, 0.08],
      ['fs-register swap', 0.75, 0.07],
    ],
  ];
  const hot = Math.floor(t / 2.2) % 3,
    x0 = 36,
    bw = w - 72,
    y0 = h - 66,
    rh = 62,
    R = seeded(5);
  rows.forEach((row, d) =>
    row.forEach(([n, a, f]) => {
      const isHot = /drain|Iprobe|Recv|lower|fs-reg|checkpoint/.test(n),
        hue = 12 + R() * 36,
        lit = isHot && hot !== 2;
      c.fillStyle = lit ? `hsl(${hue * 0.4},95%,${56 + (hot ? 6 : 0)}%)` : `hsl(${hue},${isHot ? 85 : 62}%,${isHot ? 50 : 40}%)`;
      const x = x0 + a * bw,
        y = y0 - d * rh,
        ww = f * bw - 3;
      c.fillRect(x, y - rh + 4, ww, rh - 4);
      c.fillStyle = '#120a04';
      c.font = `500 22px ${FONT_M}`;
      c.save();
      c.beginPath();
      c.rect(x, y - rh, ww - 6, rh);
      c.clip();
      c.fillText(n, x + 8, y - 22);
      c.restore();
    }),
  );
  c.fillStyle = '#c6d2de';
  c.font = `500 24px ${FONT_M}`;
  c.fillText('hot path: draining in-flight MPI messages before the image is written', 36, 112);
}
function rackFront(i) {
  const draw = (emis) =>
    canvasTex(512, 768, (c, w, h) => {
      c.fillStyle = emis ? '#000' : '#17191d';
      c.fillRect(0, 0, w, h);
      for (let k = 0; k < 4; k++) {
        const y = 20 + k * 186;
        if (!emis) {
          c.fillStyle = '#23262b';
          c.fillRect(18, y, w - 36, 168);
          c.strokeStyle = '#0a0b0d';
          c.lineWidth = 4;
          c.strokeRect(18, y, w - 36, 168);
          c.fillStyle = '#0c0d0f';
          for (let yy = y + 16; yy < y + 152; yy += 12)
            for (let xx = 150 + ((yy / 12) % 2) * 7; xx < w - 110; xx += 14) {
              c.beginPath();
              c.arc(xx, yy, 4, 0, 7);
              c.fill();
            }
          c.fillStyle = '#3c4047';
          c.fillRect(30, y + 26, 16, 116);
          c.fillRect(w - 46, y + 26, 16, 116);
          c.fillStyle = '#9aa1a9';
          c.font = `600 26px ${FONT_M}`;
          c.fillText(`GPU ${i * 4 + k}`, 58, y + 46);
          c.fillStyle = '#5d646c';
          c.font = `500 18px ${FONT_M}`;
          c.fillText(`rank ${i * 4 + k}`, 58, y + 72);
        } else {
          c.fillStyle = '#3ee6b0';
          for (let n = 0; n < 4; n++) c.fillRect(60 + n * 20, y + 124, 12, 12);
          c.fillStyle = '#6fd6ff';
          c.fillRect(w - 100, y + 30, 40, 8);
        }
      }
    });
  return [draw(false), draw(true)];
}
export function exGPU(ctx) {
  const L = ctx.L,
    Z = ctx.zones.bayC,
    g = exGroup(ctx, 'bayC'),
    b = createBuilder(g),
    A = BAYS.bayC.accent;
  Z.dynShadow = false;
  const racks = [],
    RP = [];
  for (const s of [-1, 1]) for (const z of [-4.0, -0.9, 2.2]) RP.push([s * 5.4, z, s]);
  RP.forEach(([x, z, s], i) => {
    b.box(L.blackMetal, 1.15, 2.5, 1.7, x, 1.25, z).box(L.brushedDark, 1.25, 0.08, 1.8, x, 2.54, z).box(L.brushedDark, 1.25, 0.1, 1.8, x, 0.05, z);
    const [col, em] = rackFront(i),
      fm = new THREE.MeshStandardMaterial({ map: col, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 3, roughness: 0.45, metalness: 0.6 });
    mesh(g, new THREE.PlaneGeometry(1.6, 2.36), fm, x - s * 0.581, 1.26, z, { ry: (-s * Math.PI) / 2, cast: false });
    const lm = new THREE.MeshBasicMaterial({ color: 0x3ee6b0 });
    mesh(g, new THREE.BoxGeometry(0.04, 2.3, 0.05), lm, x - s * 0.59, 1.26, z - 0.83);
    mesh(g, new THREE.BoxGeometry(0.04, 2.3, 0.05), lm, x - s * 0.59, 1.26, z + 0.83);
    mesh(g, new THREE.BoxGeometry(0.06, 0.05, 1.7), lm, x - s * 0.59, 2.47, z);
    racks.push({ lm, fm, x, z, s });
    // cable tray up
    b.box(L.hull, 0.3, 3.3, 0.3, x + s * 0.2, 4.15, z);
  });
  for (const s of [-1, 1]) b.box(L.hull, 0.5, 0.12, 9.6, s * 5.6, 5.75, -0.9);
  // vault
  b.cyl(L.brushedDark, 1.15, 0.5, 0, 0.25, -0.9, { seg: 48, tile: 1 }).cyl(glow(A, 3), 1.16, 0.04, 0, 0.4, -0.9, { seg: 48, open: true });
  b.cyl(L.brushedDark, 1.0, 0.34, 0, 3.72, -0.9, { seg: 48, tile: 1 }).cyl(L.chrome, 0.06, 3.1, 0, 2.05, -0.9, { seg: 12 });
  for (let k = 0; k < 3; k++) b.cyl(L.steel, 0.035, 3.1, Math.cos(k * 2.094) * 0.88, 2.05, -0.9 + Math.sin(k * 2.094) * 0.88, { seg: 8 });
  const tube = mesh(g, new THREE.CylinderGeometry(0.82, 0.82, 3.1, 48, 1, true), L.glass, 0, 2.05, -0.9, { cast: false, recv: false });
  ctx.noAO.push(tube);
  const discs = [];
  for (let k = 0; k < 10; k++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x0a2a22 });
    discs.push(m);
    mesh(g, new THREE.CylinderGeometry(0.56, 0.56, 0.15, 40), m, 0, 0.72 + k * 0.29, -0.9, { cast: false });
  }
  // floor conduits + pulses
  const pulses = [];
  RP.forEach(([x, z, s]) => {
    const x1 = x - s * 0.7,
      dx = -x1,
      dz = -0.9 - z,
      len = Math.hypot(dx, dz),
      ang = Math.atan2(dx, dz);
    b.box(glow(A, 0.7), 0.07, 0.016, len - 1.2, x1 + dx * 0.5 - Math.sin(ang) * 0.0, 0.012, z + dz * 0.5, { ry: ang, cast: false });
    const p = mesh(g, new THREE.BoxGeometry(0.1, 0.03, 0.5), glow(0xeafff8, 7), 0, 0.03, 0, { ry: ang });
    pulses.push({ p, x1, z, dx, dz, len });
  });
  // NCCL ring overhead
  b.geo(L.blackMetal, new THREE.TorusGeometry(4.6, 0.06, 8, 96), 0, 5.2, -0.9, { rx: Math.PI / 2 });
  b.geo(glow(A, 1.2), new THREE.TorusGeometry(4.6, 0.02, 6, 96), 0, 5.12, -0.9, { rx: Math.PI / 2, cast: false });
  const ringP = [];
  for (let k = 0; k < 6; k++) {
    const a = (k * TAU) / 6 + 0.52;
    b.geo(L.chrome, new THREE.SphereGeometry(0.16, 20, 12), Math.cos(a) * 4.6, 5.2, -0.9 + Math.sin(a) * 4.6);
    b.cyl(L.steel, 0.02, 1.3, Math.cos(a) * 4.6, 5.85, -0.9 + Math.sin(a) * 4.6, { seg: 6 });
  }
  for (let k = 0; k < 3; k++) ringP.push(mesh(g, new THREE.SphereGeometry(0.09, 12, 8), glow(0xeafff8, 8), 0, 5.12, 0));
  // wall flamegraph + status
  const fl = live(Z, 1536, 640, 3, drawFlame);
  const fs = mesh(g, new THREE.PlaneGeometry(7.2, 3), screenMat(fl, 1.2, { transparent: false, side: THREE.FrontSide }), 0, 3.3, -6.58);
  fs.material.depthWrite = true;
  b.box(L.blackMetal, 7.4, 3.2, 0.08, 0, 3.3, -6.66);
  let phaseTxt = '';
  const st = live(Z, 1024, 200, 4, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(6,10,15,.8)';
    c.fillRect(0, 0, w, h);
    const col = /FAULT/.test(phaseTxt) ? '#ff5a4a' : /RESTART/.test(phaseTxt) ? '#ffb454' : '#3ee6b0';
    c.fillStyle = col;
    c.fillRect(0, 0, 14, h);
    c.font = `700 84px ${FONT_D}`;
    c.fillText(phaseTxt.split('|')[0] || '', 44, 96);
    c.fillStyle = '#c6d2de';
    c.font = `500 36px ${FONT_M}`;
    c.fillText(phaseTxt.split('|')[1] || '', 46, 158);
  });
  holo(ctx, g, st, 3.2, 0.625, 0, 4.55, -0.9, 0, 1.5);
  totem(ctx, g, stop('gpu'), -3.3, 4.9, 0.5);
  b.finish();
  // state machine: train -> checkpoint -> train -> fault -> restart
  const C = new THREE.Color(),
    teal = new THREE.Color(0x3ee6b0),
    white = new THREE.Color(0xdffcff),
    red = new THREE.Color(0xff3524),
    amber = new THREE.Color(0xffa530);
  const CYC = 20;
  let saved = 0,
    tOff = 0,
    forceBad = -1,
    forceCyc = -1;
  const jump = (t, to) => {
    const T = (t + tOff) % CYC;
    tOff += (to - T + CYC) % CYC;
    return Math.floor((t + tOff) / CYC);
  };
  RP.forEach(([x, z], i) =>
    hot(
      ctx,
      'bayC',
      g,
      [1.5, 2.7, 1.9],
      [x, 1.3, z],
      `Pull the plug on GPU node ${i + 1}`,
      (t) => {
        forceCyc = jump(t, 12.5);
        forceBad = i;
        return `Node ${i + 1} is gone mid-collective. Watch the vault restore it.`;
      },
      10,
    ),
  );
  hot(
    ctx,
    'bayC',
    g,
    [2.3, 3.9, 2.3],
    [0, 2.0, -0.9],
    'Checkpoint now',
    (t) => {
      jump(t, 6);
      return 'Draining collectives and saving GPU state.';
    },
    10,
  );
  Z.tick.push((t0) => {
    const t = t0 + tOff,
      T = t % CYC,
      cyc = Math.floor(t / CYC),
      bad = forceBad >= 0 && cyc === forceCyc ? forceBad : (cyc * 5 + 2) % 6;
    let ph, k;
    if (T < 6) {
      ph = 'TRAINING|NCCL allreduce across 6 ranks';
      k = 0;
    } else if (T < 9) {
      ph = 'CHECKPOINT|draining collectives, saving GPU state';
      k = 1;
    } else if (T < 12.5) {
      ph = 'TRAINING|NCCL allreduce across 6 ranks';
      k = 0;
    } else if (T < 15) {
      ph = `NODE FAULT|rank ${bad * 4} lost mid-collective`;
      k = 2;
    } else if (T < 18.5) {
      ph = 'RESTART|restoring from the last checkpoint';
      k = 3;
    } else {
      ph = 'TRAINING|job resumed, no work lost';
      k = 0;
    }
    phaseTxt = ph;
    if (T < 6) saved = 0;
    if (k === 1) saved = Math.max(saved, (T - 6) / 3);
    if (T >= 9) saved = 1;
    racks.forEach((r, i) => {
      const fl2 = 0.75 + 0.25 * Math.sin(t * 9 + i * 2.1) * Math.sin(t * 3.3 + i);
      if (k === 1) C.copy(white).multiplyScalar(2.6);
      else if (i === bad && k === 2) C.copy(red).multiplyScalar(T < 13.6 ? (Math.sin(t * 22) > 0 ? 5 : 0.4) : 0.12);
      else if (i === bad && k === 3) C.copy(amber).multiplyScalar(1 + 2 * smooth(15, 18.5, T));
      else C.copy(teal).multiplyScalar(2.3 * fl2);
      r.lm.color.copy(C);
      r.fm.emissiveIntensity = i === bad && k === 2 && T > 13.6 ? 0.05 : 3;
    });
    discs.forEach((m, i) => {
      const on = saved * 10 > i;
      const glowK = on ? (k === 3 ? 2.2 + Math.sin(t * 8 - i) * 1.2 : 2.0) : 0.12;
      m.color.setRGB(0.24 * glowK, 0.9 * glowK, 0.7 * glowK);
    });
    pulses.forEach((o, i) => {
      const act = k === 1 || (k === 3 && i === bad);
      o.p.visible = act;
      if (!act) return;
      let u = (t * 1.3 + i * 0.17) % 1;
      if (k === 3) u = 1 - u;
      const f = (0.6 + u * (o.len - 1.8)) / o.len;
      o.p.position.set(o.x1 + o.dx * f, 0.03, o.z + o.dz * f);
    });
    ringP.forEach((p, i) => {
      p.visible = k === 0;
      const a = t * 2.2 + (i * TAU) / 3;
      p.position.set(Math.cos(a) * 4.6, 5.12, -0.9 + Math.sin(a) * 4.6);
    });
  });
  ctx.blocks.push([...g.userData.W(0, 0, -0.9), 1.6], [...g.userData.W(-3.3, 0, 4.9), 1.1]);
  for (const [x, z] of RP) ctx.blocks.push([...g.userData.W(x, 0, z), 1.15]);
  Z.rig = rig(
    g,
    [
      { p: [0, 6, 4.2], t: [0, 1.6, -0.9], c: 0xdff3ff, i: 380, a: 0.62, pen: 0.8, d: 14 },
      { p: [-2.2, 6, -0.9], t: [-5.4, 1.2, -0.9], c: 0xcfeaff, i: 260, a: 0.85, pen: 0.8, d: 12 },
      { p: [2.2, 6, -0.9], t: [5.4, 1.2, -0.9], c: 0xcfeaff, i: 260, a: 0.85, pen: 0.8, d: 12 },
      { p: [-1.5, 6, 5.6], t: [-3.3, 1.6, 4.9], c: 0xfff1de, i: 150, a: 0.6, pen: 0.8, d: 12 },
    ],
    [
      { p: [0, 2.2, -0.9], c: 0x3ee6b0, i: 22, d: 9 },
      { p: [-6.3, 4.4, -0.4], c: 0xc4e4ff, i: 44, d: 11 },
      { p: [6.3, 4.4, -0.4], c: 0xc4e4ff, i: 44, d: 11 },
      { p: [0, 3.6, -5.2], c: 0xd8ecff, i: 26, d: 9 },
    ],
  );
}
