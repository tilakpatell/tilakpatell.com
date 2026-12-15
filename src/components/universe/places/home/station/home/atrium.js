// The Home station’s atrium under its dome, and the orrery hung in it: his
// runner’s stations/home.js (buildAtrium, buildOrrery), converted onto the
// site’s kit, his numbers kept. Each panel names the site’s words it shows
// (`slot`, places/homeWords.js), so E at it opens the dock’s card; the
// course console is the dock’s thing to do there (../../home.js’s todo,
// homeSheets.jsx’s Course).
//
//   buildAtrium(ctx, M)

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, hot, canvasTex, paintDecal, FONT_D, FONT_M, seeded, TAU, S, P } from '../../../../../../lib/three/built/kit';
import { ACC, ACCH, AB, DOME, ORR, CONSOLE, POSTCARD_AT, SHELLS } from './plan';
import { EDUCATION, FOCUS, PAGES, PROFILE, WORLDS } from './data';
import { postcard, wallPanel } from './surfaces';

const { room, nameSign, decal, spot, point, T: WT } = S;
const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);

export function buildAtrium(ctx, M) {
  const { L, zones } = ctx,
    Z = zones.atrium,
    PM = P.mats(ctx),
    b = createBuilder(Z.group),
    R = seeded(52),
    H = AB.h;
  room(ctx, Z, M.atrium, AB, { open: SHELLS.atrium.open, ceil: false, roof: false, skirt: L.brass, frame: L.brass });
  // the soffit, with the dome let into it
  const sh = new THREE.Shape();
  sh.moveTo(AB.x0 - WT, -(AB.z0 - WT));
  sh.lineTo(AB.x1 + WT, -(AB.z0 - WT));
  sh.lineTo(AB.x1 + WT, -(AB.z1 + WT));
  sh.lineTo(AB.x0 - WT, -(AB.z1 + WT));
  sh.closePath();
  const hp = new THREE.Path();
  hp.absarc(DOME.x, -DOME.z, DOME.a, 0, TAU, true);
  sh.holes.push(hp);
  const cg = new THREE.ExtrudeGeometry(sh, { depth: WT, bevelEnabled: false, curveSegments: 72 });
  cg.rotateX(-Math.PI / 2);
  b.geo(M.atrium.ceil, cg, 0, H, 0);
  const DR = (DOME.a ** 2 + DOME.rise ** 2) / (2 * DOME.rise),
    yc = H + DOME.rise - DR,
    th = Math.asin(DOME.a / DR);
  const dg = new THREE.SphereGeometry(DR, 72, 18, 0, TAU, 0, th),
    uv = dg.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 12, uv.getY(i) * 3);
  mesh(Z.group, dg, M.dome, DOME.x, yc, DOME.z, { cast: false });
  for (let k = 0; k < 12; k++) b.geo(L.brass, new THREE.TorusGeometry(DR - 0.04, 0.06, 8, 24, th).rotateZ(Math.PI / 2 - th), DOME.x, yc, DOME.z, { ry: (k * TAU) / 12, cast: false });
  b.geo(L.brass, new THREE.TorusGeometry(DOME.a, 0.16, 12, 96), DOME.x, H, DOME.z, { rx: Math.PI / 2, cast: false }).geo(glow(0xffd9a0, 4.5), new THREE.TorusGeometry(DOME.a - 0.08, 0.05, 6, 96), DOME.x, H + 0.2, DOME.z, { rx: Math.PI / 2, cast: false });
  b.cyl(glow(0xffc98a, 6), 1.1, 0.04, DOME.x, H + DOME.rise - 0.09, DOME.z, { seg: 40, cast: false }).geo(L.brass, new THREE.TorusGeometry(1.14, 0.07, 8, 48), DOME.x, H + DOME.rise - 0.1, DOME.z, { rx: Math.PI / 2, cast: false });
  // travertine columns down both long walls, lights in the soffit
  for (const x of [-21.4, -12, -5.4, 5.4, 12, 21.4]) for (const z of [AB.z0 + 0.95, AB.z1 - 0.95]) P.column(ctx, b, x, z, H, { r: 0.36, shaft: M.stone });
  for (let x = -21; x <= 21; x += 6)
    for (const z of [12.6, 24.2])
      if (Math.hypot(x - DOME.x, z - DOME.z) > DOME.a + 0.6) b.cyl(L.brass, 0.2, 0.03, x, H - 0.015, z, { seg: 20, cast: false }).cyl(glow(0xffe6c2, 5), 0.14, 0.012, x, H - 0.034, z, { seg: 20, cast: false });
  // ring lights over the two lounges
  for (const x of [-11, 11]) {
    b.geo(L.brass, new THREE.TorusGeometry(2, 0.06, 10, 72), x, 6.3, 18.4, { rx: Math.PI / 2 }).geo(glow(0xffd9a0, 5), new THREE.TorusGeometry(2, 0.026, 6, 72), x, 6.236, 18.4, { rx: Math.PI / 2, cast: false });
    for (let k = 0; k < 4; k++) b.cyl(L.blackMetal, 0.008, H - 6.3, x + Math.cos((k * TAU) / 4 + 0.78) * 2, (H + 6.3) / 2, 18.4 + Math.sin((k * TAU) / 4 + 0.78) * 2, { seg: 6, cast: false });
  }
  // palms by every door, signs over the wings
  for (const [x, z] of [
    [-23.1, 14.4],
    [-23.1, 20.4],
    [23.1, 14.4],
    [23.1, 20.4],
    [-3.2, 11.2],
    [3.2, 11.2],
    [-3.7, 25.6],
    [3.7, 25.6],
    [14, 25.6],
    [20, 25.6],
  ])
    P.plant(ctx, Z, x, z, { kind: 'palm', trunk: 1.5 + R() * 0.5, r: 0.36, h: 0.56, pot: L.brass, seed: (x * 7 + z) | 0 });
  nameSign(ctx, Z, AB.x0 + 0.07, 4.9, 17.4, Math.PI / 2, 4.6, 1.05, 'The cantina', 'Off the clock', '#ffae5c');
  nameSign(ctx, Z, AB.x1 - 0.07, 4.9, 17.4, -Math.PI / 2, 4.6, 1.05, 'The garden', 'Languages, tools and platforms', '#b9e28a');
  nameSign(ctx, Z, 17, 4.7, AB.z1 - 0.07, Math.PI, 5.6, 1.05, 'The observation gallery', 'The worlds, out of the windows', '#9fd0ff');
  nameSign(ctx, Z, 0, 5.4, AB.z1 - 0.07, Math.PI, 5.2, 1.05, 'The Home screen', 'Straight ahead', ACCH);
  // west lounge: the holotable between two sofas
  P.rug(ctx, Z, M.carpetRug, -11, 18.4, 6.4, 6.6);
  P.sofa(ctx, Z, -11, 15.9, 0, { w: 2.8, mat: PM.cream, pillow: PM.navy });
  P.sofa(ctx, Z, -11, 20.9, Math.PI, { w: 2.8, mat: PM.cream, pillow: PM.navy });
  const hg = P.grp(Z.group, -11, 0, 18.4),
    hb = createBuilder(hg);
  hb.geo(
    L.walnut,
    lathe(
      [
        [0.5, 0],
        [0.56, 0.04],
        [0.56, 0.1],
        [0.44, 0.16],
        [0.4, 0.6],
        [0.95, 0.7],
        [0.98, 0.76],
      ],
      40,
    ),
  )
    .cyl(L.blackGloss, 0.98, 0.03, 0, 0.775, 0, { seg: 48 })
    .geo(L.brass, new THREE.TorusGeometry(0.98, 0.022, 8, 64), 0, 0.78, 0, { rx: Math.PI / 2 });
  hb.geo(glow(ACC, 4), new THREE.TorusGeometry(0.6, 0.012, 6, 64), 0, 0.795, 0, { rx: Math.PI / 2, cast: false });
  hb.finish();
  ctx.blocks.push([-11, 0, 18.4, 1.15]);
  const cone = mesh(
    hg,
    new THREE.CylinderGeometry(0.85, 0.5, 1.5, 40, 1, true),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(ACC).multiplyScalar(0.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    0,
    1.55,
    0,
  );
  ctx.noAO.push(cone);
  const holoT = canvasTex(1024, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,210,122,.07)';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = ACCH;
    c.lineWidth = 4;
    c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = ACCH;
    c.font = `500 34px ${FONT_M}`;
    c.fillText('HOME STATION · THE CONCOURSE', 54, 96);
    c.fillStyle = '#fff6e0';
    c.font = `700 150px ${FONT_D}`;
    c.fillText(PROFILE.name, 50, 268);
    c.fillStyle = ACCH;
    c.font = `600 46px ${FONT_D}`;
    c.fillText(PROFILE.identity, 54, 356);
    c.fillStyle = '#e8dcc0';
    c.font = `500 30px ${FONT_M}`;
    c.fillText(`${EDUCATION.degree} · ${EDUCATION.school} · ${EDUCATION.grad}`, 54, 432);
  });
  const holo = P.grp(hg, 0, 1.75, 0);
  for (const ry of [0, Math.PI]) {
    const m = mesh(holo, new THREE.PlaneGeometry(2.3, 1.15), screenMat(holoT, 1.5, { additive: true, side: THREE.FrontSide }), 0, 0, ry ? -0.01 : 0.01, { ry });
    ctx.noAO.push(m);
  }
  Z.tick.push((t) => {
    holo.rotation.y = Math.sin(t * 0.25) * 0.5 + Math.PI / 2;
    holo.position.y = 1.75 + Math.sin(t * 0.9) * 0.03;
  });
  // east lounge: four chairs round a table, a postcard on it
  P.rug(ctx, Z, M.wineRug, 11, 18.4, 6.2, 6.2);
  for (const [dx, dz, ry] of [
    [-1.9, 0, Math.PI / 2],
    [1.9, 0, -Math.PI / 2],
    [0, -1.9, 0],
    [0, 1.9, Math.PI],
  ])
    P.armchair(ctx, Z, 11 + dx, 18.4 + dz, ry, { mat: PM.tan });
  P.roundTable(ctx, Z, 11, 18.4, { r: 0.62, h: 0.46, top: M.slate });
  {
    const tb = createBuilder(Z.group);
    P.books(ctx, tb, R, 11.22, 0.46, 18.2, 3);
    P.urn(tb, L.brass, 10.78, 0.46, 18.62, 0.5);
    tb.finish();
  }
  postcard(ctx, Z, 0, ...POSTCARD_AT[0]);
  for (const [x, z] of [
    [-14.2, 18.4],
    [14.2, 15.6],
  ])
    P.floorLamp(ctx, Z, x, z);
  b.finish();
  buildOrrery(ctx);
  // the walls: who, now, the home system; study and focus opposite
  const mono = canvasTex(760, 1024, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#141a24');
    g.addColorStop(1, '#07090c');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = ACCH;
    c.fillRect(0, 0, w, 10);
    c.strokeStyle = ACCH;
    c.lineWidth = 6;
    c.beginPath();
    c.arc(w / 2, 330, 200, 0, 7);
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    c.arc(w / 2, 330, 226, 0, 7);
    c.stroke();
    for (let k = 0; k < 6; k++) {
      const a = (k * TAU) / 6 - 0.5;
      c.fillStyle = PAGES[k].accent;
      c.beginPath();
      c.arc(w / 2 + Math.cos(a) * 226, 330 + Math.sin(a) * 226, 11, 0, 7);
      c.fill();
    }
    c.fillStyle = '#fff6e0';
    c.textAlign = 'center';
    c.font = `700 210px ${FONT_D}`;
    c.fillText(PROFILE.name.split(' ').map((n) => n[0]).join(''), w / 2, 404);
    c.font = `700 84px ${FONT_D}`;
    c.fillText(PROFILE.name, w / 2, 700);
    // (who, on two lines where it has two halves, as his card set it)
    const [first, second] = PROFILE.identity.split(' & ');
    c.fillStyle = ACCH;
    c.font = `600 33px ${FONT_D}`;
    c.fillText(first, w / 2, 772);
    if (second) c.fillText(`& ${second}`, w / 2, 816);
    c.fillStyle = '#aab4c0';
    c.font = `500 24px ${FONT_M}`;
    c.fillText(PROFILE.links.map((l) => l[0].toUpperCase()).join(' · '), w / 2, 930);
  });
  wallPanel(ctx, 'portrait', { title: PROFILE.name, accent: ACCH }, { tex: mono, res: 760, range: 10 });
  wallPanel(ctx, 'about', { kicker: 'About', title: 'Now', accent: ACCH, lines: [PROFILE.lead], bullets: false, body: 0.056 });
  wallPanel(ctx, 'orrery', {
    kicker: 'The orrery overhead',
    title: 'The home system',
    accent: ACCH,
    bullets: false,
    body: 0.054,
    lines: [`${PAGES.map((p) => p.label).join(' · ')}: the site’s ${PAGES.length} pages, ${PAGES.length} stations on one ring round the sun.`],
    foot: 'Going round as they do on the map',
  });
  wallPanel(ctx, 'study', { kicker: `${EDUCATION.where} · ${EDUCATION.gpa}`, title: EDUCATION.school, sub: `${EDUCATION.degree} · ${EDUCATION.grad}`, accent: '#e0584f', bullets: false, body: 0.05, lines: [EDUCATION.coursework.join(' · ')] });
  wallPanel(ctx, 'focus', { kicker: 'Focus', title: 'What I work on', accent: ACCH, lines: FOCUS.map((f) => f.title), body: 0.062 });
  // a chart of the home system on the east end of the north wall
  const chart = canvasTex(760, 1024, (c, w, h) => {
    c.fillStyle = '#080b10';
    c.fillRect(0, 0, w, h);
    const Rr = seeded(8);
    for (let k = 0; k < 500; k++) {
      c.fillStyle = `rgba(255,${(220 + Rr() * 35) | 0},${(180 + Rr() * 70) | 0},${Rr() * 0.7})`;
      c.fillRect(Rr() * w, Rr() * h, 1.6, 1.6);
    }
    c.translate(w / 2, 470);
    c.fillStyle = '#ffb45e';
    c.beginPath();
    c.arc(0, 0, 30, 0, 7);
    c.fill();
    c.strokeStyle = 'rgba(201,162,74,.9)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.ellipse(0, 0, 150, 150 * 0.5, -0.2, 0, 7);
    c.stroke();
    PAGES.forEach((p, k) => {
      const a = (k * TAU) / 6 + 0.4,
        x = Math.cos(a) * 150,
        y = Math.sin(a) * 75;
      c.save();
      c.rotate(-0.2);
      c.fillStyle = p.accent;
      c.beginPath();
      c.arc(x, y, 9, 0, 7);
      c.fill();
      c.restore();
    });
    WORLDS.forEach((wd, k) => {
      const r = 190 + k * 14;
      c.strokeStyle = 'rgba(201,162,74,.28)';
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(0, 0, r, r * 0.5, -0.2, 0, 7);
      c.stroke();
      const a = k * 2.4;
      c.save();
      c.rotate(-0.2);
      c.fillStyle = wd[2];
      c.beginPath();
      c.arc(Math.cos(a) * r, Math.sin(a) * r * 0.5, 5, 0, 7);
      c.fill();
      c.restore();
    });
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = ACCH;
    c.fillRect(0, 0, w, 10);
    c.font = `500 24px ${FONT_M}`;
    c.fillText('CHART', 44, 70);
    c.fillStyle = '#fff6e0';
    c.font = `700 62px ${FONT_D}`;
    c.fillText('The home system', 42, 140);
    c.font = `500 24px ${FONT_M}`;
    c.fillStyle = '#aab4c0';
    c.fillText(`${PAGES.length} STATIONS · ${WORLDS.length} WORLDS BEYOND`, 44, h - 50);
  });
  wallPanel(ctx, 'chart', { title: 'Chart of the home system', accent: ACCH }, { tex: chart, res: 760, range: 10 });
  // the course console, turned to the orrery (E at it is the dock’s spot, the things to do’s: its sheet the Course)
  P.consoleStand(ctx, Z, CONSOLE[0], CONSOLE[1], CONSOLE[2], ACCH, 'SET A COURSE', 'the console by the orrery', 'Set a course', () => {}, { body: L.brass, use: 'course' });
  Z.rig = {
    spots: [
      spot([0, H + DOME.rise - 0.4, DOME.z], [0, 0, DOME.z], 1700, { c: 0xffc98a, a: 0.62, pen: 0.5, d: 15 }),
      spot([-11, 8.2, 18.4], [-11, 0, 18.4], 760, { a: 0.62, d: 11 }),
      spot([11, 8.2, 18.4], [11, 0, 18.4], 760, { a: 0.62, d: 11 }),
      spot([-13.6, 7.6, 15.2], [-16.5, 3.2, AB.z0], 520, { c: 0xffe2bd, a: 0.6, d: 11 }),
    ],
    points: [point([0, ORR.y, DOME.z], 110, { c: 0xffb45e, d: 15 }), point([-11, 5.6, 18.4], 60, { c: 0xffd9a0, d: 12 }), point([11, 5.6, 18.4], 60, { c: 0xffd9a0, d: 12 }), point([0, H + 1.4, DOME.z], 90, { c: 0xffd9a0, d: 11 })],
  };
}

/** The orrery under the dome: the home sun, three armillary rings, six station pods on one ring, the worlds on rings beyond. */
function buildOrrery(ctx) {
  const { L, zones } = ctx,
    Z = zones.atrium,
    g = P.grp(Z.group, DOME.x, ORR.y, DOME.z),
    top = AB.h + DOME.rise - 0.1 - ORR.y,
    fx = createBuilder(g);
  mesh(g, new THREE.SphereGeometry(ORR.sun, 40, 24), glow(0xffb45e, 5), 0, 0, 0, { cast: false });
  fx.cyl(L.brass, 0.03, top - ORR.sun, 0, (top + ORR.sun) / 2, 0, { seg: 10 })
    .geo(L.brass, new THREE.TorusGeometry(0.5, 0.035, 8, 48), 0, ORR.sun + 0.3, 0, { rx: Math.PI / 2 })
    .geo(L.brass, new THREE.TorusGeometry(0.42, 0.02, 8, 48), 0, ORR.sun + 0.42, 0, { rx: Math.PI / 2 });
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8;
    fx.geo(L.brass, new THREE.ConeGeometry(0.05, 0.3, 12), Math.cos(a) * 0.46, ORR.sun + 0.5, Math.sin(a) * 0.46);
    fx.cyl(L.brass, 0.012, 0.5, Math.cos(a) * 0.25, ORR.sun + 0.36, Math.sin(a) * 0.25, { rz: Math.PI / 2 - 0.5, ry: -a, seg: 6 });
  }
  fx.finish();
  const arms = [1.2, 1.5, 1.8].map((r, i) => {
    const h = P.grp(g, 0, 0, 0);
    h.rotation.set(0.5 + i * 0.7, i * 1.1, 0.3 * i);
    mesh(h, new THREE.TorusGeometry(r, 0.03, 10, 96), L.brass);
    mesh(h, new THREE.TorusGeometry(r, 0.012, 6, 96), L.gold, 0, 0, 0, { rx: 0 }).scale.set(1.02, 1.02, 3.2);
    return h;
  });
  // the six stations on one ring
  const ring = P.grp(g, 0, 0, 0),
    rb = createBuilder(ring);
  rb.geo(L.brass, new THREE.TorusGeometry(ORR.ring, 0.022, 8, 128), 0, 0, 0, { rx: Math.PI / 2 });
  PAGES.forEach((pg, i) => {
    const a = (i * TAU) / 6 + 0.4,
      x = Math.cos(a) * ORR.ring,
      z = Math.sin(a) * ORR.ring,
      col = new THREE.Color(pg.accent);
    rb.cyl(L.brass, 0.008, ORR.ring - 0.9, (Math.cos(a) * (ORR.ring + 0.9)) / 2, 0, (Math.sin(a) * (ORR.ring + 0.9)) / 2, { rz: Math.PI / 2, ry: -a, seg: 6 });
    rb.cyl(L.pWhite, 0.1, 0.34, x, 0, z, { rx: Math.PI / 2, ry: -a, seg: 20 }).geo(glow(col.getHex(), 4), new THREE.TorusGeometry(0.104, 0.016, 6, 24), x, 0, z, { ry: -a + Math.PI / 2, cast: false });
    for (const s of [-1, 1]) rb.box(L.solar, 0.3, 0.012, 0.16, x + Math.cos(a) * s * 0.28, 0, z + Math.sin(a) * s * 0.28, { ry: -a });
    rb.geo(glow(col.getHex(), 6), new THREE.SphereGeometry(0.03, 16, 12), x, 0.13, z, { cast: false });
  });
  rb.cyl(L.brass, 0.9, 0.03, 0, 0, 0, { seg: 40, open: true });
  rb.finish();
  // the worlds beyond, each on a ring of its own
  const worlds = WORLDS.map((w, i) => {
    const r = ORR.ring + 0.55 + i * 0.25,
      h = P.grp(g, 0, 0, 0),
      wb = createBuilder(h),
      a0 = i * 2.4,
      s = 0.075 + ((i * 7) % 5) * 0.016;
    h.rotation.set((i % 2 ? 1 : -1) * 0.035 * (1 + (i % 3)), 0, ((i % 3) - 1) * 0.03);
    wb.geo(L.brass, new THREE.TorusGeometry(r, 0.006, 5, 160), 0, 0, 0, { rx: Math.PI / 2, cast: false });
    wb.geo(L.plain({ color: w[2], metalness: 0.2, roughness: 0.45, emissive: w[2], emissiveIntensity: 0.35 }), new THREE.SphereGeometry(s, 20, 14), Math.cos(a0) * r, 0, Math.sin(a0) * r);
    if (i % 4 === 0) wb.geo(L.brass, new THREE.TorusGeometry(s * 1.7, 0.008, 5, 32), Math.cos(a0) * r, 0, Math.sin(a0) * r, { rx: Math.PI / 2 - 0.4 });
    wb.finish();
    return { h, r, a0, sp: 0.05 / (1 + i * 0.22) };
  });
  let boost = 0;
  Z.tick.push((t, dt) => {
    boost = Math.max(0, boost - dt * 0.25);
    const k = 1 + boost * 14;
    ring.rotation.y -= dt * 0.035 * k;
    arms.forEach((h, i) => {
      h.rotation.y += dt * (0.22 - i * 0.06) * k;
      h.rotation.x += dt * 0.05 * (i - 1) * k;
    });
    worlds.forEach((w) => {
      w.h.rotation.y -= dt * w.sp * k;
    });
  });
  // (E sets it spinning, and says what his card said)
  hot(
    ctx,
    'atrium',
    Z.group,
    [5, 2.2, 5],
    [DOME.x, ORR.y, DOME.z],
    'Turn the orrery',
    () => {
      boost = 1;
      return `The site’s ${PAGES.length} pages are ${PAGES.length} stations on one ring round the sun; beyond them, ${WORLDS.length} worlds ride rings of their own.`;
    },
    16,
    [0, -2.3, 0],
  );
  // the same system drawn on the floor beneath
  const floorTex = paintDecal(
    1536,
    1536,
    (c, w) => {
      c.translate(w / 2, w / 2);
      const u = w / 13.4;
      c.strokeStyle = '#6e5226';
      c.fillStyle = '#6e5226';
      c.lineWidth = 9;
      c.beginPath();
      c.arc(0, 0, 6.5 * u, 0, 7);
      c.stroke();
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, 6.2 * u, 0, 7);
      c.stroke();
      for (let k = 0; k < 72; k++) {
        c.save();
        c.rotate((k * TAU) / 72);
        c.fillRect(-1.5, -6.2 * u, 3, k % 6 ? 12 : 30);
        c.restore();
      }
      c.lineWidth = 5;
      c.beginPath();
      c.arc(0, 0, ORR.ring * u, 0, 7);
      c.stroke();
      c.beginPath();
      c.arc(0, 0, ORR.sun * 1.4 * u, 0, 7);
      c.fill();
      for (let k = 0; k < 16; k++) {
        c.save();
        c.rotate((k * TAU) / 16);
        c.beginPath();
        c.moveTo(0, -1.9 * u);
        c.lineTo(0.12 * u, -1.0 * u);
        c.lineTo(-0.12 * u, -1.0 * u);
        c.fill();
        c.restore();
      }
      c.lineWidth = 1.5;
      WORLDS.forEach((_, i) => {
        c.globalAlpha = 0.5;
        c.beginPath();
        c.arc(0, 0, (ORR.ring + 0.55 + i * 0.25) * u * 0.9 + 30, 0, 7);
        c.stroke();
      });
      c.globalAlpha = 1;
      PAGES.forEach((p, i) => {
        const a = (i * TAU) / 6 + 0.4;
        c.save();
        c.rotate(a + Math.PI / 2);
        c.fillStyle = p.accent;
        c.beginPath();
        c.arc(0, -ORR.ring * u, 15, 0, 7);
        c.fill();
        c.fillStyle = '#3d2f16';
        c.font = `700 44px ${FONT_D}`;
        c.textAlign = 'center';
        c.fillText(p.label.toUpperCase(), 0, -ORR.ring * u + 70);
        c.restore();
      });
    },
    0.2,
    53,
  );
  decal(Z, ctx.L.own(floorTex), 13.4, 13.4, DOME.x, DOME.z, 0, 0.007, { rough: 0.28 });
}
