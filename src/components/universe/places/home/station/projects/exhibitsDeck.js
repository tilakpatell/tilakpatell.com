// The Projects station’s observation deck: the mission log, with its centre
// holo table, a stand and a panel for each role, and the deck’s lamps. Part of
// the owner’s reference station’s exhibits.js, converted one for one onto the
// site’s kit.

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, hot, TAU, canvasTex, wrapText, FONT_D, FONT_M, seeded } from '../../../../../../lib/three/built/kit';
import { ROLES, DECK_C, rolePos } from './data';
import { live, holo } from './exhibitsKit';

function rolePanel(info) {
  const n = info.lines.reduce((s, l) => s + Math.ceil(l.length / 50), 0),
    h = 390 + n * 42 + info.lines.length * 16;
  return [
    canvasTex(1024, h, (c) => {
      const w = 1024;
      c.fillStyle = 'rgba(6,10,15,.9)';
      c.fillRect(0, 0, w, h);
      c.fillStyle = info.accent;
      c.fillRect(0, 0, w, 10);
      c.font = `500 28px ${FONT_M}`;
      c.fillText(`${info.when.toUpperCase()}  ·  ${info.where.toUpperCase()}`, 44, 76);
      c.fillStyle = '#f2f6fa';
      c.font = `700 84px ${FONT_D}`;
      c.fillText(info.org, 44, 172);
      c.fillStyle = '#c6d2de';
      c.font = `500 38px ${FONT_D}`;
      c.fillText(info.role, 44, 232);
      // (the site’s own list of what a role used is longer than the reference’s: the chips are set smaller until the
      // row fits the panel, where the reference set them at 26 and let a long row run off it)
      let px = 26;
      const row = () => info.stack.reduce((n, s) => n + c.measureText(s).width + 24 + 10, -10);
      for (c.font = `500 ${px}px ${FONT_M}`; px > 15 && row() > w - 88; c.font = `500 ${px}px ${FONT_M}`) px -= 1;
      let x = 44;
      for (const s of info.stack) {
        const tw = c.measureText(s).width + 24;
        c.strokeStyle = info.accent;
        c.lineWidth = 2;
        c.strokeRect(x, 262, tw, 42);
        c.fillStyle = '#dfe8f0';
        c.fillText(s, x + 12, 292 - (26 - px) / 3);
        x += tw + 10;
      }
      c.font = `500 32px ${FONT_D}`;
      let y = 372;
      for (const l of info.lines) {
        c.fillStyle = info.accent;
        c.fillRect(44, y - 20, 10, 10);
        c.fillStyle = '#c6d2de';
        y = wrapText(c, l, 72, y, w - 120, 42) + 16;
      }
    }),
    h,
  ];
}
export function exDeck(ctx) {
  const L = ctx.L,
    Z = ctx.zones.deck,
    G = Z.group,
    [cx, cz] = DECK_C,
    b = createBuilder(G);
  // centre holo table
  b.cyl(L.brushedDark, 1.7, 0.8, cx, 0.4, cz, { seg: 64, r2: 1.5, tile: 1 })
    .cyl(L.blackGloss, 1.5, 0.03, cx, 0.815, cz, { seg: 64 })
    .cyl(glow(0x6fd6ff, 3.5), 1.52, 0.03, cx, 0.78, cz, { seg: 64, open: true });
  const hg = new THREE.Group();
  hg.position.set(cx, 2.15, cz);
  G.add(hg);
  ctx.noAO.push(hg);
  ctx.noProbe.push(hg);
  const wire = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6fd6ff).multiplyScalar(1.3), wireframe: true, transparent: true, opacity: 0.5, depthWrite: false });
  const globe = mesh(hg, new THREE.IcosahedronGeometry(0.8, 3), wire, 0, 0, 0, { cast: false });
  const orbit = new THREE.Group();
  orbit.rotation.set(0.5, 0, 0.25);
  hg.add(orbit);
  mesh(orbit, new THREE.TorusGeometry(1.25, 0.008, 6, 96), glow(0x6fd6ff, 2.5), 0, 0, 0, { rx: Math.PI / 2 });
  const dots = ROLES.map((r) => mesh(orbit, new THREE.SphereGeometry(0.055, 12, 8), glow(r.accent, 4), 0, 0, 0));
  holo(
    ctx,
    G,
    canvasTex(1024, 150, (c, w, h) => {
      c.fillStyle = 'rgba(6,10,15,.74)';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#6fd6ff';
      c.font = `700 80px ${FONT_D}`;
      c.textAlign = 'center';
      c.fillText('MISSION LOG  2025 → 2026', w / 2, 102);
    }),
    3.2,
    0.47,
    cx - 1.72,
    1.35,
    cz,
    -Math.PI / 2,
    1.4,
  );
  Z.tick.push((t) => {
    globe.rotation.y = t * 0.2;
    dots.forEach((d, i) => {
      const a = t * 0.35 + (i * TAU) / 5;
      d.position.set(Math.cos(a) * 1.25, 0, Math.sin(a) * 1.25);
    });
  });
  ctx.blocks.push([cx, 0, cz, 2.1]);

  const anim = {};
  ROLES.forEach((info) => {
    const [x, z] = rolePos(info),
      g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(cx - x, cz - z);
    G.add(g);
    ctx.noProbe.push(g);
    const s = createBuilder(g);
    s.cyl(L.brushedDark, 0.82, 0.95, 0, 0.475, 0, { seg: 48, r2: 0.72, tile: 1 })
      .cyl(L.blackGloss, 0.73, 0.02, 0, 0.96, 0, { seg: 48 })
      .cyl(glow(info.accent, 3.5), 0.735, 0.03, 0, 0.92, 0, { seg: 48, open: true });
    const [tex, th] = rolePanel(info),
      pw = 2.3,
      ph = (pw * th) / 1024;
    s.box(L.steel, 0.06, 2.0, 0.06, -0.9, 1.0, -1.15)
      .box(L.steel, 0.06, 2.0, 0.06, 0.9, 1.0, -1.15)
      .box(L.blackMetal, pw + 0.1, ph + 0.1, 0.06, 0, 2.0 + ph / 2, -1.15);
    const pm = mesh(g, new THREE.PlaneGeometry(pw, ph), screenMat(tex, 1.25, { transparent: false, side: THREE.FrontSide }), 0, 2.0 + ph / 2, -1.115);
    pm.material.depthWrite = true;
    const Y = 0.97;
    if (info.id === 'src') {
      s.cyl(L.blackMetal, 0.16, 0.3, -0.28, Y + 0.15, 0, { seg: 20 });
      const dish = new THREE.Group();
      dish.position.set(-0.28, Y + 0.34, 0);
      g.add(dish);
      const d = createBuilder(dish);
      d.box(L.steel, 0.08, 0.34, 0.08, 0, 0.17, 0);
      const pr = [];
      for (let i = 0; i <= 14; i++) {
        const r = (i / 14) * 0.42;
        pr.push(new THREE.Vector2(r, r * r * 0.9));
      }
      const white = new THREE.MeshStandardMaterial({ color: 0xe3e6ea, roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide });
      d.geo(white, new THREE.LatheGeometry(pr, 40), 0, 0.44, 0.06, { rx: 1.15 }).cyl(L.steel, 0.012, 0.36, 0, 0.52, 0.2, { rx: 1.15, seg: 6 }).box(L.blackMetal, 0.05, 0.05, 0.05, 0, 0.595, 0.355);
      d.finish();
      anim.dish = dish;
      const kg = new THREE.Group();
      kg.position.set(0.36, Y + 0.62, 0.05);
      g.add(kg);
      ctx.noAO.push(kg);
      const R = seeded(12),
        pts = [];
      for (let i = 0; i < 22; i++) {
        const v = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(0.14 + R() * 0.2);
        pts.push(v);
        mesh(kg, new THREE.SphereGeometry(i % 5 ? 0.017 : 0.03, 8, 6), glow(i % 5 ? 0x8cffb0 : 0xffffff, 4), v.x, v.y, v.z, { cast: false });
      }
      const lp = [];
      for (let i = 0; i < 22; i++) {
        const a = pts[i],
          bb = pts[(i * 7 + 3) % 22],
          cc = pts[(i * 3 + 11) % 22];
        lp.push(a.x, a.y, a.z, bb.x, bb.y, bb.z, a.x, a.y, a.z, cc.x, cc.y, cc.z);
      }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
      kg.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color(0x8cffb0).multiplyScalar(1.2), transparent: true, opacity: 0.55 })));
      anim.kg = kg;
    } else if (info.id === 'pendar') {
      s.box(L.blackMetal, 1.25, 0.05, 0.85, 0, Y + 0.025, 0);
      const post = (x2, z2) => s.cyl(L.steel, 0.02, 0.12, x2, Y + 0.11, z2, { seg: 8 });
      s.box(L.pDark, 0.36, 0.13, 0.14, -0.4, Y + 0.2, -0.2).cyl(L.steel, 0.03, 0.04, -0.2, Y + 0.2, -0.2, { rz: Math.PI / 2, seg: 12 });
      post(-0.45, -0.2);
      post(-0.3, -0.2);
      for (const [mx, mz, ry] of [
        [0.42, -0.2, -Math.PI / 4],
        [0.42, 0.2, Math.PI / 4],
      ]) {
        post(mx, mz);
        s.box(L.blackMetal, 0.14, 0.14, 0.03, mx + 0.012, Y + 0.2, mz + (mz < 0 ? -0.012 : 0.012), { ry }).box(L.chrome, 0.11, 0.11, 0.01, mx, Y + 0.2, mz, { ry });
      }
      post(0, 0.2);
      s.geo(L.glass, new THREE.SphereGeometry(0.055, 20, 12), 0, Y + 0.2, 0.2, { sx: 0.3, cast: false });
      s.geo(L.blackMetal, new THREE.TorusGeometry(0.06, 0.012, 8, 24), 0, Y + 0.2, 0.2, { ry: Math.PI / 2 });
      post(-0.42, 0.2);
      s.box(L.steel, 0.16, 0.14, 0.14, -0.44, Y + 0.2, 0.2);
      const beam = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.12, 0.06).multiplyScalar(10) });
      anim.beam = beam;
      for (const [bx, bz, len, rot] of [
        [0.1, -0.2, 0.64, 'x'],
        [0.42, 0, 0.4, 'z'],
        [0.03, 0.2, 0.78, 'x'],
      ]) {
        const m2 = mesh(g, new THREE.CylinderGeometry(0.006, 0.006, len, 6), beam, bx, Y + 0.2, bz, rot === 'x' ? { rz: Math.PI / 2 } : { rx: Math.PI / 2 });
        ctx.noAO.push(m2);
      }
      const plot = live(Z, 512, 256, 12, (c, w, h, t) => {
        c.fillStyle = 'rgba(6,10,15,.8)';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#26323f';
        c.lineWidth = 1;
        for (let i = 1; i < 6; i++) {
          c.beginPath();
          c.moveTo(0, i * 42);
          c.lineTo(w, i * 42);
          c.stroke();
        }
        c.strokeStyle = '#ff6a55';
        c.lineWidth = 3;
        c.beginPath();
        for (let x2 = 0; x2 < w; x2 += 4) {
          const v = Math.exp(-Math.pow((x2 - 256 - Math.sin(t * 0.7) * 40) / 50, 2)) * 150 + Math.sin(x2 * 0.2 + t * 9) * 5;
          c[x2 ? 'lineTo' : 'moveTo'](x2, 220 - v);
        }
        c.stroke();
        c.fillStyle = '#c6d2de';
        c.font = `500 22px ${FONT_M}`;
        c.fillText('sensor acquisition  ·  live', 14, 30);
      });
      holo(ctx, g, plot, 0.8, 0.4, 0.15, Y + 0.78, -0.45, 0, 1.5);
    } else if (info.id === 'bose') {
      s.box(L.blackGloss, 0.52, 0.86, 0.46, -0.22, Y + 0.43, 0, { round: 0.06 });
      mesh(g, new THREE.PlaneGeometry(0.44, 0.78), L.fabric, -0.22, Y + 0.43, 0.232, { cast: false });
      s.geo(L.chrome, new THREE.TorusGeometry(0.15, 0.016, 10, 40), -0.22, Y + 0.32, 0.235).geo(L.chrome, new THREE.TorusGeometry(0.055, 0.01, 8, 28), -0.22, Y + 0.68, 0.235);
      const cone = mesh(g, new THREE.ConeGeometry(0.14, 0.07, 32, 1, true), L.plasticDark, -0.22, Y + 0.32, 0.21, { rx: -Math.PI / 2, cast: false });
      cone.material.side = THREE.DoubleSide;
      anim.cone = cone;
      s.geo(L.plasticDark, new THREE.SphereGeometry(0.045, 16, 10), -0.22, Y + 0.68, 0.225, { sz: 0.5 });
      const LOG = [
        '[fw 4.2.1] boot ok',
        'bt: pairing started',
        'dsp: eq profile loaded',
        'ERR i2c timeout @0x1A',
        'tool: trace_i2c → cause',
        'bt: a2dp stream up',
        'WARN buffer underrun',
        'tool: correlate(jira)',
        'dsp: anc calibrated',
        'summary: root cause found',
      ];
      const logs = live(Z, 512, 384, 6, (c, w, h, t) => {
        c.fillStyle = 'rgba(6,10,15,.82)';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#e8eef5';
        c.fillRect(0, 0, w, 5);
        c.font = `500 24px ${FONT_M}`;
        const k0 = Math.floor(t * 2);
        for (let i = 0; i < 9; i++) {
          const l = LOG[(k0 + i) % LOG.length];
          c.fillStyle = /ERR/.test(l) ? '#ff5a4a' : /WARN/.test(l) ? '#ffb454' : /tool|summary/.test(l) ? '#6fd6ff' : '#9fb3c6';
          c.fillText(l, 16, 44 + i * 39);
        }
      });
      holo(ctx, g, logs, 0.78, 0.585, 0.42, Y + 0.5, 0.05, -0.35, 1.5);
    } else if (info.id === 'rtx') {
      s.box(L.blackMetal, 0.16, 0.4, 0.3, 0, Y + 0.2, 0);
      const eng = new THREE.Group();
      eng.position.set(0, Y + 0.78, 0);
      g.add(eng);
      const sh = mesh(eng, new THREE.CylinderGeometry(0.44, 0.4, 0.62, 48, 1, true), L.chrome, 0, 0, 0, { rx: Math.PI / 2 });
      sh.material = L.chrome.clone();
      sh.material.side = THREE.DoubleSide;
      mesh(eng, new THREE.TorusGeometry(0.44, 0.035, 12, 48), L.chrome, 0, 0, 0.31);
      const fan = new THREE.Group();
      fan.position.z = 0.16;
      eng.add(fan);
      anim.fan = fan;
      mesh(fan, new THREE.ConeGeometry(0.12, 0.26, 28), L.chrome, 0, 0, 0.1, { rx: Math.PI / 2 });
      const bl = new THREE.BoxGeometry(0.3, 0.11, 0.012);
      bl.translate(0.26, 0, 0);
      for (let k = 0; k < 18; k++) {
        const m2 = mesh(fan, bl, L.brushedDark, 0, 0, 0);
        m2.rotation.set(0, 0, (k * TAU) / 18);
        m2.rotateX(0.6);
      }
      holo(
        ctx,
        g,
        canvasTex(512, 200, (c, w, h) => {
          c.fillStyle = 'rgba(6,10,15,.78)';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#6aa8ff';
          c.font = `500 24px ${FONT_M}`;
          c.fillText('MODERNIZATION ROADMAP', 16, 36);
          c.strokeStyle = '#6aa8ff';
          c.lineWidth = 4;
          c.beginPath();
          c.moveTo(30, 110);
          c.lineTo(482, 110);
          c.stroke();
          [
            ['discover', 40],
            ['assess', 180],
            ['migrate', 320],
            ['2028', 460],
          ].forEach(([n, x2], i) => {
            c.fillStyle = i === 3 ? '#ffb454' : '#6aa8ff';
            c.beginPath();
            c.arc(x2, 110, 13, 0, 7);
            c.fill();
            c.fillStyle = '#dfe8f0';
            c.textAlign = 'center';
            c.fillText(n, x2, 164);
            c.textAlign = 'left';
          });
        }),
        // (the reference hung it at Y + 1.55, in front of the role's panel, whose text it covered: it stands as a
        // readout over the plinth's front, under the engine, where nothing is behind it)
        0.8,
        0.31,
        0,
        Y + 0.2,
        0.5,
        0,
        1.5,
      );
    } else if (info.id === 'aws') {
      s.box(L.blackMetal, 1.3, 0.05, 1.0, 0, Y + 0.025, 0);
      const stale = new THREE.MeshBasicMaterial({ color: 0xffa530 });
      anim.stale = stale;
      for (let r = 0; r < 4; r++)
        for (let k = 0; k < 6; k++) {
          const x2 = -0.5 + k * 0.2,
            z2 = -0.36 + r * 0.24,
            bad = (r * 6 + k) % 7 === 3;
          s.box(L.blackGloss, 0.15, 0.32, 0.17, x2, Y + 0.21, z2);
          if (bad) mesh(g, new THREE.BoxGeometry(0.15, 0.012, 0.17), stale, x2, Y + 0.378, z2, { cast: false });
          else s.box(glow(0x6fd6ff, 2.5), 0.15, 0.012, 0.17, x2, Y + 0.378, z2, { cast: false });
        }
      holo(
        ctx,
        g,
        canvasTex(512, 200, (c, w, h) => {
          c.fillStyle = 'rgba(6,10,15,.78)';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#ffb454';
          c.font = `500 24px ${FONT_M}`;
          c.fillText('CAPACITY DATA  ·  REDSHIFT VIA MCP', 16, 36);
          const R = seeded(3);
          for (let i = 0; i < 12; i++) {
            const v = 40 + R() * 90,
              bad = i % 4 === 3;
            c.fillStyle = bad ? '#ffb454' : '#6fd6ff';
            c.fillRect(20 + i * 40, 170 - v, 28, v);
          }
          c.fillStyle = '#dfe8f0';
          c.fillText('amber = stale, owner notified', 16, 196);
        }),
        0.95,
        0.37,
        0,
        Y + 1.0,
        -0.42,
        0,
        1.5,
      );
    }
    s.finish();
    ctx.blocks.push([x, 0, z, 1.25]);
    hot(
      ctx,
      'deck',
      g,
      [2.5, 3.4, 1.9],
      [0, 1.9, -0.4],
      `Open the ${info.org} log`,
      () => {
        ctx.act.role(info.id);
      },
      13,
      [0, -1.25, 1.3],
    );
  });
  b.finish();
  Z.tick.push((t) => {
    if (anim.dish) anim.dish.rotation.y = t * 0.7;
    if (anim.kg) {
      anim.kg.rotation.y = -t * 0.4;
      anim.kg.rotation.x = Math.sin(t * 0.3) * 0.3;
    }
    if (anim.beam) anim.beam.color.setRGB(1, 0.12, 0.06).multiplyScalar(8 + Math.sin(t * 30) * 1.5 + Math.sin(t * 2) * 2);
    if (anim.cone) anim.cone.position.z = 0.21 + Math.sin(t * 38) * 0.004 * (1 + Math.sin(t * 2.2));
    if (anim.fan) anim.fan.rotation.z = -t * 2.4;
    if (anim.stale) anim.stale.color.setRGB(1, 0.62, 0.18).multiplyScalar(1.5 + Math.pow(Math.max(0, Math.sin(t * 2.5)), 2) * 4);
  });
  Z.rig = {
    spots: [
      { p: [87, 7.4, 15], t: [87, 1.2, 20.3], c: 0xfff1de, i: 520, a: 0.75, pen: 0.8, d: 16 },
      { p: [81, 7.4, 14], t: [79.6, 1.2, 16.8], c: 0xfff1de, i: 420, a: 0.8, pen: 0.8, d: 14 },
      { p: [93, 7.4, 14], t: [94.4, 1.2, 16.8], c: 0xfff1de, i: 420, a: 0.8, pen: 0.8, d: 14 },
      { p: [87, 7.4, 10], t: [87, 0.8, 12], c: 0xdfeaff, i: 240, a: 0.6, pen: 0.8, d: 14 },
    ],
    points: [
      { p: [87, 2.2, 12], c: 0x6fd6ff, i: 14, d: 8 },
      { p: [79.5, 3.8, 22.5], c: 0xffe9d0, i: 62, d: 15 },
      { p: [94.5, 3.8, 22.5], c: 0xffe9d0, i: 62, d: 15 },
      { p: [80.6, 3.4, 2.6], c: 0xffe2c0, i: 46, d: 13 },
    ],
  };
}
