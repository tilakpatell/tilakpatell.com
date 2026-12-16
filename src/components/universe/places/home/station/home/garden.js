// The Home station’s garden, the east wing off the atrium: his runner’s
// stations/home_wings.js (buildGarden), converted onto the site’s kit, his
// numbers kept. The bronze in the pool is the site’s own (the concourse’s
// Meshy bronze, a figure holding up a ringed world: his statue’s subject),
// fetched by name (../stage.js’s loadModel).
//
//   buildGarden(ctx, M) → Promise (the bronze in, or given up)

import * as THREE from 'three';
import { createBuilder, mesh, glow, seeded, S, P } from '../../../../../../lib/three/built/kit';
import { GB, SHELLS } from './plan';
import { SKILLS } from './data';
import { wallPanel } from './surfaces';

const { room, spot, point } = S;

export async function buildGarden(ctx, M) {
  const { L, zones } = ctx,
    Z = zones.garden,
    PM = P.mats(ctx),
    b = createBuilder(Z.group),
    R = seeded(83),
    cx = (GB.x0 + GB.x1) / 2,
    cz = (GB.z0 + GB.z1) / 2,
    H = GB.h,
    grow = 0xf7ffea;
  room(ctx, Z, M.garden, GB, { open: SHELLS.garden.open, ceil: false, roof: false, frame: L.brass });
  // a glass roof on brass beams
  for (let x = GB.x0; x <= GB.x1 + 0.01; x += 3) b.box(L.brass, 0.16, 0.34, GB.z1 - GB.z0, x, H + 0.17, cz);
  for (let z = GB.z0; z <= GB.z1 + 0.01; z += 3) b.box(L.brass, GB.x1 - GB.x0, 0.26, 0.12, cx, H + 0.13, z);
  {
    const gl = mesh(Z.group, new THREE.PlaneGeometry(GB.x1 - GB.x0, GB.z1 - GB.z0), L.glass, cx, H + 0.3, cz, { rx: -Math.PI / 2, cast: false, recv: false });
    ctx.noAO.push(gl);
  }
  for (const [x, z] of [
    [cx - 4.5, cz - 4.5],
    [cx + 4.5, cz - 4.5],
    [cx - 4.5, cz + 4.5],
    [cx + 4.5, cz + 4.5],
  ])
    b.box(L.blackMetal, 0.9, 0.1, 0.3, x, H - 0.5, z).box(glow(grow, 5), 0.8, 0.02, 0.22, x, H - 0.56, z, { cast: false }).cyl(L.blackMetal, 0.01, 0.5, x, H - 0.2, z, { seg: 6, cast: false });
  // the pool, and the bronze in the middle of it
  const lathe = (pts) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), 72);
  b.geo(
    M.stone,
    lathe([
      [2.6, 0],
      [2.6, 0.34],
      [2.66, 0.4],
      [2.98, 0.45],
      [3.05, 0.4],
      [3.05, 0.06],
      [3.1, 0],
    ]),
    cx,
    0,
    cz,
  ).cyl(PM.stonePot, 2.6, 0.04, cx, 0.02, cz, { seg: 48 });
  b.finish();
  const water = mesh(Z.group, new THREE.CircleGeometry(2.62, 64), PM.water, cx, 0.33, cz, { rx: -Math.PI / 2, cast: false });
  const rip = [0, 1, 2].map(() => {
    const m = mesh(Z.group, new THREE.RingGeometry(0.97, 1, 64), new THREE.MeshBasicMaterial({ color: 0x9fe6dc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), cx, 0.336, cz, { rx: -Math.PI / 2, cast: false });
    ctx.noAO.push(m);
    return m;
  });
  Z.tick.push((t) => {
    rip.forEach((m, i) => {
      const k = (t * 0.22 + i / 3) % 1,
        r = 0.45 + k * 2.1;
      m.scale.set(r, r, 1);
      m.material.opacity = 0.22 * Math.sin(k * Math.PI) ** 1.5;
    });
    if (water.material.normalMap) water.material.normalMap.offset.set(t * 0.008, t * 0.005);
  });
  const pb = createBuilder(Z.group);
  pb.cyl(M.stone, 0.62, 0.5, cx, 0.25, cz, { seg: 32 }).cyl(L.brass, 0.66, 0.04, cx, 0.5, cz, { seg: 32 });
  pb.finish();
  await ctx.loadModel('statue', { zone: 'garden', pos: [cx, 0.52, cz], h: 2.9, ry: -Math.PI / 2, envI: 1.3 }).catch(() => null);
  ctx.blocks.push([cx, 0, cz, 3.25]);
  // four raised beds, a tree in each
  const gb = createBuilder(Z.group);
  [
    [-4.8, -4.8],
    [4.8, -4.8],
    [-4.8, 4.8],
    [4.8, 4.8],
  ].forEach(([dx, dz], i) => {
    const x = cx + dx,
      z = cz + dz;
    gb.geo(M.ashlar, new THREE.CylinderGeometry(2.2, 2.26, 0.34, 48, 1, true), x, 0.17, z)
      .geo(M.stone, new THREE.TorusGeometry(2.14, 0.1, 8, 64), x, 0.34, z, { rx: Math.PI / 2, sz: 0.6 })
      .cyl(PM.soil, 2.08, 0.04, x, 0.3, z, { seg: 40, cast: false });
    P.tree(ctx, Z, x + (R() - 0.5) * 0.5, z + (R() - 0.5) * 0.5, { y: 0.3, h: 5.2 + R() * 1.6, seed: 90 + i, block: false, crown: 1.15 + R() * 0.25, ry: R() * 6 });
    P.bedPlanting(ctx, gb, R, x, 0.32, z, 2, { ferns: 5, shrubs: 3, rocks: 4, blooms: 30 });
    ctx.blocks.push([x, 0, z, 2.4]);
    gb.box(L.brass, 0.12, 0.3, 0.12, x - (dx / Math.abs(dx)) * 1.5, 0.5, z - (dz / Math.abs(dz)) * 1.5).box(glow(0xffd9a0, 5), 0.08, 0.16, 0.08, x - (dx / Math.abs(dx)) * 1.5, 0.56, z - (dz / Math.abs(dz)) * 1.5, { cast: false });
  });
  // planted walls either side of the way in, under their lamps
  for (const z of [11.7, 23.1])
    gb.box(M.leafWall, 0.16, 6.4, 4.6, GB.x0 + 0.08, 3.9, z, { tile: 2 })
      .box(L.brass, 0.2, 0.1, 4.8, GB.x0 + 0.1, 0.65, z)
      .box(L.brass, 0.2, 0.1, 4.8, GB.x0 + 0.1, 7.15, z)
      .box(L.blackMetal, 0.3, 0.08, 4.2, GB.x0 + 0.5, 7.5, z)
      .box(glow(grow, 4), 0.2, 0.02, 4, GB.x0 + 0.5, 7.45, z, { cast: false });
  gb.finish();
  P.bench(ctx, Z, cx, GB.z0 + 1.1, 0, { w: 2.6, mat: PM.moss, base: PM.oak });
  P.bench(ctx, Z, cx, GB.z1 - 1.1, Math.PI, { w: 2.6, mat: PM.moss, base: PM.oak });
  for (const z of [14.4, 20.4]) P.plant(ctx, Z, GB.x0 + 1.1, z, { kind: 'fern', r: 0.44, h: 0.7, len: 1.1, n: 20, pot: PM.stonePot });
  for (const z of [cz - 1.6, cz + 1.6]) P.plant(ctx, Z, GB.x1 - 0.9, z, { kind: 'bush', r: 0.4, h: 0.66, size: 0.9, pot: PM.stonePot });
  // fireflies
  {
    const n = 70,
      pos = new Float32Array(n * 3),
      ph = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = GB.x0 + 1 + R() * 16;
      pos[i * 3 + 1] = 0.5 + R() * 4.5;
      pos[i * 3 + 2] = GB.z0 + 1 + R() * 16;
      ph[i] = R() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
    const fm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
      vertexShader:
        'attribute float aPh; uniform float uTime; uniform float uPx; varying float vA; void main(){ vec3 p = position + vec3( sin( uTime * 0.31 + aPh ) * 0.9, sin( uTime * 0.23 + aPh * 1.7 ) * 0.5, cos( uTime * 0.27 + aPh * 0.6 ) * 0.9 ); vA = 0.35 + 0.65 * pow( 0.5 + 0.5 * sin( uTime * 1.3 + aPh * 3.0 ), 3.0 ); vec4 mv = modelViewMatrix * vec4( p, 1.0 ); gl_PointSize = uPx * 22.0 / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vA; void main(){ float d = length( gl_PointCoord - 0.5 ); gl_FragColor = vec4( vec3( 1.0, 0.92, 0.45 ) * smoothstep( 0.5, 0.0, d ) * vA * 1.4, 1.0 ); }',
    });
    const pts = new THREE.Points(g, fm);
    pts.frustumCulled = false;
    Z.group.add(pts);
    ctx.noAO.push(pts);
    ctx.noProbe.push(pts);
    Z.tick.push((t) => {
      fm.uniforms.uTime.value = t;
      fm.uniforms.uPx.value = ctx.px || 1;
    });
  }
  // skills on the walls (the site’s three rows: homeWords.js’s skill0 … skill2)
  for (const i of [0, 1, 2]) wallPanel(ctx, `skill${i}`, { kicker: 'Skills', title: SKILLS[i].label, accent: '#b9e28a', bullets: false, body: 0.054, lines: [SKILLS[i].items.join(' · ')] });
  Z.rig = {
    spots: [
      spot([cx - 1.5, H - 0.4, cz - 2], [cx, 1.6, cz], 1500, { c: 0xfff1d6, a: 0.5, pen: 0.6, d: 14 }),
      spot([cx - 4.5, H - 0.7, cz - 4.5], [cx - 4.8, 0, cz - 4.8], 560, { c: grow, a: 0.62, d: 13 }),
      spot([cx + 4.5, H - 0.7, cz + 4.5], [cx + 4.8, 0, cz + 4.8], 560, { c: grow, a: 0.62, d: 13 }),
      spot([cx + 4.5, H - 0.7, cz - 4.5], [cx + 4.8, 0, cz - 4.8], 560, { c: grow, a: 0.62, d: 13 }),
    ],
    points: [point([cx - 4.5, H - 1.2, cz + 4.5], 90, { c: grow, d: 13 }), point([cx, 0.9, cz - 2.2], 16, { c: 0x8fe6da, d: 6 }), point([GB.x0 + 1.4, 5.2, 11.7], 50, { c: grow, d: 9 }), point([GB.x0 + 1.4, 5.2, 23.1], 50, { c: grow, d: 9 })],
  };
}
