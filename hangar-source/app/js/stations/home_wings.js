// Home station, the four wings off the atrium: cantina (west), garden (east), observation gallery (south-east), screen room (south).
import * as THREE from 'three';
import { Builder, mesh, glow, screenMat, hot, TAU } from '../kit.js';
import { canvasTex, wrapText, FONT_D, FONT_M, rng } from '../tex.js';
import { room, panel, spot, point, T as WT } from '../shell.js';
import * as P from '../props.js';
import { PROFILE, SKILLS, FOCUS, ROLES, WORLDS } from '../content.js';
import { ACC, ACCH, CB, GB, SB, OB, hole, mark, postcard, candle } from './home_plan.js';

// ------------------------------------------------------------------ cantina
const DRINKS = [
  ['Blue milk', 'Star Wars', 'One blue milk, cold. Mind the moustache.'], ['Butterbeer', 'Hogwarts', 'Butterbeer, foam on top. It warms you right through.'],
  ['A cordial of Imladris', 'Middle-earth', 'A cordial of Imladris. A sip is enough for a long road.'], ['Coffee, black', 'The Office', 'Coffee, black, from the break room’s pot. It is what it is.'],
  ['The house tonic', 'The concourse', 'The house tonic. It glows a little. That is normal here.'],
];
export function buildCantina(ctx, M) {
  const { L, zones } = ctx, Z = zones.cantina, PM = P.mats(ctx), b = new Builder(Z.group), R = rng(71), amber = 0xffae5c, flame = glow(0xffb060, 9);
  room(ctx, Z, M.cantina, CB, { open: { e: [hole(15.4, 19.4, 3.8)] }, cove: 0xff9a3c, coveI: 2.2, coveIn: .35, skirt: PM.darkwood, frame: L.brass });
  for (let z = CB.z0 + 1.5; z < CB.z1; z += 3) b.box(PM.darkwood, CB.x1 - CB.x0, .3, .26, (CB.x0 + CB.x1) / 2, CB.h - .15, z);
  for (const x of [CB.x0 + 4.5, CB.x1 - 4.5]) b.box(PM.darkwood, .3, .36, CB.z1 - CB.z0, x, CB.h - .18, (CB.z0 + CB.z1) / 2);
  // the bar: built against the west wall in its own frame, x along the wall, z out into the room
  const bg = P.grp(Z.group, CB.x0, 0, 17.4, Math.PI / 2), bb = new Builder(bg), W = (lx, lz) => [CB.x0 + lz, 17.4 - lx];
  bb.box(PM.darkwood, 5.5, 1.0, .46, 0, .5, .23).box(M.slate, 5.6, .04, .52, 0, 1.02, .26, { tile: 2 });
  mesh(bg, new THREE.PlaneGeometry(5.2, 2.3), PM.mirror, 0, 2.25, .035, { cast: false });
  for (const y of [1.55, 2.15, 2.75]) { bb.box(PM.darkwood, 5.24, .035, .27, 0, y, .17).box(glow(0xff9a3c, 1.6), 5.2, .012, .012, 0, y - .024, .3, { cast: false }); P.bottles(ctx, bb, R, -2.55, 2.55, y + .018, .17); }
  P.bottles(ctx, bb, R, -2.6, 2.6, 1.04, .2, { gap: .3 });
  for (const x of [-2.72, 2.72]) bb.box(L.brass, .08, 2.5, .34, x, 2.25, .17); bb.box(PM.darkwood, 5.7, .24, .44, 0, 3.55, .22).box(L.brass, 5.74, .03, .47, 0, 3.42, .23);
  // counter: walnut front in brass-edged panels, a slate top, a foot rail, a strip of amber light under the lip
  bb.box(PM.darkwood, 5.2, 1.06, .62, 0, .53, 2.35).box(M.slate, 5.5, .06, .86, 0, 1.09, 2.38, { tile: 2 }).box(L.brass, 5.5, .02, .03, 0, 1.05, 2.8);
  for (let k = 0; k < 5; k++) { const x = -2.08 + k * 1.04; bb.box(PM.oak, .9, .78, .02, x, .56, 2.67).box(L.brass, .94, .02, .024, x, .96, 2.67).box(L.brass, .94, .02, .024, x, .16, 2.67); }
  bb.cyl(L.brass, .026, 5.2, 0, .2, 2.86, { rz: Math.PI / 2, seg: 12 }); for (const x of [-2.4, 0, 2.4]) bb.box(L.brass, .03, .2, .2, x, .1, 2.78);
  bb.box(glow(0xff9a3c, 2.5), 5.1, .014, .014, 0, 1.045, 2.72, { cast: false });
  // on the counter: taps, glasses, a candle or two
  for (const x of [-.5, 0, .5]) bb.geo(L.brass, new THREE.LatheGeometry([[.05, 0], [.05, .02], [.018, .04], [.018, .3], [.03, .34], [0, .36]].map(p => new THREE.Vector2(p[0], p[1])), 14), x, 1.12, 2.2).box(L.blackMetal, .024, .1, .05, x, 1.42, 2.24);
  for (let k = 0; k < 9; k++) { const x = -2.4 + R() * 4.8, z = 2.15 + R() * .5; if (Math.abs(x) < .8 && z < 2.4) continue; bb.geo(PM.bottle[5], new THREE.CylinderGeometry(.034, .028, .11, 12, 1, true), x, 1.175, z, { cast: false }); }
  candle(ctx, bb, flame, -1.7, 1.12, 2.5); candle(ctx, bb, flame, 1.9, 1.12, 2.45);
  bb.finish(); P.block(ctx, ...W(0, 2.35), Math.PI / 2, 5.4, .5);
  for (let k = 0; k < 5; k++) { const [x, z] = W(-2 + k, 3.25); P.stool(ctx, Z, x, z); }
  const lampsAt = [-1.6, 0, 1.6].map(lx => { const [x, z] = W(lx, 2.4); return P.pendant(ctx, Z, x, 2.5, z, CB.h - .3, { c: amber, r: .2 }); });
  // the house's sign, in light, over the bar
  const neon = canvasTex(1024, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.font = `italic 600 150px Georgia, "Times New Roman", serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ff9a3c'; c.shadowBlur = 34; c.fillStyle = '#ffd9a8'; c.fillText('Off the clock', w / 2, h / 2); c.shadowBlur = 8; c.fillText('Off the clock', w / 2, h / 2); });
  { const m = mesh(bg, new THREE.PlaneGeometry(3.4, .85), screenMat(neon, 2.4, { additive: true, side: THREE.FrontSide }), 0, 4.2, .06, { cast: false }); ctx.noAO.push(m); }
  let di = 0;
  hot(ctx, 'cantina', bg, [5.4, 1.5, 1.2], [0, 1.1, 2.4], 'Order at the bar', () => { const d = DRINKS[di++ % DRINKS.length]; mark(ctx, 'bar');
    ctx.act.card({ accent: '#ffae5c', kicker: 'What will it be?', title: 'The bar', sub: 'Something from every world, and the house’s own.', stack: [], lines: DRINKS.map(q => `${q[0]} (${q[1]})`) }); return d[2]; }, 7, [0, 1.3, 0]);
  // a runner from the door to the bar, two timber posts carrying the beams
  P.rug(ctx, Z, M.wineRug, -32.4, 17.4, 9.6, 2.4);
  for (const z of [14.9, 19.9]) { b.box(PM.darkwood, .26, CB.h - .3, .26, -31.6, (CB.h - .3) / 2, z).box(L.brass, .32, .12, .32, -31.6, .06, z).box(L.brass, .32, .08, .32, -31.6, 3.2, z); P.sconce(ctx, b, -31.6 + .13, 2.3, z, Math.PI / 2, { c: amber, i: 5 }); ctx.blocks.push([-31.6, 0, z, .36]); }
  // barrels, booths, tables
  P.barrel(ctx, Z, -42.2, 9.3); P.barrel(ctx, Z, -41.3, 9.25, { ry: 1 }); P.barrel(ctx, Z, -41.75, 9.3, { y: .93, ry: 2 });
  const tables = [[-31.8, 10.6, 0], [-36.4, 12.2, 1], [-31.8, 24.2, 0], [-36.4, 22.6, 1], [-28.2, 21.4, 1]], tb = new Builder(Z.group), lit = [];
  P.sofa(ctx, Z, -31.8, 9.02, 0, { w: 2.8, mat: PM.oxblood, base: PM.darkwood }); P.sofa(ctx, Z, -31.8, 25.78, Math.PI, { w: 2.8, mat: PM.oxblood, base: PM.darkwood });
  tables.forEach(([x, z, free], i) => {
    P.roundTable(ctx, Z, x, z, { r: .5, h: .74, top: PM.darkwood }); candle(ctx, tb, flame, x + .12, .74, z - .1); lit.push(P.pendant(ctx, Z, x, 2.25, z, CB.h - .3, { c: amber, r: .19, i: 7 }));
    const n = free ? 3 : 2; for (let k = 0; k < n; k++) { const a = free ? k * TAU / 3 + i : (z < 17 ? .5 + k * 2.14 : -.5 - k * 2.14); P.stool(ctx, Z, x + Math.cos(a) * .86, z + Math.sin(a) * .86, { h: .5, seat: PM.oxblood }); }
    for (let k = 0; k < 2; k++) { const a = R() * TAU; tb.geo(PM.bottle[5], new THREE.CylinderGeometry(.034, .028, .11, 12, 1, true), x + Math.cos(a) * .25, .795, z + Math.sin(a) * .25, { cast: false }); }
  });
  tb.finish();
  postcard(ctx, Z, 1, -36.5, .742, 12.4, .7); postcard(ctx, Z, 2, -31.6, .742, 24.35, -.4); postcard(ctx, Z, 3, -28.3, .742, 21.2, 2.2);
  for (const z of [9.5, 25.3]) P.plant(ctx, Z, -26.3, z, { kind: 'palm', trunk: 1.7, r: .38, h: .58, pot: L.brass, seed: z | 0 });
  for (const [x, z, ry] of [[-28, CB.z0 + .02, 0], [-36, CB.z0 + .02, 0], [-28, CB.z1 - .02, Math.PI], [-36.4, CB.z1 - .02, Math.PI], [CB.x1 - .02, 11.5, -Math.PI / 2], [CB.x1 - .02, 23.3, -Math.PI / 2]]) P.sconce(ctx, b, x, 2.6, z, ry, { c: amber, i: 5 });
  b.finish();
  panel(ctx, Z, 'n', CB, -39.2, 2.6, 2.7, 2.7, { kicker: 'After hours', title: 'Off the clock', accent: '#ffae5c', bullets: false, body: .058, lines: [PROFILE.offClock.replace('Off the clock: ', '')],
    card: { kicker: 'After hours', title: 'Off the clock', stack: ['Game Boy emulators', 'Open source', 'Star Wars'], lines: [PROFILE.offClock.replace('Off the clock: ', '')], links: [['The Game Boy emulator', 'https://tilakpatell.com/projects/gameboy-emulator']] } });
  Z.rig = {
    spots: [spot([-37.6, 4.6, 17.4], [-41.6, 1.3, 17.4], 900, { c: 0xffc27a, a: 1.0, d: 10 }), spot([-33, 4.7, 11.4], [-33.6, 0, 11.4], 700, { c: 0xffc27a, a: 1.0, d: 9 }), spot([-33, 4.7, 23.4], [-33.6, 0, 23.2], 700, { c: 0xffc27a, a: 1.0, d: 9 }), spot([-28, 4.7, 17.4], [-30.5, 0, 17.4], 600, { c: 0xffd9a8, a: 1.0, d: 9 })],
    points: [point([lampsAt[1][0], 2.2, lampsAt[1][2]], 70, { c: amber, d: 10 }), point([CB.x0 + 1.4, 2.4, 17.4], 46, { c: 0xff9a3c, d: 8 }), point([-34, 2.6, 11], 70, { c: amber, d: 11 }), point([-34, 2.6, 23.8], 70, { c: amber, d: 11 })],
  };
  void lit; void ACC;
}

// ------------------------------------------------------------------ garden
export async function buildGarden(ctx, M) {
  const { L, zones } = ctx, Z = zones.garden, PM = P.mats(ctx), b = new Builder(Z.group), R = rng(83), cx = (GB.x0 + GB.x1) / 2, cz = (GB.z0 + GB.z1) / 2, H = GB.h, grow = 0xf7ffea;
  room(ctx, Z, M.garden, GB, { open: { w: [hole(15.4, 19.4, 3.8)], e: [{ a: 9.9, b: 15.4, y0: .9, y1: 8.2, kind: 'window', pitch: 2.75 }, { a: 19.4, b: 24.9, y0: .9, y1: 8.2, kind: 'window', pitch: 2.75 }] }, ceil: false, roof: false, frame: L.brass });
  // a glass roof on brass beams
  for (let x = GB.x0; x <= GB.x1 + .01; x += 3) b.box(L.brass, .16, .34, GB.z1 - GB.z0, x, H + .17, cz); for (let z = GB.z0; z <= GB.z1 + .01; z += 3) b.box(L.brass, GB.x1 - GB.x0, .26, .12, cx, H + .13, z);
  { const gl = mesh(Z.group, new THREE.PlaneGeometry(GB.x1 - GB.x0, GB.z1 - GB.z0), L.glass, cx, H + .3, cz, { rx: -Math.PI / 2, cast: false, recv: false }); ctx.noAO.push(gl); }
  for (const [x, z] of [[cx - 4.5, cz - 4.5], [cx + 4.5, cz - 4.5], [cx - 4.5, cz + 4.5], [cx + 4.5, cz + 4.5]]) b.box(L.blackMetal, .9, .1, .3, x, H - .5, z).box(glow(grow, 5), .8, .02, .22, x, H - .56, z, { cast: false }).cyl(L.blackMetal, .01, .5, x, H - .2, z, { seg: 6, cast: false });
  // the pool, and the bronze in the middle of it
  const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 72);
  b.geo(M.stone, lathe([[2.6, 0], [2.6, .34], [2.66, .4], [2.98, .45], [3.05, .4], [3.05, .06], [3.1, 0]]), cx, 0, cz).cyl(PM.stonePot, 2.6, .04, cx, .02, cz, { seg: 48 });
  b.finish();
  const water = mesh(Z.group, new THREE.CircleGeometry(2.62, 64), PM.water, cx, .33, cz, { rx: -Math.PI / 2, cast: false });
  const rip = [0, 1, 2].map(i => { const m = mesh(Z.group, new THREE.RingGeometry(.97, 1, 64), new THREE.MeshBasicMaterial({ color: 0x9fe6dc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), cx, .336, cz, { rx: -Math.PI / 2, cast: false }); ctx.noAO.push(m); return m; });
  Z.tick.push(t => { rip.forEach((m, i) => { const k = (t * .22 + i / 3) % 1, r = .45 + k * 2.1; m.scale.set(r, r, 1); m.material.opacity = .22 * Math.sin(k * Math.PI) ** 1.5; }); if (water.material.normalMap) water.material.normalMap.offset.set(t * .008, t * .005); });
  const pb = new Builder(Z.group); pb.cyl(M.stone, .62, .5, cx, .25, cz, { seg: 32 }).cyl(L.brass, .66, .04, cx, .5, cz, { seg: 32 }); pb.finish();
  await ctx.loadModel('statue', { zone: 'garden', pos: [cx, .52, cz], h: 2.9, ry: -Math.PI / 2, envI: 1.3 }).catch(e => console.warn('statue model unavailable', e));
  ctx.blocks.push([cx, 0, cz, 3.25]);
  // four raised beds, a tree in each
  const gb = new Builder(Z.group);
  [[-4.8, -4.8], [4.8, -4.8], [-4.8, 4.8], [4.8, 4.8]].forEach(([dx, dz], i) => { const x = cx + dx, z = cz + dz;
    gb.geo(M.ashlar, new THREE.CylinderGeometry(2.2, 2.26, .34, 48, 1, true), x, .17, z).geo(M.stone, new THREE.TorusGeometry(2.14, .1, 8, 64), x, .34, z, { rx: Math.PI / 2, sz: .6 }).cyl(PM.soil, 2.08, .04, x, .3, z, { seg: 40, cast: false });
    P.tree(ctx, Z, x + (R() - .5) * .5, z + (R() - .5) * .5, { y: .3, h: 5.2 + R() * 1.6, seed: 90 + i, block: false, crown: 1.15 + R() * .25, ry: R() * 6 });
    P.bedPlanting(ctx, gb, R, x, .32, z, 2, { ferns: 5, shrubs: 3, rocks: 4, blooms: 30 }); ctx.blocks.push([x, 0, z, 2.4]);
    gb.box(L.brass, .12, .3, .12, x - dx / Math.abs(dx) * 1.5, .5, z - dz / Math.abs(dz) * 1.5).box(glow(0xffd9a0, 5), .08, .16, .08, x - dx / Math.abs(dx) * 1.5, .56, z - dz / Math.abs(dz) * 1.5, { cast: false });
  });
  // planted walls either side of the way in, under their lamps
  for (const z of [11.7, 23.1]) { gb.box(M.leafWall, .16, 6.4, 4.6, GB.x0 + .08, 3.9, z, { tile: 2 }).box(L.brass, .2, .1, 4.8, GB.x0 + .1, .65, z).box(L.brass, .2, .1, 4.8, GB.x0 + .1, 7.15, z).box(L.blackMetal, .3, .08, 4.2, GB.x0 + .5, 7.5, z).box(glow(grow, 4), .2, .02, 4, GB.x0 + .5, 7.45, z, { cast: false }); }
  gb.finish();
  P.bench(ctx, Z, cx, GB.z0 + 1.1, 0, { w: 2.6, mat: PM.moss, base: PM.oak }); P.bench(ctx, Z, cx, GB.z1 - 1.1, Math.PI, { w: 2.6, mat: PM.moss, base: PM.oak });
  for (const z of [14.4, 20.4]) P.plant(ctx, Z, GB.x0 + 1.1, z, { kind: 'fern', r: .44, h: .7, len: 1.1, n: 20, pot: PM.stonePot });
  for (const z of [cz - 1.6, cz + 1.6]) P.plant(ctx, Z, GB.x1 - .9, z, { kind: 'bush', r: .4, h: .66, size: .9, pot: PM.stonePot });
  // fireflies
  { const n = 70, pos = new Float32Array(n * 3), ph = new Float32Array(n); for (let i = 0; i < n; i++) { pos[i * 3] = GB.x0 + 1 + R() * 16; pos[i * 3 + 1] = .5 + R() * 4.5; pos[i * 3 + 2] = GB.z0 + 1 + R() * 16; ph[i] = R() * 100; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
    const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
      vertexShader: 'attribute float aPh; uniform float uTime; uniform float uPx; varying float vA; void main(){ vec3 p = position + vec3( sin( uTime * 0.31 + aPh ) * 0.9, sin( uTime * 0.23 + aPh * 1.7 ) * 0.5, cos( uTime * 0.27 + aPh * 0.6 ) * 0.9 ); vA = 0.35 + 0.65 * pow( 0.5 + 0.5 * sin( uTime * 1.3 + aPh * 3.0 ), 3.0 ); vec4 mv = modelViewMatrix * vec4( p, 1.0 ); gl_PointSize = uPx * 22.0 / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vA; void main(){ float d = length( gl_PointCoord - 0.5 ); gl_FragColor = vec4( vec3( 1.0, 0.92, 0.45 ) * smoothstep( 0.5, 0.0, d ) * vA * 1.4, 1.0 ); }' });
    const pts = new THREE.Points(g, fm); pts.frustumCulled = false; Z.group.add(pts); ctx.noAO.push(pts); ctx.noProbe.push(pts); Z.tick.push(t => { fm.uniforms.uTime.value = t; fm.uniforms.uPx.value = ctx.px || 1; }); }
  // skills on the walls
  const sk = (i, side, a) => panel(ctx, Z, side, GB, a, 3.1, 2.9, 2.5, { kicker: 'Skills', title: SKILLS[i].label, accent: '#b9e28a', bullets: false, body: .054, lines: [SKILLS[i].items.join(' · ')],
    card: { kicker: 'Skills', title: SKILLS[i].label, stack: [], lines: SKILLS[i].items, links: [['The résumé, by skill', 'https://tilakpatell.com/resume']] } });
  sk(0, 'n', cx); sk(1, 'e', cz); sk(2, 's', cx);
  Z.rig = {
    spots: [spot([cx - 1.5, H - .4, cz - 2], [cx, 1.6, cz], 1500, { c: 0xfff1d6, a: .5, pen: .6, d: 14 }), spot([cx - 4.5, H - .7, cz - 4.5], [cx - 4.8, 0, cz - 4.8], 560, { c: grow, a: .62, d: 13 }), spot([cx + 4.5, H - .7, cz + 4.5], [cx + 4.8, 0, cz + 4.8], 560, { c: grow, a: .62, d: 13 }), spot([cx + 4.5, H - .7, cz - 4.5], [cx + 4.8, 0, cz - 4.8], 560, { c: grow, a: .62, d: 13 })],
    points: [point([cx - 4.5, H - 1.2, cz + 4.5], 90, { c: grow, d: 13 }), point([cx, .9, cz - 2.2], 16, { c: 0x8fe6da, d: 6 }), point([GB.x0 + 1.4, 5.2, 11.7], 50, { c: grow, d: 9 }), point([GB.x0 + 1.4, 5.2, 23.1], 50, { c: grow, d: 9 })],
  };
}

// ------------------------------------------------------------------ observation gallery
export function buildGallery(ctx, M) {
  const { L, zones } = ctx, Z = zones.gallery, PM = P.mats(ctx), b = new Builder(Z.group), R = rng(97), cool = 0x7fb2ff;
  room(ctx, Z, M.gallery, OB, { open: { n: [hole(15, 19, 3.6)], s: [{ a: 10.2, b: 24.2, y0: .55, y1: 6.1, kind: 'window', pitch: 3.5 }], e: [{ a: 28.6, b: 38.6, y0: .55, y1: 6.1, kind: 'window', pitch: 3.33 }] }, cove: cool, coveI: 5, coveIn: .5, skirt: L.brass, frame: L.brass });
  // a strip of light under each sill, a brass rail in front of the glass
  b.box(glow(cool, 3), 13.6, .02, .03, 17.2, .5, OB.z1 - .03, { cast: false }).box(glow(cool, 3), .03, .02, 9.6, OB.x1 - .03, .5, 33.6, { cast: false });
  b.cyl(L.brass, .025, 13.8, 17.2, 1.02, OB.z1 - .5, { rz: Math.PI / 2, seg: 10 }).cyl(L.brass, .025, 9.8, OB.x1 - .5, 1.02, 33.6, { rx: Math.PI / 2, seg: 10 });
  for (let x = 10.4; x <= 24.1; x += 2.28) b.cyl(L.brass, .02, 1.02, x, .51, OB.z1 - .5, { seg: 8 }); for (let z = 28.8; z <= 38.5; z += 2.4) b.cyl(L.brass, .02, 1.02, OB.x1 - .5, .51, z, { seg: 8 });
  // loungers in pairs, turned to the windows, a side table between each pair
  const pair = (x, z, ry, card) => { const dx = Math.cos(ry) * .78, dz = -Math.sin(ry) * .78; P.armchair(ctx, Z, x - dx, z - dz, ry, { mat: PM.navy, base: PM.darkwood }); P.armchair(ctx, Z, x + dx, z + dz, ry, { mat: PM.navy, base: PM.darkwood });
    const tx = x + Math.sin(ry) * .2, tz = z + Math.cos(ry) * .2; P.roundTable(ctx, Z, tx, tz, { r: .24, h: .52, top: L.brass }); if (card != null) postcard(ctx, Z, card, tx, .522, tz, ry + .5); else { const tb = new Builder(Z.group); P.books(ctx, tb, R, tx, .52, tz, 2); tb.finish(); } };
  pair(13.4, 37.2, 0, 4); pair(18.6, 37.2, 0, null); pair(23, 31.4, Math.PI / 2, 5);
  P.rug(ctx, Z, M.wineRug, 16, 36.9, 9.4, 3); P.telescope(ctx, Z, 23.3, 37.6, .72, { tilt: .12 });
  hot(ctx, 'gallery', Z.group, [1.4, 2, 1.4], [23.3, 1.1, 37.6], 'Look through the telescope', () => { mark(ctx, 'scope'); ctx.act.fly([22.75, 1.56, 36.97], [22.75 + .55 * 40, 1.56 - .2 * 40, 36.97 + .67 * 40]);
    ctx.act.card({ accent: '#9fd0ff', kicker: 'Through the glass', title: 'Out of the windows', stack: [], lines: ['The planet turns below the station. Beyond the home system lie thirteen worlds, one for each thing loved off the clock.', WORLDS.map(w => w[1]).join(' · ')] }); }, 6, [0, 1.3, 0]);
  // the globe of light on its stand
  const gx = 12.3, gz = 30.3; b.geo(L.brass, new THREE.LatheGeometry([[.5, 0], [.5, .04], [.12, .1], [.06, .3], [.06, .86], [.16, .92], [.2, 1.0]].map(p => new THREE.Vector2(p[0], p[1])), 28), gx, 0, gz);
  b.geo(L.brass, new THREE.TorusGeometry(1.12, .03, 8, 72, Math.PI), gx, 2.1, gz, { rz: -Math.PI / 2 + .4 }); ctx.blocks.push([gx, 0, gz, 1.2]);
  const gt = canvasTex(1024, 512, (c, w, h) => { c.fillStyle = '#04101e'; c.fillRect(0, 0, w, h); const Rr = rng(4); c.strokeStyle = 'rgba(159,208,255,.32)'; c.lineWidth = 1; for (let k = 1; k < 12; k++) { c.beginPath(); c.moveTo(0, h * k / 12); c.lineTo(w, h * k / 12); c.stroke(); } for (let k = 0; k < 24; k++) { c.beginPath(); c.moveTo(w * k / 24, 0); c.lineTo(w * k / 24, h); c.stroke(); }
    for (let k = 0; k < 22; k++) { const x = Rr() * w, y = h * (.18 + Rr() * .64); for (let q = 0; q < 26; q++) { const a = Rr() * TAU, d = Rr() * 60, r = 10 + Rr() * 34; c.fillStyle = 'rgba(159,208,255,.07)'; for (const ox of [-w, 0, w]) { c.beginPath(); c.ellipse(x + ox + Math.cos(a) * d * 1.6, y + Math.sin(a) * d, r * 1.5, r, 0, 0, 7); c.fill(); } } }
    WORLDS.forEach((wd, i) => { const x = (i * 197 + 60) % w, y = h * (.2 + (i * 53 % 60) / 100); c.fillStyle = wd[2]; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); c.strokeStyle = wd[2]; c.beginPath(); c.arc(x, y, 15, 0, 7); c.stroke(); }); });
  const globe = mesh(Z.group, new THREE.SphereGeometry(1.05, 48, 32), new THREE.MeshBasicMaterial({ map: gt, color: new THREE.Color(1.1, 1.2, 1.5), transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }), gx, 2.1, gz, { cast: false }); globe.rotation.z = .4; ctx.noAO.push(globe);
  mesh(Z.group, new THREE.SphereGeometry(.98, 32, 20), L.plain({ color: 0x05101c, metalness: 0, roughness: .2 }), gx, 2.1, gz, { cast: false });
  Z.tick.push((t, dt) => { globe.rotation.y += dt * .12; });
  for (const [x, z] of [[10, 38.6], [10, 28.6]]) P.plant(ctx, Z, x, z, { kind: 'palm', trunk: 1.4, r: .36, h: .56, pot: L.brass, seed: z | 0 });
  b.finish();
  const wl = canvasTex(1024, 1130, (c, w, h) => { c.fillStyle = '#060a10'; c.fillRect(0, 0, w, h); c.fillStyle = '#9fd0ff'; c.fillRect(0, 0, w, 12); c.font = `500 28px ${FONT_M}`; c.fillText('13 WORLDS BEYOND THE HOME SYSTEM', 56, 88); c.fillStyle = '#f2f6fa'; c.font = `700 84px ${FONT_D}`; c.fillText('Out of the windows', 54, 184);
    WORLDS.forEach((wd, i) => { const y = 280 + i * 62; c.fillStyle = wd[2]; c.beginPath(); c.arc(72, y - 12, 11, 0, 7); c.fill(); c.fillStyle = '#eef3f8'; c.font = `600 38px ${FONT_D}`; c.fillText(wd[0], 104, y); c.fillStyle = '#93a4b6'; c.font = `500 24px ${FONT_M}`; c.textAlign = 'right'; c.fillText(wd[1].toUpperCase(), w - 56, y - 2); c.textAlign = 'left'; }); });
  panel(ctx, Z, 'w', OB, 34.2, 2.85, 3.1, 3.42, { title: 'Out of the windows', accent: '#9fd0ff', card: { kicker: '13 worlds beyond the home system', title: 'Out of the windows', stack: [], lines: WORLDS.map(w => `${w[0]} · ${w[1]}`) } }, { tex: wl });
  Z.rig = {
    spots: [spot([gx, 6.7, gz], [gx, 1, gz], 360, { c: 0x9fd0ff, a: .6, d: 9 }), spot([12.6, 6.4, 34.2], [OB.x0, 2.8, 34.2], 280, { a: .75, d: 9 }), spot([16, 6.7, 35.4], [16, 0, 37], 700, { c: 0xffe2bd, a: 1.0, d: 10 }), spot([21.2, 6.7, 31.4], [22.8, 0, 31.4], 520, { c: 0xffe2bd, a: .9, d: 10 })],
    points: [point([gx, 2.1, gz], 70, { c: 0x9fd0ff, d: 10 }), point([17.2, 5.2, 36.4], 130, { c: 0xa9c8ff, d: 13 }), point([22, 5.2, 32], 100, { c: 0xa9c8ff, d: 12 }), point([15, 4.6, 30], 80, { c: 0xffe2bd, d: 11 })],
  };
  void WT;
}

// ------------------------------------------------------------------ screen room
export function buildScreen(ctx, M) {
  const { L, zones } = ctx, Z = zones.screen, PM = P.mats(ctx), b = new Builder(Z.group), SW = 10, SH = 6.25, sy = 4.45, zs = SB.z1 - .12;
  room(ctx, Z, M.screen, SB, { open: { n: [hole(-2.5, 2.5, 4.2)] }, skirt: L.brass, frame: L.brass });
  // the screen in a brass frame, wine curtains drawn back either side
  b.box(L.blackMetal, SW + .5, SH + .5, .1, 0, sy, SB.z1 - .06).box(L.brass, SW + .7, .12, .16, 0, sy + SH / 2 + .3, zs).box(L.brass, SW + .7, .12, .16, 0, sy - SH / 2 - .3, zs).box(L.brass, .12, SH + .7, .16, -SW / 2 - .3, sy, zs).box(L.brass, .12, SH + .7, .16, SW / 2 + .3, sy, zs);
  for (const s of [-1, 1]) { for (let k = 0; k < 11; k++) b.cyl(PM.wine, .14, 8.2, s * (5.75 + k * .2), 4.1, SB.z1 - .22 - (k % 2) * .1, { seg: 10, tile: .5 }); b.cyl(L.brass, .03, 2.6, s * 6.8, 8.3, SB.z1 - .3, { rz: Math.PI / 2, seg: 8 }); }
  b.box(PM.darkwood, SW + 3.6, .5, 1.5, 0, .25, SB.z1 - .75).box(L.brass, SW + 3.6, .03, .04, 0, .5, SB.z1 - 1.5);
  for (const s of [-1, 1]) { b.box(glow(ACC, 2.5), .03, .02, 10.6, s * (SB.x1 - .04), .2, 33.4, { cast: false }); for (const z of [29.6, 33.2, 36.4]) P.sconce(ctx, b, s * (SB.x1 - .02), 3.2, z, -s * Math.PI / 2, { i: 3.5 }); }
  for (let x = -6; x <= 6; x += 4) for (const z of [30, 34]) b.cyl(L.blackMetal, .16, .04, x, SB.h - .02, z, { seg: 16, cast: false }).cyl(glow(0xffd9a8, 2.5), .1, .012, x, SB.h - .045, z, { seg: 16, cast: false });
  b.finish();
  P.sofa(ctx, Z, -3.5, 32.3, 0, { w: 3, mat: PM.wine, base: PM.darkwood, pillow: PM.sand }); P.sofa(ctx, Z, 3.5, 32.3, 0, { w: 3, mat: PM.wine, base: PM.darkwood, pillow: PM.sand });
  for (const s of [-1, 1]) { P.roundTable(ctx, Z, s * 5.7, 32.5, { r: .28, h: .5, top: L.brass }); P.plant(ctx, Z, s * 7, 28.6, { kind: 'palm', trunk: 1.6, r: .36, h: .56, pot: L.brass, seed: 5 + s }); }
  // what plays: the Home page, a slide at a time
  const W = 1600, Hh = 1000, cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const head = (k, t) => { const g = c.createLinearGradient(0, 0, W, Hh); g.addColorStop(0, '#10141c'); g.addColorStop(1, '#05070a'); c.fillStyle = g; c.fillRect(0, 0, W, Hh); c.fillStyle = ACCH; c.fillRect(0, 0, W, 10); c.textAlign = 'left'; c.font = `500 34px ${FONT_M}`; c.fillText(k.toUpperCase(), 90, 130); c.fillStyle = '#fff6e0'; c.font = `700 120px ${FONT_D}`; c.fillText(t, 86, 270); c.fillStyle = '#7d8794'; c.font = `500 26px ${FONT_M}`; c.fillText('TILAKPATELL.COM / HOME', 90, Hh - 60); };
  const slides = [
    () => { head('Home', PROFILE.name); c.fillStyle = ACCH; c.font = `600 62px ${FONT_D}`; c.fillText(PROFILE.identity, 90, 370); c.fillStyle = '#d6dde6'; c.font = `500 52px ${FONT_D}`; const y = wrapText(c, PROFILE.lead, 90, 480, W - 180, 70); c.fillStyle = '#9aa6b4'; c.font = `500 36px ${FONT_D}`; wrapText(c, PROFILE.focus, 90, y + 40, W - 180, 50); },
    () => { head('Focus', 'What I work on'); FOCUS.forEach((f, i) => { const y = 390 + i * 180; c.fillStyle = ACCH; c.fillRect(90, y - 44, 10, 130); c.fillStyle = '#fff6e0'; c.font = `700 50px ${FONT_D}`; c.fillText(f.title, 130, y); c.fillStyle = '#b9c2cc'; c.font = `500 30px ${FONT_D}`; wrapText(c, f.body, 130, y + 46, W - 240, 40); }); },
    () => { head('Experience', 'Six roles, AWS to SRC'); ROLES.forEach((r, i) => { const y = 380 + i * 92; c.fillStyle = r.accent; c.fillRect(90, y - 46, 10, 70); c.fillStyle = '#fff6e0'; c.font = `700 46px ${FONT_D}`; c.fillText(r.org, 130, y); c.fillStyle = '#b9c2cc'; c.font = `500 28px ${FONT_D}`; c.fillText(r.shortTitle, 720, y - 4); c.textAlign = 'right'; c.fillStyle = '#8f9aa6'; c.font = `500 24px ${FONT_M}`; c.fillText(r.when.toUpperCase(), W - 90, y - 4); c.textAlign = 'left'; }); },
    () => { head('Off the clock', 'After hours'); c.fillStyle = '#d6dde6'; c.font = `500 56px ${FONT_D}`; wrapText(c, PROFILE.offClock.replace('Off the clock: ', ''), 90, 420, W - 180, 76); c.fillStyle = ACCH; c.font = `600 40px ${FONT_D}`; c.fillText('The cantina is through the west door of the atrium.', 90, 700); },
  ];
  let cur = -1; const show = k => { cur = k; slides[k](); tex.needsUpdate = true; }; show(0);
  const scr = mesh(Z.group, new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.25, 1.25, 1.25), side: THREE.FrontSide }), 0, sy, SB.z1 - .13, { ry: Math.PI, cast: false });
  let hold = 0; Z.tick.push(t => { const k = Math.floor((t + hold) / 8) % slides.length; if (k !== cur) show(k); });
  hot(ctx, 'screen', Z.group, [SW, SH, .6], [0, sy, SB.z1 - .4], 'Open the Home page', () => { mark(ctx, 'screen'); hold += 8;
    ctx.act.card({ accent: ACCH, kicker: 'The Home screen', title: PROFILE.name, sub: PROFILE.identity, stack: [], lines: [PROFILE.lead, PROFILE.focus, PROFILE.offClock], links: PROFILE.links }); }, 14, [0, -SH / 2 - .5, .4]);
  void scr;
  Z.rig = {
    spots: [spot([-3.5, 8.7, 31.6], [-3.5, 0, 32.4], 260, { c: 0xffd9a8, a: .62, d: 11 }), spot([3.5, 8.7, 31.6], [3.5, 0, 32.4], 260, { c: 0xffd9a8, a: .62, d: 11 }), spot([0, 8.6, 34.6], [0, 0, 37.6], 200, { c: 0xcfd8ff, a: .9, d: 12 })],
    points: [point([0, sy, SB.z1 - 2.2], 160, { c: 0xd8dcff, d: 16 }), point([-6.6, 3.6, 33.2], 60, { c: 0xffd9a8, d: 10 }), point([6.6, 3.6, 33.2], 60, { c: 0xffd9a8, d: 10 }), point([0, 5, 29], 50, { c: 0xffd9a8, d: 10 })],
  };
}
