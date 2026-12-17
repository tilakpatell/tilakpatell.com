// The Experience station’s working models, the second three: Bose, RTX and
// AWS, his runner’s stations/experience_dioramas.js, converted onto the
// site’s kit, his numbers kept (./dioramas.js has the first three, the
// helpers and the list). His radar, headphones and turbine are the site’s
// matched Meshy set of the same three (public/models/universe/home/
// experience/m-*.glb: the station’s `models`, home/experienceScene.js), his
// own being on his branch alone.
//
//   bose(ctx, Z, g, M, r), rtx(ctx, Z, g, M, r), aws(ctx, Z, g0, M, r) → Promise

import * as THREE from 'three';
import { createBuilder, mesh, glow, canvasTex, seeded, smooth, FONT_D, FONT_M, P } from '../../../../../../lib/three/built/kit';
import { live, every, lit, soft, fx, lathe, hash } from './dioramaParts';

const V = new THREE.Vector3();

// ------------------------------------------------------------------ 3 · Bose: a speaker, headphones, and the one bad log line
export async function bose(ctx, Z, g, M) {
  const L = ctx.L,
    b = createBuilder(g),
    R = seeded(631),
    white = 0xe6e6e6;
  // the speaker on a block, its cones working
  const sp = P.grp(g, -0.66, 0, -0.05, 0.32),
    sb = createBuilder(sp);
  sb.box(M.block, 0.9, 0.62, 0.5, 0, 0.31, 0)
    .box(M.bronze, 0.94, 0.03, 0.54, 0, 0.635, 0)
    .box(L.plasticDark, 0.9, 0.44, 0.3, 0, 0.87, 0, { round: 0.05 })
    .box(M.ink, 0.8, 0.34, 0.01, 0, 0.87, 0.151)
    .box(glow(white, 2), 0.5, 0.008, 0.004, 0, 0.685, 0.153, { cast: false })
    .geo(M.steel, new THREE.TorusGeometry(0.3, 0.014, 8, 32, Math.PI), 0, 1.07, 0)
    .box(M.steel, 0.1, 0.02, 0.05, 0.26, 1.095, 0)
    .cyl(M.steel, 0.016, 0.02, -0.36, 1.0, 0.153, { rx: Math.PI / 2, seg: 10 });
  for (const s of [-1, 1])
    sb.geo(M.steel, new THREE.TorusGeometry(0.135, 0.012, 8, 40), s * 0.21, 0.87, 0.156).cyl(L.rubber, 0.03, 0.012, 0, 0.93 - (s + 1) * 0.06, 0.157, {
      rx: Math.PI / 2,
      seg: 14,
    });
  sb.finish();
  const cones = [-1, 1].map((s) =>
    mesh(
      sp,
      lathe([
        [0, 0.03],
        [0.03, 0.034],
        [0.05, 0.02],
        [0.11, -0.01],
        [0.125, 0.005],
      ]),
      L.rubber,
      s * 0.21,
      0.87,
      0.15,
      { rx: Math.PI / 2 },
    ),
  );
  const rings = Array.from({ length: 5 }, () => fx(ctx, mesh(sp, new THREE.TorusGeometry(0.2, 0.006, 6, 56), soft(white, 0.22), 0, 0.87, 0.2, { cast: false })));
  // the headphones, turning on a column
  b.cyl(M.block, 0.26, 0.82, 0.66, 0.41, 0.42, { seg: 40 }).geo(M.bronze, new THREE.TorusGeometry(0.26, 0.018, 8, 48), 0.66, 0.82, 0.42, { rx: Math.PI / 2 });
  const turn = P.grp(g, 0.66, 0.82, 0.42);
  await ctx.loadModel('phones', { parent: turn, h: 0.72, envI: 1.4 }).catch(() => {
    const fb = createBuilder(turn);
    fb.geo(L.plasticDark, new THREE.TorusGeometry(0.18, 0.02, 8, 32, Math.PI), 0, 0.4, 0);
    for (const s of [-1, 1])
      fb.cyl(L.plasticDark, 0.09, 0.06, s * 0.18, 0.36, 0, {
        rz: Math.PI / 2,
        seg: 20,
      });
    fb.finish();
  });
  // the waterfall of log lines (his lines: a firmware log’s kind, the role’s “firmware debugging” made a picture)
  const Wf = live(384, 832),
    mods = ['fw/dsp', 'fw/bt', 'fw/anc', 'fw/pwr', 'app/ota', 'fw/eq', 'fw/mic'],
    msgs = ['frame ok', 'link quality 92', 'anc filter set', 'battery 81%', 'chunk acked', 'eq preset loaded', 'gain trim +0.5', 'sync ok', 'heartbeat', 'codec aac'];
  b.box(M.ink, 0.86, 1.82, 0.06, 0.02, 1.2, -1.08, { ry: 0.06 }).box(M.block, 0.5, 0.28, 0.3, 0.02, 0.14, -1.08, { ry: 0.06 }).box(M.bronze, 0.9, 0.03, 0.1, 0.02, 0.29, -1.08, { ry: 0.06 });
  mesh(g, new THREE.PlaneGeometry(0.78, 1.69), lit(Wf.tex, 1.15), 0.022, 1.2, -1.048, { ry: 0.06, cast: false });
  const ROWS = 40,
    buf = [];
  let n = 48170,
    since = 0,
    hold = 0,
    badAt = -1;
  const mk = (bad) => {
    n++;
    const s = (n * 37) % 60,
      ms = (n * 613) % 1000;
    return bad
      ? {
          t: `12:04:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')} ERROR fw/dsp: buffer underrun 0x3F`,
          lvl: 3,
        }
      : {
          t: `12:04:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')} ${R() < 0.12 ? 'WARN ' : R() < 0.4 ? 'DEBUG' : 'INFO '} ${mods[(R() * mods.length) | 0]}: ${msgs[(R() * msgs.length) | 0]}`,
          lvl: 0,
        };
  };
  for (let k = 0; k < ROWS; k++) buf.push(mk(false));
  const draw = () => {
    const c = Wf.c;
    c.fillStyle = '#07090c';
    c.fillRect(0, 0, 384, 832);
    c.font = `500 12.5px ${FONT_M}`;
    c.textBaseline = 'middle';
    buf.forEach((l, i) => {
      const y = 34 + i * 19;
      if (l.lvl === 3) {
        c.fillStyle = hold ? 'rgba(255,70,60,.3)' : 'rgba(255,70,60,.14)';
        c.fillRect(0, y - 9.5, 384, 19);
      }
      c.fillStyle = l.lvl === 3 ? '#ff6a5e' : l.t.includes('WARN') ? '#e0a94a' : l.t.includes('DEBUG') ? '#566070' : '#9aa6b4';
      c.fillText(l.t, 8, y, 368);
    });
    c.fillStyle = '#10141a';
    c.fillRect(0, 0, 384, 22);
    c.fillStyle = '#e6e6e6';
    c.font = `600 12px ${FONT_M}`;
    c.fillText(`FIRMWARE LOG · LINE ${n.toLocaleString('en-US')}`, 8, 11);
    c.fillStyle = hold ? '#2a0f0d' : '#10141a';
    c.fillRect(0, 796, 384, 36);
    c.fillStyle = hold ? '#ff8a7e' : '#7d8794';
    c.font = `600 14px ${FONT_M}`;
    c.fillText(hold ? 'STOPPED · THE ONE BAD LINE' : 'STREAMING · 3-PHASE PIPELINE', 8, 814);
    if (hold) {
      c.strokeStyle = '#ff6a5e';
      c.lineWidth = 2;
      c.strokeRect(2, 34 + badAt * 19 - 10, 380, 20);
    }
  };
  draw();
  Wf.tex.needsUpdate = true;
  every(ctx, Z, g, 10, () => {
    if (hold) {
      hold--;
      if (!hold) since = 0;
      draw();
      Wf.tex.needsUpdate = true;
      return;
    }
    since++;
    buf.pop();
    buf.unshift(mk(since === 60));
    badAt = buf.findIndex((l) => l.lvl === 3);
    if (badAt === 18) hold = 32;
    draw();
    Wf.tex.needsUpdate = true;
  });
  Z.tick.push((t, dt) => {
    turn.rotation.y += dt * 0.5;
    const beat = hold ? 0 : 1;
    cones.forEach((c, i) => {
      c.position.z = 0.15 + beat * Math.sin(t * 22 + i) * 0.006 * (1 + Math.sin(t * 3.1));
    });
    rings.forEach((m, k) => {
      const u = (t * 0.45 + k / 5) % 1;
      m.scale.setScalar(0.5 + u * 3.2);
      m.position.z = 0.2 + u * 0.9;
      m.material.opacity = beat * (1 - u) ** 2 * 0.22;
    });
  });
  b.finish();
}

// ------------------------------------------------------------------ 4 · RTX: an engine, the old application, the cloud
export async function rtx(ctx, Z, g, M, r) {
  const L = ctx.L,
    b = createBuilder(g),
    acc = new THREE.Color(r.accent).getHex(),
    hx = r.accent;
  const eng = P.grp(g, -0.38, 0, 0.3, 0.28),
    holder = await ctx.loadModel('turbine', { parent: eng, size: 2.05, envI: 1.4 }).catch(() => null);
  if (holder) {
    g.updateWorldMatrix(true, true);
    const s = new THREE.Box3().setFromObject(holder).getSize(V);
    if (s.x > s.z * 1.15) holder.rotation.y = Math.PI / 2; // the dais group is a quarter turn round, so world x is local z
  } else {
    b.cyl(M.steel, 0.32, 1.7, -0.38, 0.62, 0.3, {
      rz: Math.PI / 2,
      ry: 0.28,
      seg: 24,
      r2: 0.26,
    }).box(L.pYellow, 1.5, 0.08, 0.7, -0.38, 0.2, 0.3, { ry: 0.28 });
  }
  // the old application's cabinet
  const cab = P.grp(g, 1.08, 0, -0.8, -0.5),
    cb = createBuilder(cab),
    face = canvasTex(256, 600, (c, w, h) => {
      c.fillStyle = '#b9b3a2';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#23262b';
      c.fillRect(20, 24, w - 40, 200);
      for (const x of [84, 172]) {
        c.strokeStyle = '#8d949c';
        c.lineWidth = 5;
        c.beginPath();
        c.arc(x, 120, 36, 0, 7);
        c.stroke();
        c.fillStyle = '#5d636b';
        c.beginPath();
        c.arc(x, 120, 10, 0, 7);
        c.fill();
      }
      c.fillStyle = '#23262b';
      c.fillRect(20, 250, w - 40, 70);
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 12; i++) {
          c.fillStyle = (i * 7 + j * 5) % 4 === 0 ? '#e0a94a' : '#3b4048';
          c.fillRect(30 + i * 16.5, 260 + j * 19, 10, 10);
        }
      for (let k = 0; k < 9; k++) {
        c.fillStyle = '#8a8474';
        c.fillRect(20, 350 + k * 24, w - 40, 3);
      }
      c.fillStyle = '#5d584c';
      c.font = `700 22px ${FONT_M}`;
      c.fillText('LEGACY · ON-PREM', 24, h - 22);
    });
  cb.box(L.plasticGrey, 0.62, 1.5, 0.5, 0, 0.75, 0, { round: 0.015 }).box(M.ink, 0.66, 0.05, 0.54, 0, 0.025, 0);
  cb.finish();
  mesh(cab, new THREE.PlaneGeometry(0.56, 1.31), new THREE.MeshStandardMaterial({ map: face, roughness: 0.6, metalness: 0 }), 0, 0.78, 0.2515, { cast: false });
  const lamp = fx(ctx, mesh(cab, new THREE.BoxGeometry(0.03, 0.03, 0.004), new THREE.MeshBasicMaterial({ color: 0xff8a30 }), 0.2, 1.34, 0.254, { cast: false }));
  // the cloud, and workloads rising into it
  const cl = P.grp(g, 0.5, 2.3, -0.5),
    cm = new THREE.MeshStandardMaterial({
      color: 0xdfe8f5,
      roughness: 1,
      metalness: 0,
      emissive: acc,
      emissiveIntensity: 0.2,
    });
  cm.userData.envI = 0.4;
  for (const [x, y, z, s] of [
    [0, 0, 0, 0.34],
    [-0.36, -0.04, 0.04, 0.26],
    [0.36, -0.03, 0, 0.28],
    [0.16, 0.14, -0.06, 0.26],
    [-0.16, 0.12, 0.08, 0.24],
    [-0.6, -0.08, 0, 0.17],
    [0.62, -0.08, 0.04, 0.18],
    [0.02, -0.08, 0.16, 0.24],
  ])
    mesh(cl, new THREE.SphereGeometry(s, 24, 16), cm, x, y, z, { cast: false });
  fx(
    ctx,
    mesh(cl, new THREE.SphereGeometry(0.62, 20, 12), soft(acc, 0.07), 0, 0, 0, {
      cast: false,
    }),
  ).scale.set(1.5, 0.6, 0.8);
  const A = new THREE.Vector3(1.08, 1.54, -0.8),
    Bz = new THREE.Vector3(0.5, 2.12, -0.5),
    N = 9,
    cube = new THREE.BoxGeometry(0.07, 0.07, 0.07),
    work = Array.from({ length: N }, () => fx(ctx, mesh(g, cube, glow(acc, 3.5), 0, 0, 0, { cast: false })));
  // the roadmap: an arc of light on the dais, four milestones along it (his first two his own; the platform and
  // the goals’ year the role’s, its stack and its result)
  const phi = 1.12,
    RA = 1.6;
  b.geo(glow(acc, 3), new THREE.TorusGeometry(RA, 0.011, 6, 80, 2 * phi).rotateZ(Math.PI / 2 - phi), 0, 0.012, 0, { rx: Math.PI / 2, cast: false });
  const platform = r.stack.find((s) => /cloud/i.test(s) && !/migration/i.test(s)) ?? r.stack.at(-1);
  const goals = r.result ? `${r.result[0]} goals` : 'Goals';
  ['Discovery', 'Execution', platform, goals].forEach((s, k) => {
    const a = Math.PI / 2 + phi * (1 - (k * 2) / 3),
      x = Math.cos(a) * RA,
      z = Math.sin(a) * RA;
    b.cyl(M.bronze, 0.055, 0.02, x, 0.01, z, { seg: 16 }).cyl(glow(k === 3 ? 0xffffff : acc, 5), 0.028, 0.006, x, 0.022, z, { seg: 12, cast: false });
    const t = canvasTex(256, 64, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = k === 3 ? '#ffffff' : hx;
      c.font = `700 34px ${FONT_D}`;
      c.fillText(s.toUpperCase(), w / 2, h / 2 + 2, w - 8);
    });
    fx(
      ctx,
      mesh(
        g,
        new THREE.PlaneGeometry(0.5, 0.125),
        new THREE.MeshBasicMaterial({
          map: t,
          transparent: true,
          depthWrite: false,
        }),
        Math.cos(a) * (RA - 0.2),
        0.016,
        Math.sin(a) * (RA - 0.2),
        { rx: -Math.PI / 2, ry: Math.PI / 2 - a, cast: false },
      ),
    );
  });
  Z.tick.push((t) => {
    cl.position.y = 2.3 + Math.sin(t * 0.7) * 0.03;
    lamp.material.color.setScalar(Math.sin(t * 4) > 0.2 ? 1 : 0.12).multiply(new THREE.Color(0xff8a30));
    work.forEach((m, k) => {
      const u = (t * 0.2 + k / N) % 1,
        e = smooth(0, 1, u);
      m.position.lerpVectors(A, Bz, e);
      m.position.x += Math.sin(u * Math.PI) * (0.34 + 0.1 * Math.sin(k * 2.4));
      m.position.z += Math.sin(u * Math.PI) * 0.25 * Math.cos(k * 1.7);
      m.rotation.set(u * 4, u * 5 + k, 0);
      m.scale.setScalar(u < 0.1 ? u * 10 : 1 - 0.75 * smooth(0.7, 1, u));
    });
  });
  b.finish();
}

// ------------------------------------------------------------------ 5 · AWS: a data hall in miniature
export async function aws(ctx, Z, g0, M, r) {
  const g = P.grp(g0, 0, 0, 0, 1.22),
    b = createBuilder(g),
    R = seeded(651),
    acc = new THREE.Color(r.accent).getHex(),
    cold = 0x6fc8ff;
  const tiles = canvasTex(512, 512, (c, w) => {
    c.fillStyle = '#1a1c20';
    c.fillRect(0, 0, w, w);
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 8; i++) {
        c.fillStyle = j === 3 || j === 4 ? '#22262c' : '#1d2024';
        c.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
        if (j === 3 || j === 4) {
          c.fillStyle = '#0c0d10';
          for (let y = 10; y < 60; y += 10)
            for (let x = 10; x < 60; x += 10) {
              c.beginPath();
              c.arc(i * 64 + x, j * 64 + y, 2.2, 0, 7);
              c.fill();
            }
        }
      }
  });
  mesh(
    g,
    new THREE.BoxGeometry(2.5, 0.04, 2.2),
    [
      M.ink,
      M.ink,
      new THREE.MeshStandardMaterial({
        map: tiles,
        roughness: 0.5,
        metalness: 0.3,
      }),
      M.ink,
      M.ink,
      M.ink,
    ],
    0,
    0.02,
    0,
  );
  // two rows of four racks facing a cold aisle
  const F = [live(128, 384), live(128, 384)],
    leds = F.map(() => Array.from({ length: 30 }, () => [R(), R(), R()]));
  const drawF = (k) => {
    const c = F[k].c;
    c.fillStyle = '#050607';
    c.fillRect(0, 0, 128, 384);
    leds[k].forEach((l, i) => {
      const y = 8 + i * 12.4;
      c.fillStyle = '#14171b';
      c.fillRect(6, y, 116, 9.5);
      c.fillStyle = l[0] > 0.12 ? '#39e07a' : '#16301f';
      c.fillRect(12, y + 3, 5, 4);
      c.fillStyle = l[1] > 0.82 ? '#ffb23a' : l[1] > 0.4 ? '#39e07a' : '#16301f';
      c.fillRect(21, y + 3, 5, 4);
      c.fillStyle = l[2] > 0.5 ? '#2a8cff' : '#12233a';
      c.fillRect(110, y + 3, 5, 4);
      c.fillStyle = '#0a0b0d';
      for (let x = 36; x < 104; x += 5) c.fillRect(x, y + 2, 2.4, 5.5);
    });
    F[k].tex.needsUpdate = true;
  };
  drawF(0);
  drawF(1);
  const rear = new THREE.MeshStandardMaterial({
    map: canvasTex(128, 384, (c, w, h) => {
      c.fillStyle = '#15171a';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#060708';
      for (let y = 8; y < h - 4; y += 7)
        for (let x = 8 + (y % 14 ? 3 : 0); x < w - 6; x += 7) {
          c.beginPath();
          c.arc(x, y, 2, 0, 7);
          c.fill();
        }
      c.strokeStyle = '#2c3036';
      c.lineWidth = 4;
      c.strokeRect(2, 2, w - 4, h - 4);
      c.fillStyle = '#3a3f47';
      c.fillRect(w - 16, h / 2 - 14, 6, 28);
    }),
    roughness: 0.5,
    metalness: 0.6,
  });
  const racks = [],
    fills = [];
  for (const row of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const x = -0.63 + i * 0.42,
        z = row * 0.54,
        k = racks.length,
        plan = 0.34 + hash(k * 3.3 + 1) * 0.44;
      b.box(M.ink, 0.36, 1.0, 0.44, x, 0.54, z).box(M.steel, 0.38, 0.025, 0.46, x, 1.052, z).box(M.steel, 0.38, 0.02, 0.46, x, 0.05, z);
      mesh(g, new THREE.PlaneGeometry(0.31, 0.93), lit(F[(i + (row > 0 ? 1 : 0)) % 2].tex, 1.1), x, 0.545, z - row * 0.2215, { ry: row > 0 ? Math.PI : 0, cast: false });
      mesh(g, new THREE.PlaneGeometry(0.32, 0.94), rear, x, 0.545, z + row * 0.2215, { ry: row > 0 ? 0 : Math.PI, cast: false });
      // capacity above the rack: a ghost column to plan, a fill rising to it
      fx(ctx, mesh(g, new THREE.BoxGeometry(0.2, plan, 0.2), soft(acc, 0.07), x, 1.2 + plan / 2, z, { cast: false }));
      b.box(glow(0xffffff, 3), 0.24, 0.006, 0.24, x, 1.2 + plan, z, {
        cast: false,
      }).box(M.steel, 0.24, 0.012, 0.24, x, 1.195, z, { cast: false });
      const f = fx(ctx, mesh(g, new THREE.BoxGeometry(0.16, 1, 0.16), soft(acc, 0.55, 1.5), x, 1.2, z, { cast: false }));
      fills.push({ f, plan, k });
      racks.push([x, z, row]);
    }
  for (const row of [-1, 1]) {
    b.box(M.steel, 1.9, 0.02, 0.14, 0, 1.13, row * 0.54)
      .box(M.steel, 1.9, 0.05, 0.012, 0, 1.15, row * 0.54 - 0.07)
      .box(M.steel, 1.9, 0.05, 0.012, 0, 1.15, row * 0.54 + 0.07);
    for (let k = 0; k < 5; k++)
      b.cyl(M.ink, 0.012, 1.86, 0, 1.15, row * 0.54 - 0.04 + k * 0.02, {
        rz: Math.PI / 2,
        seg: 6,
      });
  }
  b.box(glow(cold, 2.4), 1.72, 0.006, 0.04, 0, 0.043, 0, { cast: false });
  for (const s of [-1, 1])
    b.box(glow(cold, 1.2), 1.72, 0.006, 0.012, 0, 0.043, s * 0.26, {
      cast: false,
    });
  fx(ctx, mesh(g, new THREE.BoxGeometry(1.7, 0.96, 0.5), soft(cold, 0.035), 0, 0.54, 0, { cast: false }));
  // three agents going from rack to rack
  const agents = [acc, 0x6fe3ff, 0xffffff].map((c, j) => {
    const a = P.grp(g, 0, 1.3, 0);
    fx(
      ctx,
      mesh(a, new THREE.SphereGeometry(0.03, 14, 10), glow(c, 5), 0, 0, 0, {
        cast: false,
      }),
    );
    fx(
      ctx,
      mesh(a, new THREE.SphereGeometry(0.085, 14, 10), soft(c, 0.16), 0, 0, 0, {
        cast: false,
      }),
    );
    const scan = fx(
      ctx,
      mesh(a, new THREE.PlaneGeometry(0.3, 0.012), soft(c, 0.8), 0, -0.4, 0, {
        cast: false,
      }),
    );
    return { a, scan, j };
  });
  every(ctx, Z, g, 5, (t, k) => {
    const q = k % 2;
    leds[q].forEach((l) => {
      if (R() < 0.3) l[0] = R();
      if (R() < 0.1) l[1] = R();
      if (R() < 0.4) l[2] = R();
    });
    drawF(q);
  });
  Z.tick.push((t, dt) => {
    fills.forEach(({ f, plan, k }) => {
      const u = (t * 0.06 + k * 0.13) % 1,
        h = Math.max(0.004, plan * smooth(0, 0.62, u) * (1 - smooth(0.94, 1, u)));
      f.scale.y = h;
      f.position.y = 1.2 + h / 2;
    });
    agents.forEach(({ a, scan, j }) => {
      const step = t * 0.42 + j * 1.37,
        i = Math.floor(hash(Math.floor(step) + j * 17) * 8),
        [x, z, row] = racks[i],
        tz = z - row * 0.29,
        e = Math.min(1, dt * 3.2);
      a.position.x += (x - a.position.x) * e;
      a.position.z += (tz - a.position.z) * e;
      a.position.y = 1.12 + Math.sin(t * 2 + j) * 0.02;
      scan.rotation.y = row > 0 ? Math.PI : 0;
      scan.position.y = -0.12 - (step % 1) * 0.9;
      scan.material.opacity = step % 1 < 0.85 ? 0.7 : 0;
    });
  });
  b.finish();
}
