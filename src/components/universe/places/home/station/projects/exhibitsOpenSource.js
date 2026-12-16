// Bay B of the Projects station: open source, with its commit graph
// sculpture, its pull request panel and the bay’s lamps. Part of the owner’s
// reference station’s exhibits.js, converted one for one onto the site’s kit.

import * as THREE from 'three';
import { createBuilder, mesh, glow, hot, TAU, clamp, canvasTex, wrapText, FONT_D, FONT_M, seeded } from '../../../../../../lib/three/built/kit';
import { BAYS } from './world';
import { STARS } from './data';
import { exGroup, totem, plinth, standScreen, holo, rig, stop } from './exhibitsKit';

export function exOpenSource(ctx) {
  const L = ctx.L,
    Z = ctx.zones.bayB,
    g = exGroup(ctx, 'bayB'),
    b = createBuilder(g),
    A = BAYS.bayB.accent;
  plinth(b, L, A, 2.3, 0.28, 0, -1);
  b.cyl(L.brushedDark, 0.46, 1.1, 0, 0.83, -1, { seg: 40, r2: 0.34, tile: 1 }).cyl(glow(A, 4), 0.36, 0.03, 0, 1.4, -1, { seg: 40 });
  const starShape = (ro, ri) => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + Math.PI / 2,
        r = i % 2 ? ri : ro;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    return s;
  };
  const sg = new THREE.ExtrudeGeometry(starShape(1.25, 0.52), { depth: 0.26, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 4, curveSegments: 1 });
  sg.translate(0, 0, -0.13);
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc35a, metalness: 1, roughness: 0.14, roughnessMap: ctx.T.micro.orm });
  gold.userData.envI = 1.3;
  const star = mesh(g, sg, gold, 0, 3.15, -1);
  const mini = new THREE.ExtrudeGeometry(starShape(0.13, 0.055), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 1 });
  const N = 29,
    inst = new THREE.InstancedMesh(mini, gold, N),
    R = seeded(77),
    orb = [];
  inst.castShadow = true;
  g.add(inst);
  for (let i = 0; i < N; i++) orb.push([1.9 + R() * 0.9, R() * TAU, 2.1 + R() * 2.2, 0.12 + R() * 0.2, R() * TAU]);
  const d = new THREE.Object3D();
  let burst = -9,
    spin = 0,
    swirl = 0,
    starred = false;
  hot(
    ctx,
    'bayB',
    g,
    [2.9, 2.9, 1.6],
    [0, 3.15, -1],
    () => (starred ? 'Spin the star again' : 'Star the repo'),
    (t) => {
      burst = t;
      const first = !starred;
      starred = true;
      return first ? `Starred. That makes ${STARS} and one.` : null;
    },
    11,
  );
  Z.tick.push((t, dt) => {
    const bk = Math.max(0, 1 - (t - burst) / 2.6),
      be = bk * bk;
    spin += dt * (0.35 + be * 11);
    swirl += dt * be * 2.6;
    star.rotation.y = spin;
    star.position.y = 3.15 + Math.sin(t * 0.8) * 0.06;
    star.scale.setScalar(1 + Math.sin(bk * Math.PI) * 0.16);
    for (let i = 0; i < N; i++) {
      const o = orb[i],
        a = o[1] + t * o[3] + swirl;
      d.position.set(Math.cos(a) * o[0], o[2] + Math.sin(t * 0.7 + o[4]) * 0.12, -1 + Math.sin(a) * o[0]);
      d.rotation.set(0, -a + t * 0.9 + o[4], o[4]);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });
  holo(
    ctx,
    g,
    canvasTex(1024, 300, (c, w, h) => {
      c.fillStyle = 'rgba(6,10,15,.78)';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffc35a';
      c.fillRect(0, 0, w, 6);
      c.font = `700 150px ${FONT_D}`;
      c.fillText(STARS, 40, 170);
      c.font = `500 46px ${FONT_M}`;
      c.fillStyle = '#f2f6fa';
      c.fillText('stars', 430, 120);
      c.fillStyle = '#c6d2de';
      c.fillText('github/awesome-copilot', 430, 176);
      c.fillStyle = '#9fb3c6';
      c.font = `500 34px ${FONT_M}`;
      c.fillText('contribution merged into the official repo', 40, 256);
    }),
    2.5,
    0.73,
    0,
    1.3,
    1.5,
    0,
    1.4,
  );
  // commit graph sculpture
  const gg = new THREE.Group();
  gg.position.set(-4.3, 0, -1.0);
  gg.rotation.y = 0.5;
  g.add(gg);
  const gb = createBuilder(gg);
  gb.cyl(L.brushedDark, 0.7, 0.1, 0, 0.05, 0, { seg: 40 }).cyl(L.chrome, 0.055, 4.5, 0, 2.3, 0, { seg: 16 });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.0, 0),
    new THREE.Vector3(0.75, 1.5, 0),
    new THREE.Vector3(1.15, 2.3, 0),
    new THREE.Vector3(1.0, 3.1, 0),
    new THREE.Vector3(0, 3.75, 0),
  ]);
  gb.geo(L.gold, new THREE.TubeGeometry(curve, 60, 0.045, 12), 0, 0, 0);
  for (const y of [0.5, 1.0, 1.7, 2.5, 3.2, 4.3]) gb.geo(glow(0xdfe9f5, 1.3), new THREE.SphereGeometry(0.11, 20, 12), 0, y, 0, { cast: false });
  for (const u of [0.3, 0.55, 0.8]) {
    const p = curve.getPoint(u);
    gb.geo(glow(A, 1.8), new THREE.SphereGeometry(0.1, 20, 12), p.x, p.y, p.z, { cast: false });
  }
  gb.finish();
  const mergeM = new THREE.MeshBasicMaterial({ color: 0x8957e5 }),
    merge = mesh(gg, new THREE.SphereGeometry(0.2, 24, 16), mergeM, 0, 3.75, 0);
  const pulse = mesh(gg, new THREE.SphereGeometry(0.07, 12, 8), glow(0xffffff, 8), 0, 1, 0);
  Z.tick.push((t) => {
    const u = (t * 0.22) % 1.25,
      k = clamp(u, 0, 1);
    curve.getPoint(k, pulse.position);
    pulse.visible = u < 1;
    const f = u > 1 ? 1 - (u - 1) * 4 : 0;
    mergeM.color.setRGB(0.54 * (2.2 + f * 9), 0.34 * (2.2 + f * 9), 0.9 * (2.2 + f * 9));
    merge.scale.setScalar(1 + f * 0.35);
  });
  holo(
    ctx,
    gg,
    canvasTex(512, 200, (c) => {
      c.fillStyle = '#c6d2de';
      c.font = `500 40px ${FONT_M}`;
      c.fillText('main', 20, 50);
      c.fillStyle = '#ffc35a';
      c.fillText('feature branch', 20, 110);
      c.fillStyle = '#b392f0';
      c.fillText('merge', 20, 170);
    }),
    1.3,
    0.5,
    1.25,
    4.3,
    0,
    0,
    1.5,
  );
  // pull request panel
  standScreen(
    ctx,
    g,
    canvasTex(1024, 748, (c, w, h) => {
      c.fillStyle = '#060a0f';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#8957e5';
      c.fillRect(0, 0, w, 10);
      c.font = `500 30px ${FONT_M}`;
      c.fillStyle = '#9fb3c6';
      c.fillText('github/awesome-copilot  ·  pull request', 40, 76);
      c.fillStyle = '#8957e5';
      c.beginPath();
      c.roundRect(40, 110, 200, 62, 31);
      c.fill();
      c.fillStyle = '#fff';
      c.font = `600 36px ${FONT_D}`;
      c.fillText('Merged', 88, 153);
      c.fillStyle = '#f2f6fa';
      c.font = `700 58px ${FONT_D}`;
      wrapText(c, 'Error-recovery hooks and PyInstaller frozen-build recipes for the Copilot SDK', 40, 250, w - 80, 68);
      const files = [
        ['error-recovery hooks', 42, 3],
        ['PyInstaller frozen-build recipe', 61, 0],
        ['docs', 18, 2],
      ];
      let y = 500;
      for (const [n, a, r] of files) {
        c.fillStyle = '#c6d2de';
        c.font = `500 30px ${FONT_M}`;
        c.fillText(n, 40, y);
        for (let k = 0; k < 10; k++) {
          c.fillStyle = k < Math.round((a / (a + r + 6)) * 10) ? '#3fb950' : k < 9 ? '#f85149' : '#3a4350';
          if (r === 0 && k >= Math.round((a / (a + 6)) * 10)) c.fillStyle = '#3a4350';
          c.fillRect(720 + k * 26, y - 24, 20, 26);
        }
        y += 62;
      }
      c.fillStyle = '#9fb3c6';
      c.font = `500 28px ${FONT_M}`;
      c.fillText('Python  ·  Copilot SDK', 40, 706);
    }),
    2.7,
    1.97,
    4.4,
    2.25,
    -1.3,
    -0.55,
    0x8957e5,
  );
  totem(ctx, g, stop('oss'), 5.2, 4.5, -0.75);
  b.finish();
  ctx.blocks.push([...g.userData.W(0, 0, -1), 2.7], [...g.userData.W(-4.3, 0, -1), 1.3], [...g.userData.W(4.4, 0, -1.3), 1.3], [...g.userData.W(5.2, 0, 4.5), 1.1]);
  Z.rig = rig(
    g,
    [
      { p: [2.6, 6, 4.4], t: [0, 3, -1], c: 0xfff1de, i: 420, a: 0.5, pen: 0.7, d: 16 },
      { p: [-3.2, 6, 2.6], t: [-4.3, 2.2, -1], c: 0xfff1de, i: 260, a: 0.55, pen: 0.8, d: 12 },
      { p: [3.4, 6, 2.4], t: [4.4, 2, -1.3], c: 0xfff1de, i: 240, a: 0.55, pen: 0.8, d: 12 },
      { p: [3, 6, 5.6], t: [5.2, 1.6, 4.5], c: 0xfff1de, i: 160, a: 0.6, pen: 0.8, d: 12 },
    ],
    [
      { p: [-3.8, 3.7, -0.6], c: 0x8957e5, i: 8, d: 6 },
      { p: [0, 5.6, -4], c: 0xdfe9ff, i: 30, d: 12 },
      { p: [-6.0, 3.4, -2.2], c: 0xffc890, i: 46, d: 10 },
      { p: [6.0, 3.4, 1.5], c: 0xffc890, i: 46, d: 10 },
    ],
  );
}
