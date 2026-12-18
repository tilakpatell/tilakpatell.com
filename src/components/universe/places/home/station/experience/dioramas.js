// The Experience station’s six working models on the daises, oldest role
// first: his runner’s stations/experience_dioramas.js, converted onto the
// site’s kit, his numbers kept (the first three here, the other three in
// ./dioramasMore.js). Each is built in a group whose origin is the middle of
// the dais top, its +z to the aisle, in metres before the group’s 1.3 scale.
// What moves runs on the nave’s clock; a canvas is redrawn only while the
// eye is near it (his ctx.camera is the stage’s ctx.eye, the station’s own
// frame). The words on them come from the roles’ data where his were the
// data’s (a role’s accent, its stack, its result); his own labels on a model
// (a screen’s title, a log’s lines) stay his, said where they are.
//
//   DIORAMAS: [src, empowerreg, pendar, bose, rtx, aws], each (ctx, Z, g, M, r) → Promise

import * as THREE from 'three';
import { createBuilder, mesh, glow, canvasTex, seeded, TAU, clamp, FONT_D, FONT_M, P } from '../../../../../../lib/three/built/kit';
import { bose, rtx, aws } from './dioramasMore';
import { live, every, lit, soft, fx, lathe, table, monitor, hash } from './dioramaParts';

// ------------------------------------------------------------------ 0 · SRC: radar documents into knowledge graphs
async function src(ctx, Z, g, M, r) {
  const L = ctx.L,
    PM = P.mats(ctx),
    b = createBuilder(g),
    R = seeded(601),
    green = 0x58f29a,
    acc = new THREE.Color(r.accent).getHex();
  // the radar, turning on its plinth
  b.cyl(M.bronzeDark, 0.52, 0.07, -0.62, 0.035, -0.55, { seg: 40 });
  const turn = P.grp(g, -0.62, 0.07, -0.55);
  await ctx.loadModel('radar', { parent: turn, h: 1.75, envI: 1.3 }).catch(() => {
    const fb = createBuilder(turn);
    fb.cyl(M.steel, 0.12, 0.9, 0, 0.45, 0, { seg: 12 }).geo(M.steel, new THREE.SphereGeometry(0.7, 24, 10, 0, TAU, 0, 0.8), 0, 1.25, -0.5, { rx: Math.PI / 2 });
    fb.finish();
  });
  Z.tick.push((t, dt) => {
    turn.rotation.y -= dt * 0.7;
  });
  // the scope: range rings and a sweep
  const sc = P.grp(g, 0.84, 0, 0.12, -0.5),
    sb = createBuilder(sc);
  sb.box(L.pOlive, 0.8, 0.72, 0.56, 0, 0.36, 0, { round: 0.02 })
    .box(M.ink, 0.84, 0.05, 0.64, 0, 0.79, 0.02, { rx: 0.5 })
    .box(M.ink, 0.82, 0.04, 0.58, 0, 0.02, 0)
    .geo(M.steel, new THREE.TorusGeometry(0.245, 0.014, 8, 48), 0, 0.835, 0.02, { rx: -Math.PI / 2 + 0.5 });
  for (let k = 0; k < 4; k++)
    sb.cyl(M.steel, 0.022, 0.03, -0.24 + k * 0.16, 0.7, 0.262 + 0.012, {
      rx: Math.PI / 2,
      seg: 12,
    });
  sb.box(glow(green, 3), 0.05, 0.02, 0.004, 0.3, 0.62, 0.283, {
    cast: false,
  }).box(glow(0xff5a30, 3), 0.05, 0.02, 0.004, 0.22, 0.62, 0.283, {
    cast: false,
  });
  sb.finish();
  // (his scope was a small shader; here its same sum is painted a pixel at a time on a canvas, ten times a second
  // while the eye is near: a new shader is a site of GLSL the house keeps to a budget, docs/health/budgets.json)
  const SC = live(128, 128);
  const scopeImg = SC.c.createImageData(128, 128);
  const fract = (v) => v - Math.floor(v);
  const blip = (px, py, qx, qy, sw) => Math.exp(-((px - qx) ** 2 + (py - qy) ** 2) * 900) * Math.exp(-fract(sw - Math.atan2(qy, qx) / 6.2832) * 5);
  const sstep = (e0, e1, x) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const paintScope = (t) => {
    const d8 = scopeImg.data,
      sw = t * 0.22;
    for (let j = 0; j < 128; j++)
      for (let i = 0; i < 128; i++) {
        const px = ((i + 0.5) / 128) * 2 - 1,
          py = (1 - (j + 0.5) / 128) * 2 - 1,
          r = Math.hypot(px, py),
          k = (j * 128 + i) * 4;
        if (r > 1) {
          d8[k + 3] = 0;
          continue;
        }
        const d = fract(sw - Math.atan2(py, px) / 6.2832),
          ring = sstep(0.035, 0, Math.abs(fract(r * 4 + 0.5) - 0.5)) * 0.35 + sstep(0.012, 0, Math.min(Math.abs(px), Math.abs(py))) * 0.2,
          trail = Math.exp(-d * 7) * 0.9 + sstep(0.012, 0, d) * 1.6,
          bl = blip(px, py, 0.42, 0.3, sw) + blip(px, py, -0.55, 0.18, sw) + blip(px, py, -0.2, -0.62, sw) + blip(px, py, 0.62, -0.38, sw) + blip(px, py, 0.1, 0.74, sw),
          v = (0.05 + ring + trail * (0.35 + 0.65 * r) + bl * 5) * 1.5;
        d8[k] = Math.min(255, 0.345 * v * 255);
        d8[k + 1] = Math.min(255, 0.95 * v * 255);
        d8[k + 2] = Math.min(255, 0.6 * v * 255);
        d8[k + 3] = 255;
      }
    SC.c.putImageData(scopeImg, 0, 0);
    SC.tex.needsUpdate = true;
  };
  paintScope(0);
  every(ctx, Z, sc, 10, (t) => paintScope(t));
  const scope = new THREE.MeshBasicMaterial({ map: SC.tex, transparent: true, color: new THREE.Color(1.2, 1.2, 1.2), toneMapped: false });
  mesh(sc, new THREE.CircleGeometry(0.235, 48), scope, 0, 0.822, 0.014, {
    rx: -Math.PI / 2 + 0.5,
    cast: false,
  });
  // a radio and the binders on a bench
  table(b, PM.darkwood, M.steel, 0.95, 0.42, 0.5, -0.6, 1.0, 0.12);
  b.box(L.pOlive, 0.36, 0.22, 0.2, -0.36, 0.61, 1.0, { ry: 0.12, round: 0.012 })
    .box(M.ink, 0.2, 0.09, 0.006, -0.4, 0.63, 1.103, { ry: 0.12 })
    .box(glow(0xffb347, 2.5), 0.16, 0.012, 0.004, -0.4, 0.64, 1.108, {
      ry: 0.12,
      cast: false,
    })
    .cyl(M.steel, 0.004, 0.55, -0.22, 0.99, 0.95, { seg: 6, rz: -0.12 });
  for (const dx of [0, 0.09])
    b.cyl(M.steel, 0.02, 0.02, -0.27 + dx, 0.58, 1.11, {
      rx: Math.PI / 2,
      seg: 10,
    });
  [L.pDark, L.pRed, L.pBlue, L.pSand, L.pDark].forEach((m, k) =>
    b.box(m, 0.05, 0.27, 0.21, -0.98 + k * 0.058, 0.635, 0.98, {
      ry: 0.12,
      rz: k === 4 ? -0.22 : 0,
    }),
  );
  P.books(ctx, b, R, -0.68, 0.5, 1.02, 3);
  b.finish();
  // pages rise from the binders into a knowledge graph of 26 nodes
  const from = new THREE.Vector3(-0.78, 0.82, 0.98),
    to = new THREE.Vector3(0.12, 2.5, -0.08),
    N = 7,
    pg = new THREE.PlaneGeometry(0.13, 0.18);
  const pages = Array.from({ length: N }, () =>
    fx(
      ctx,
      mesh(
        g,
        pg,
        new THREE.MeshBasicMaterial({
          color: 0xbdb7a6,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
        0,
        0,
        0,
        { cast: false },
      ),
    ),
  );
  const gr = P.grp(g, to.x, to.y, to.z),
    nodes = Array.from({ length: 26 }, () => {
      let v;
      do v = new THREE.Vector3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1);
      while (v.lengthSq() > 1);
      return v.multiply(new THREE.Vector3(0.86, 0.52, 0.6));
    }),
    nb = createBuilder(gr),
    lp = [];
  nodes.forEach((p, i) => {
    nb.geo(glow(acc, i % 5 === 0 ? 4 : 2.2), new THREE.IcosahedronGeometry(i % 5 === 0 ? 0.034 : 0.024, 1), p.x, p.y, p.z, { cast: false });
    nodes
      .map((q, j) => [p.distanceTo(q), j])
      .filter((e) => e[1] !== i)
      .sort((a, c) => a[0] - c[0])
      .slice(0, 2)
      .forEach(([, j]) => lp.push(p.x, p.y, p.z, nodes[j].x, nodes[j].y, nodes[j].z));
  });
  nb.finish();
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const lines = new THREE.LineSegments(
    lg,
    new THREE.LineBasicMaterial({
      color: new THREE.Color(acc).multiplyScalar(0.75),
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  gr.add(lines);
  fx(ctx, lines);
  const hotN = fx(ctx, mesh(gr, new THREE.IcosahedronGeometry(0.05, 1), glow(0xffffff, 5), 0, 0, 0, { cast: false }));
  Z.tick.push((t) => {
    gr.rotation.y = t * 0.16;
    pages.forEach((m, k) => {
      const u = (t * 0.13 + k / N) % 1,
        e = u * u * (3 - 2 * u);
      m.position.lerpVectors(from, to, e);
      m.position.x += Math.sin(u * 7 + k) * 0.14 * (1 - u);
      m.position.z += Math.cos(u * 5 + k * 2) * 0.1 * (1 - u);
      m.rotation.set(0.5 + u, u * 6 + k, 0.2);
      m.material.opacity = Math.sin(Math.PI * u) ** 0.6 * 0.9;
      m.scale.setScalar(1 - 0.65 * u);
    });
    hotN.position.copy(nodes[Math.floor(t * 0.13 * N) % 26]);
    hotN.scale.setScalar(1 + 0.5 * Math.sin(t * 9));
  });
}

// ------------------------------------------------------------------ 1 · Empowerreg: an analyst's desk
async function empowerreg(ctx, Z, g, M, r) {
  const L = ctx.L,
    PM = P.mats(ctx),
    b = createBuilder(g),
    R = seeded(611),
    acc = new THREE.Color(r.accent).getHex(),
    hx = r.accent,
    y0 = 0.74;
  b.box(L.walnut, 1.84, 0.05, 0.82, 0, y0 - 0.025, -0.1, { round: 0.012 })
    .box(M.steel, 0.04, y0 - 0.05, 0.7, -0.84, (y0 - 0.05) / 2, -0.1)
    .box(M.steel, 0.04, y0 - 0.05, 0.7, 0.84, (y0 - 0.05) / 2, -0.1)
    .box(M.ink, 1.66, 0.34, 0.02, 0, y0 - 0.24, -0.44);
  // two screens: complaint severity as a heatmap, and the log monitor (his titles: the role’s own work, its bullets)
  const A = live(512, 320),
    B = live(512, 320),
    cells = Array.from({ length: 60 }, () => R()),
    bars = [0.5, 0.7, 0.3, 0.6, 0.45],
    trace = Array.from({ length: 64 }, () => 0.5);
  const ramp = (v) => (v < 0.5 ? `rgb(${(20 + v * 2 * 220) | 0},${(90 + v * 2 * 120) | 0},${(110 - v * 2 * 70) | 0})` : `rgb(${240},${(210 - (v - 0.5) * 2 * 160) | 0},${(40 - (v - 0.5) * 2 * 10) | 0})`);
  const drawA = () => {
    const c = A.c;
    c.fillStyle = '#081014';
    c.fillRect(0, 0, 512, 320);
    c.fillStyle = hx;
    c.fillRect(0, 0, 512, 5);
    c.font = `600 22px ${FONT_M}`;
    c.fillText('FDA COMPLAINT SEVERITY', 22, 40);
    c.fillStyle = '#7d8f99';
    c.font = `500 14px ${FONT_M}`;
    c.fillText('DEVICE CLASS × MONTH', 24, 62);
    for (let j = 0; j < 6; j++)
      for (let i = 0; i < 10; i++) {
        c.fillStyle = ramp(cells[j * 10 + i]);
        c.fillRect(24 + i * 47, 80 + j * 37, 43, 33);
      }
  };
  const drawB = () => {
    const c = B.c;
    c.fillStyle = '#0b0c10';
    c.fillRect(0, 0, 512, 320);
    c.fillStyle = '#f2a33a';
    c.fillRect(0, 0, 512, 5);
    c.font = `600 22px ${FONT_M}`;
    c.fillText('GRAFANA · LOKI', 22, 40);
    c.fillStyle = '#7d8794';
    c.font = `500 14px ${FONT_M}`;
    c.fillText('5 SERVICES · LIVE', 24, 62);
    bars.forEach((v, i) => {
      c.fillStyle = '#1a1e26';
      c.fillRect(24, 80 + i * 24, 220, 16);
      c.fillStyle = i === 2 ? '#f2a33a' : hx;
      c.fillRect(24, 80 + i * 24, 220 * v, 16);
    });
    c.strokeStyle = '#1e2430';
    c.lineWidth = 1;
    for (let k = 0; k < 5; k++) {
      c.beginPath();
      c.moveTo(24, 212 + k * 22);
      c.lineTo(488, 212 + k * 22);
      c.stroke();
    }
    c.strokeStyle = hx;
    c.lineWidth = 2.5;
    c.beginPath();
    trace.forEach((v, i) => {
      const x = 24 + i * 7.36,
        y = 300 - v * 88;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    });
    c.stroke();
    c.fillStyle = '#d6dde6';
    c.font = `600 40px ${FONT_D}`;
    c.fillText(`${(bars.reduce((s, v) => s + v, 0) * 240) | 0}`, 280, 130);
    c.fillStyle = '#7d8794';
    c.font = `500 14px ${FONT_M}`;
    c.fillText('LOG LINES / S', 282, 152);
  };
  drawA();
  drawB();
  A.tex.needsUpdate = B.tex.needsUpdate = true;
  monitor(g, b, M, A.tex, -0.38, y0, -0.3, 0.24, 0.64, 0.4, 1.15);
  monitor(g, b, M, B.tex, 0.38, y0, -0.3, -0.24, 0.64, 0.4, 1.15);
  every(ctx, Z, g, 4, (t, k) => {
    if (k % 2) {
      for (let q = 0; q < 5; q++) {
        const i = (R() * 60) | 0;
        cells[i] = clamp(cells[i] + (R() - 0.45) * 0.5, 0, 1);
      }
      drawA();
      A.tex.needsUpdate = true;
    } else {
      bars.forEach((v, i) => {
        bars[i] = clamp(v + (R() - 0.5) * 0.22, 0.12, 1);
      });
      trace.shift();
      trace.push(clamp(trace[62] + (R() - 0.5) * 0.34, 0.08, 0.95));
      drawB();
      B.tex.needsUpdate = true;
    }
  });
  // the device under review, under a ring lamp
  b.box(L.whiteGloss, 0.22, 0.1, 0.15, 0.56, y0 + 0.05, 0.12, {
    ry: -0.3,
    round: 0.02,
  })
    .box(M.ink, 0.09, 0.045, 0.004, 0.535, y0 + 0.06, 0.193, { ry: -0.3 })
    .box(glow(acc, 3), 0.07, 0.028, 0.004, 0.534, y0 + 0.06, 0.196, {
      ry: -0.3,
      cast: false,
    })
    .geo(L.plasticGrey, new THREE.TorusGeometry(0.07, 0.007, 6, 24, Math.PI), 0.68, y0 + 0.1, 0.1, { ry: 1.2 })
    .cyl(M.steel, 0.05, 0.012, 0.82, y0 + 0.006, -0.2, { seg: 16 })
    .cyl(M.steel, 0.008, 0.44, 0.82, y0 + 0.22, -0.2, { seg: 8 })
    .cyl(M.steel, 0.007, 0.36, 0.7, y0 + 0.47, -0.07, {
      seg: 8,
      rx: Math.PI / 2 - 0.5,
      ry: -0.75,
    })
    .geo(M.ink, new THREE.TorusGeometry(0.075, 0.014, 8, 32), 0.58, y0 + 0.4, 0.08, { rx: Math.PI / 2 })
    .geo(glow(0xfff4e0, 5), new THREE.TorusGeometry(0.075, 0.006, 6, 32), 0.58, y0 + 0.388, 0.08, { rx: Math.PI / 2, cast: false });
  // what else is on the desk, and the chair pushed back
  b.box(M.ink, 0.42, 0.014, 0.13, -0.12, y0 + 0.007, 0.14, { ry: 0.05 })
    .box(M.ink, 0.06, 0.02, 0.1, 0.2, y0 + 0.01, 0.16, { round: 0.008 })
    .geo(
      L.pWhite,
      lathe([
        [0, 0],
        [0.036, 0],
        [0.04, 0.09],
        [0.034, 0.09],
        [0.03, 0.01],
        [0, 0.01],
      ]),
      -0.72,
      y0,
      0.12,
    );
  P.books(ctx, b, R, -0.68, y0, -0.28, 4);
  const ch = P.grp(g, -0.5, 0, 0.86, 2.5),
    cb = createBuilder(ch);
  cb.cyl(PM.charcoal, 0.23, 0.07, 0, 0.48, 0, { seg: 24, tile: 0 })
    .cyl(M.steel, 0.025, 0.34, 0, 0.28, 0, { seg: 10 })
    .box(PM.charcoal, 0.42, 0.4, 0.06, 0, 0.84, -0.21, {
      round: 0.025,
      rx: -0.12,
    })
    .box(M.steel, 0.03, 0.3, 0.02, 0, 0.6, -0.23);
  for (let k = 0; k < 5; k++) {
    const a = (k * TAU) / 5;
    cb.box(M.steel, 0.03, 0.025, 0.3, Math.sin(a) * 0.15, 0.09, Math.cos(a) * 0.15, { ry: a }).geo(M.ink, new THREE.SphereGeometry(0.03, 10, 8), Math.sin(a) * 0.3, 0.03, Math.cos(a) * 0.3);
  }
  cb.finish();
  b.finish();
  // the assistant: a light with two rings
  const as = P.grp(g, 0.98, 1.58, -0.18);
  fx(
    ctx,
    mesh(as, new THREE.SphereGeometry(0.06, 20, 14), glow(acc, 5), 0, 0, 0, {
      cast: false,
    }),
  );
  fx(
    ctx,
    mesh(as, new THREE.SphereGeometry(0.15, 20, 14), soft(acc, 0.1), 0, 0, 0, {
      cast: false,
    }),
  );
  const r1 = fx(ctx, mesh(as, new THREE.TorusGeometry(0.17, 0.005, 6, 48), glow(acc, 3), 0, 0, 0, { cast: false })),
    r2 = fx(ctx, mesh(as, new THREE.TorusGeometry(0.23, 0.005, 6, 48), glow(acc, 2.2), 0, 0, 0, { cast: false }));
  Z.tick.push((t) => {
    as.position.y = 1.58 + Math.sin(t * 1.3) * 0.04;
    r1.rotation.set(t * 0.9, t * 0.5, 0);
    r2.rotation.set(1.2 + t * 0.4, 0, t * 0.7);
  });
}

// ------------------------------------------------------------------ 2 · Pendar: a laser on an optical table
async function pendar(ctx, Z, g, M) {
  const L = ctx.L,
    PM = P.mats(ctx),
    b = createBuilder(g),
    red = 0xff5a4f,
    y0 = 0.85,
    yb = y0 + 0.12;
  const holes = canvasTex(512, 256, (c, w, h) => {
    c.fillStyle = '#17181b';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#050506';
    for (let y = 8; y < h; y += 16)
      for (let x = 8; x < w; x += 16) {
        c.beginPath();
        c.arc(x, y, 2.6, 0, 7);
        c.fill();
      }
  });
  const top = new THREE.MeshStandardMaterial({
      map: holes,
      roughness: 0.42,
      metalness: 0.7,
    }),
    side = M.ink;
  mesh(g, new THREE.BoxGeometry(1.9, 0.1, 1.0), [side, side, top, side, side, side], 0, y0 - 0.05, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(M.steel, 0.08, y0 - 0.1, 0.08, sx * 0.86, (y0 - 0.1) / 2, sz * 0.41);
  b.box(M.steel, 1.72, 0.05, 0.05, 0, 0.2, -0.41).box(M.steel, 1.72, 0.05, 0.05, 0, 0.2, 0.41).box(M.ink, 1.7, 0.02, 0.78, 0, 0.235, 0);
  // the rig it replaced, on the shelf below
  b.box(L.plasticGrey, 0.42, 0.36, 0.4, -0.5, 0.425, 0, { round: 0.02 }).box(M.ink, 0.3, 0.22, 0.004, -0.5, 0.45, 0.203).box(L.pRed, 0.2, 0.06, 0.004, -0.5, 0.3, 0.204);
  // laser head, two mirrors, a lens, the spectrometer
  b.box(M.ink, 0.36, 0.11, 0.13, -0.72, yb, -0.14, { round: 0.01 })
    .box(L.pRed, 0.1, 0.03, 0.004, -0.76, yb + 0.02, -0.073)
    .cyl(M.steel, 0.018, 0.03, -0.53, yb, -0.14, { rz: Math.PI / 2, seg: 12 })
    .box(M.steel, 0.3, 0.06, 0.1, -0.72, y0 + 0.03, -0.14);
  for (let k = 0; k < 6; k++) b.box(M.steel, 0.008, 0.03, 0.12, -0.86 + k * 0.045, yb + 0.07, -0.14);
  const mirror = (x, z, ry) => {
    b.cyl(M.steel, 0.012, 0.11, x, y0 + 0.055, z, { seg: 8 })
      .box(M.ink, 0.075, 0.075, 0.02, x - Math.sin(ry) * 0.014, yb, z - Math.cos(ry) * 0.014, { ry })
      .cyl(PM.mirror, 0.03, 0.006, x, yb, z, { rx: Math.PI / 2, ry, seg: 20 })
      .cyl(M.steel, 0.03, 0.012, x, y0 + 0.006, z, { seg: 12 });
  };
  mirror(0.74, -0.14, -Math.PI / 4);
  mirror(0.74, 0.28, (-Math.PI * 3) / 4);
  b.cyl(M.steel, 0.012, 0.08, 0.16, y0 + 0.04, 0.28, { seg: 8 })
    .cyl(M.steel, 0.03, 0.012, 0.16, y0 + 0.006, 0.28, { seg: 12 })
    .geo(M.steel, new THREE.TorusGeometry(0.04, 0.008, 8, 24), 0.16, yb, 0.28, {
      ry: Math.PI / 2,
    })
    .cyl(L.glass, 0.036, 0.008, 0.16, yb, 0.28, {
      rz: Math.PI / 2,
      seg: 20,
      cast: false,
    });
  b.box(L.pBlue, 0.38, 0.17, 0.3, -0.62, y0 + 0.085, 0.28, { round: 0.012 })
    .box(M.ink, 0.004, 0.05, 0.012, -0.428, yb, 0.28)
    .box(L.pWhite, 0.16, 0.04, 0.004, -0.66, y0 + 0.13, 0.432)
    .geo(M.ink, new THREE.TorusGeometry(0.1, 0.006, 6, 20, Math.PI), -0.82, y0 + 0.04, 0.28, { ry: Math.PI / 2 });
  const beam = glow(red, 8),
    halo = soft(red, 0.16),
    pts = [
      [-0.52, -0.14],
      [0.74, -0.14],
      [0.74, 0.28],
      [-0.43, 0.28],
    ],
    hb = createBuilder(g);
  for (let k = 0; k < 3; k++) {
    const [x0, z0] = pts[k],
      [x1, z1] = pts[k + 1],
      l = Math.hypot(x1 - x0, z1 - z0),
      o = {
        rz: Math.PI / 2,
        ry: -Math.atan2(z1 - z0, x1 - x0),
        seg: 8,
        cast: false,
      };
    b.cyl(beam, 0.004, l, (x0 + x1) / 2, yb, (z0 + z1) / 2, o);
    hb.cyl(halo, 0.02, l, (x0 + x1) / 2, yb, (z0 + z1) / 2, o);
    b.geo(beam, new THREE.SphereGeometry(0.011, 8, 6), x1, yb, z1, {
      cast: false,
    });
  }
  hb.finish();
  g.children.filter((m) => m.material === halo).forEach((m) => fx(ctx, m));
  // a shelf over the table: the oscilloscope and the acquisition app
  for (const sx of [-1, 1]) b.box(M.steel, 0.04, 0.62, 0.04, sx * 0.9, y0 + 0.31, -0.44);
  b.box(M.ink, 1.86, 0.025, 0.3, 0, y0 + 0.63, -0.38);
  const ys = y0 + 0.645;
  b.box(L.plasticGrey, 0.4, 0.25, 0.26, -0.5, ys + 0.125, -0.38, {
    round: 0.012,
  }).box(M.ink, 0.24, 0.19, 0.004, -0.56, ys + 0.125, -0.248);
  for (let k = 0; k < 6; k++) b.cyl(M.ink, 0.014, 0.014, -0.38 + (k % 2) * 0.05, ys + 0.06 + Math.floor(k / 2) * 0.06, -0.245, { rx: Math.PI / 2, seg: 10 });
  const S = live(256, 192),
    U = live(512, 320);
  let rows = 48213,
    peak = 0.5;
  mesh(g, new THREE.PlaneGeometry(0.22, 0.17), lit(S.tex, 1.3), -0.56, ys + 0.125, -0.2455, { cast: false });
  monitor(g, b, M, U.tex, 0.42, ys, -0.38, -0.12, 0.6, 0.37, 1.1);
  const drawS = (t) => {
    const c = S.c;
    c.fillStyle = '#04100a';
    c.fillRect(0, 0, 256, 192);
    c.strokeStyle = '#123a24';
    c.lineWidth = 1;
    for (let k = 1; k < 8; k++) {
      c.beginPath();
      c.moveTo(k * 32, 0);
      c.lineTo(k * 32, 192);
      c.stroke();
    }
    for (let k = 1; k < 6; k++) {
      c.beginPath();
      c.moveTo(0, k * 32);
      c.lineTo(256, k * 32);
      c.stroke();
    }
    peak = clamp(peak + (hash(t * 13.7) - 0.5) * 0.05, 0.38, 0.62);
    c.strokeStyle = '#7dffb0';
    c.lineWidth = 2;
    c.beginPath();
    for (let x = 0; x <= 256; x += 3) {
      const u = x / 256,
        y = 160 - 120 * Math.exp(-((u - peak) ** 2) / 0.0035) * (0.9 + 0.1 * Math.sin(t * 6)) - 14 * Math.exp(-((u - peak - 0.2) ** 2) / 0.002) - hash(x * 0.37 + t * 91) * 7;
      x ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.stroke();
  };
  const drawU = (t) => {
    const c = U.c;
    c.fillStyle = '#12151b';
    c.fillRect(0, 0, 512, 320);
    c.fillStyle = '#1d222b';
    c.fillRect(0, 0, 512, 40);
    c.fillStyle = '#d6dde6';
    c.font = `600 18px ${FONT_M}`;
    c.fillText('Acquisition · Qt/PySide6', 16, 26);
    c.fillStyle = '#ff5a4f';
    c.beginPath();
    c.arc(486, 20, 7, 0, 7);
    c.fill();
    c.fillStyle = '#0a0c10';
    c.fillRect(16, 56, 300, 190);
    c.strokeStyle = '#ff7a6e';
    c.lineWidth = 2;
    c.beginPath();
    for (let x = 0; x <= 300; x += 4) {
      const u = x / 300,
        y = 226 - 150 * Math.exp(-((u - peak) ** 2) / 0.004) - hash(x + t * 50) * 6;
      x ? c.lineTo(16 + x, y) : c.moveTo(16, y);
    }
    c.stroke();
    c.fillStyle = '#8f9aa6';
    c.font = `500 15px ${FONT_M}`;
    ['OVERNIGHT RUN', 'SENSOR 3 OF 8', 'CSV EXPORT ON'].forEach((s, i) => c.fillText(s, 334, 78 + i * 26));
    c.fillStyle = '#f2ede2';
    c.font = `600 34px ${FONT_D}`;
    c.fillText(rows.toLocaleString('en-US'), 334, 200);
    c.fillStyle = '#8f9aa6';
    c.font = `500 14px ${FONT_M}`;
    c.fillText('ROWS WRITTEN', 334, 222);
    c.fillStyle = '#1d222b';
    c.fillRect(16, 266, 480, 14);
    c.fillStyle = '#ff7a6e';
    c.fillRect(16, 266, 480 * ((t * 0.03) % 1), 14);
    c.fillStyle = '#8f9aa6';
    c.fillText('LabVIEW rig: retired', 16, 304);
  };
  drawS(0);
  drawU(0);
  S.tex.needsUpdate = U.tex.needsUpdate = true;
  every(ctx, Z, g, 10, (t, k) => {
    drawS(t);
    S.tex.needsUpdate = true;
    rows += 3;
    if (k % 5 === 0) {
      drawU(t);
      U.tex.needsUpdate = true;
    }
  });
  Z.tick.push((t) => {
    halo.opacity = 0.14 + 0.05 * Math.sin(t * 37) * Math.sin(t * 5.3);
  });
  b.finish();
}

export const DIORAMAS = Object.freeze([src, empowerreg, pendar, bose, rtx, aws]);
