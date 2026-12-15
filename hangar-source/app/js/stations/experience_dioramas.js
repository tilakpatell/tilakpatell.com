// Experience station: the six working models on the daises, oldest role first. Each is built in a group whose origin is the
// middle of the dais top; local +z faces the aisle. Sizes are metres before the group's 1.3 scale. Everything that moves
// runs from the nave's tick list, and canvases are only redrawn while the camera is near.
import * as THREE from 'three';
import { Builder, mesh, glow, TAU, clamp, smooth } from '../kit.js';
import { canvasTex, FONT_D, FONT_M, rng } from '../tex.js';
import * as P from '../props.js';

const V = new THREE.Vector3();
const live = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return { c, tex, w, h }; };
const near = (ctx, g, d = 24) => g.getWorldPosition(V).distanceToSquared(ctx.camera.position) < d * d;
/** Run fn `hz` times a second while the camera is near. */
const every = (ctx, Z, g, hz, fn) => { let last = -1; Z.tick.push(t => { const k = Math.floor(t * hz); if (k === last) return; last = k; if (near(ctx, g)) fn(t, k); }); };
const lit = (tex, boost = 1.2) => new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(boost, boost, boost) });
const soft = (c, op, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const fx = (ctx, m) => { ctx.noAO.push(m); return m; };
const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 24);
const table = (b, top, leg, w, d, h, x, z, ry = 0) => { b.box(top, w, .045, d, x, h - .022, z, { ry }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const lx = sx * (w / 2 - .06), lz = sz * (d / 2 - .06); b.cyl(leg, .02, h - .045, x + Math.cos(ry) * lx + Math.sin(ry) * lz, (h - .045) / 2, z - Math.sin(ry) * lx + Math.cos(ry) * lz, { seg: 8 }); } };
/** A flat screen on a stand, standing on a surface at height y. Returns the screen mesh. */
function monitor(g, b, M, tex, x, y, z, ry, w, h, boost) {
  const fx_ = Math.sin(ry), fz = Math.cos(ry); b.box(M.ink, w + .04, h + .04, .03, x, y + .14 + h / 2, z, { ry, round: .008 }).cyl(M.ink, .015, .16, x - fx_ * .03, y + .08, z - fz * .03, { seg: 8 }).box(M.ink, .2, .012, .14, x, y + .006, z, { ry });
  return mesh(g, new THREE.PlaneGeometry(w, h), lit(tex, boost), x + fx_ * .017, y + .14 + h / 2, z + fz * .017, { ry, cast: false });
}
const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

// ------------------------------------------------------------------ 0 · SRC: radar documents into knowledge graphs
async function src(ctx, Z, g, M, r) {
  const L = ctx.L, PM = P.mats(ctx), b = new Builder(g), R = rng(601), green = 0x58f29a, acc = new THREE.Color(r.accent).getHex();
  // the radar, turning on its plinth
  b.cyl(M.bronzeDark, .52, .07, -.62, .035, -.55, { seg: 40 });
  const turn = P.grp(g, -.62, .07, -.55);
  await ctx.loadModel('radar', { parent: turn, h: 1.75, envI: 1.3 }).catch(() => { const fb = new Builder(turn); fb.cyl(M.steel, .12, .9, 0, .45, 0, { seg: 12 }).geo(M.steel, new THREE.SphereGeometry(.7, 24, 10, 0, TAU, 0, .8), 0, 1.25, -.5, { rx: Math.PI / 2 }); fb.finish(); });
  Z.tick.push((t, dt) => { turn.rotation.y -= dt * .7; });
  // the scope: range rings and a sweep
  const sc = P.grp(g, .84, 0, .12, -.5), sb = new Builder(sc);
  sb.box(L.pOlive, .8, .72, .56, 0, .36, 0, { round: .02 }).box(M.ink, .84, .05, .64, 0, .79, .02, { rx: .5 }).box(M.ink, .82, .04, .58, 0, .02, 0).geo(M.steel, new THREE.TorusGeometry(.245, .014, 8, 48), 0, .835, .02, { rx: -Math.PI / 2 + .5 });
  for (let k = 0; k < 4; k++) sb.cyl(M.steel, .022, .03, -.24 + k * .16, .7, .262 + .012, { rx: Math.PI / 2, seg: 12 });
  sb.box(glow(green, 3), .05, .02, .004, .3, .62, .283, { cast: false }).box(glow(0xff5a30, 3), .05, .02, .004, .22, .62, .283, { cast: false }); sb.finish();
  const scope = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`uniform float uT; varying vec2 vUv;
      float blip( vec2 p, vec2 q, float sw ) { float a = atan( q.y, q.x ) / 6.2832; float d = fract( sw - a ); return exp( -dot( p - q, p - q ) * 900.0 ) * exp( -d * 5.0 ); }
      void main() { vec2 p = vUv * 2.0 - 1.0; float r = length( p ); if ( r > 1.0 ) discard; float a = atan( p.y, p.x ) / 6.2832; float sw = uT * 0.22; float d = fract( sw - a );
        float ring = smoothstep( 0.035, 0.0, abs( fract( r * 4.0 + 0.5 ) - 0.5 ) ) * 0.35 + smoothstep( 0.012, 0.0, min( abs( p.x ), abs( p.y ) ) ) * 0.2;
        float trail = exp( -d * 7.0 ) * 0.9 + smoothstep( 0.012, 0.0, d ) * 1.6;
        float b = blip( p, vec2( 0.42, 0.3 ), sw ) + blip( p, vec2( -0.55, 0.18 ), sw ) + blip( p, vec2( -0.2, -0.62 ), sw ) + blip( p, vec2( 0.62, -0.38 ), sw ) + blip( p, vec2( 0.1, 0.74 ), sw );
        vec3 c = vec3( 0.345, 0.95, 0.6 ) * ( 0.05 + ring + trail * ( 0.35 + 0.65 * r ) + b * 5.0 ); gl_FragColor = vec4( c * 1.5, 1.0 ); }` });
  mesh(sc, new THREE.CircleGeometry(.235, 48), scope, 0, .822, .014, { rx: -Math.PI / 2 + .5, cast: false });
  // a radio and the binders on a bench
  table(b, PM.darkwood, M.steel, .95, .42, .5, -.6, 1.0, .12);
  b.box(L.pOlive, .36, .22, .2, -.36, .61, 1.0, { ry: .12, round: .012 }).box(M.ink, .2, .09, .006, -.4, .63, 1.103, { ry: .12 }).box(glow(0xffb347, 2.5), .16, .012, .004, -.4, .64, 1.108, { ry: .12, cast: false }).cyl(M.steel, .004, .55, -.22, .99, .95, { seg: 6, rz: -.12 });
  for (const dx of [0, .09]) b.cyl(M.steel, .02, .02, -.27 + dx, .58, 1.11, { rx: Math.PI / 2, seg: 10 });
  [L.pDark, L.pRed, L.pBlue, L.pSand, L.pDark].forEach((m, k) => b.box(m, .05, .27, .21, -.98 + k * .058, .635, .98, { ry: .12, rz: k === 4 ? -.22 : 0 }));
  P.books(ctx, b, R, -.68, .5, 1.02, 3);
  b.finish();
  // pages rise from the binders into a knowledge graph of 26 nodes
  const from = new THREE.Vector3(-.78, .82, .98), to = new THREE.Vector3(.12, 2.5, -.08), N = 7, pg = new THREE.PlaneGeometry(.13, .18);
  const pages = Array.from({ length: N }, () => fx(ctx, mesh(g, pg, new THREE.MeshBasicMaterial({ color: 0xbdb7a6, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, { cast: false })));
  const gr = P.grp(g, to.x, to.y, to.z), nodes = Array.from({ length: 26 }, () => { let v; do v = new THREE.Vector3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1); while (v.lengthSq() > 1); return v.multiply(new THREE.Vector3(.86, .52, .6)); }), nb = new Builder(gr), lp = [];
  nodes.forEach((p, i) => { nb.geo(glow(acc, i % 5 === 0 ? 4 : 2.2), new THREE.IcosahedronGeometry(i % 5 === 0 ? .034 : .024, 1), p.x, p.y, p.z, { cast: false });
    nodes.map((q, j) => [p.distanceTo(q), j]).filter(e => e[1] !== i).sort((a, c) => a[0] - c[0]).slice(0, 2).forEach(([, j]) => lp.push(p.x, p.y, p.z, nodes[j].x, nodes[j].y, nodes[j].z)); });
  nb.finish();
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color(acc).multiplyScalar(.75), transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false })); gr.add(lines); fx(ctx, lines);
  const hotN = fx(ctx, mesh(gr, new THREE.IcosahedronGeometry(.05, 1), glow(0xffffff, 5), 0, 0, 0, { cast: false }));
  Z.tick.push(t => { scope.uniforms.uT.value = t; gr.rotation.y = t * .16;
    pages.forEach((m, k) => { const u = (t * .13 + k / N) % 1, e = u * u * (3 - 2 * u); m.position.lerpVectors(from, to, e); m.position.x += Math.sin(u * 7 + k) * .14 * (1 - u); m.position.z += Math.cos(u * 5 + k * 2) * .1 * (1 - u); m.rotation.set(.5 + u, u * 6 + k, .2); m.material.opacity = Math.sin(Math.PI * u) ** .6 * .9; m.scale.setScalar(1 - .65 * u); });
    hotN.position.copy(nodes[Math.floor(t * .13 * N) % 26]); hotN.scale.setScalar(1 + .5 * Math.sin(t * 9)); });
}

// ------------------------------------------------------------------ 1 · Empowerreg: an analyst's desk
async function empowerreg(ctx, Z, g, M, r) {
  const L = ctx.L, PM = P.mats(ctx), b = new Builder(g), R = rng(611), acc = new THREE.Color(r.accent).getHex(), hx = r.accent, y0 = .74;
  b.box(L.walnut, 1.84, .05, .82, 0, y0 - .025, -.1, { round: .012 }).box(M.steel, .04, y0 - .05, .7, -.84, (y0 - .05) / 2, -.1).box(M.steel, .04, y0 - .05, .7, .84, (y0 - .05) / 2, -.1).box(M.ink, 1.66, .34, .02, 0, y0 - .24, -.44);
  // two screens: complaint severity as a heatmap, and the log monitor
  const A = live(512, 320), B = live(512, 320), cells = Array.from({ length: 60 }, () => R()), bars = [.5, .7, .3, .6, .45], trace = Array.from({ length: 64 }, () => .5);
  const ramp = v => v < .5 ? `rgb(${20 + v * 2 * 220 | 0},${90 + v * 2 * 120 | 0},${110 - v * 2 * 70 | 0})` : `rgb(${240},${210 - (v - .5) * 2 * 160 | 0},${40 - (v - .5) * 2 * 10 | 0})`;
  const drawA = () => { const c = A.c; c.fillStyle = '#081014'; c.fillRect(0, 0, 512, 320); c.fillStyle = hx; c.fillRect(0, 0, 512, 5); c.font = `600 22px ${FONT_M}`; c.fillText('FDA COMPLAINT SEVERITY', 22, 40); c.fillStyle = '#7d8f99'; c.font = `500 14px ${FONT_M}`; c.fillText('DEVICE CLASS × MONTH', 24, 62);
    for (let j = 0; j < 6; j++) for (let i = 0; i < 10; i++) { c.fillStyle = ramp(cells[j * 10 + i]); c.fillRect(24 + i * 47, 80 + j * 37, 43, 33); } };
  const drawB = () => { const c = B.c; c.fillStyle = '#0b0c10'; c.fillRect(0, 0, 512, 320); c.fillStyle = '#f2a33a'; c.fillRect(0, 0, 512, 5); c.font = `600 22px ${FONT_M}`; c.fillText('GRAFANA · LOKI', 22, 40); c.fillStyle = '#7d8794'; c.font = `500 14px ${FONT_M}`; c.fillText('5 SERVICES · LIVE', 24, 62);
    bars.forEach((v, i) => { c.fillStyle = '#1a1e26'; c.fillRect(24, 80 + i * 24, 220, 16); c.fillStyle = i === 2 ? '#f2a33a' : hx; c.fillRect(24, 80 + i * 24, 220 * v, 16); });
    c.strokeStyle = '#1e2430'; c.lineWidth = 1; for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(24, 212 + k * 22); c.lineTo(488, 212 + k * 22); c.stroke(); }
    c.strokeStyle = hx; c.lineWidth = 2.5; c.beginPath(); trace.forEach((v, i) => { const x = 24 + i * 7.36, y = 300 - v * 88; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
    c.fillStyle = '#d6dde6'; c.font = `600 40px ${FONT_D}`; c.fillText(`${(bars.reduce((s, v) => s + v, 0) * 240 | 0)}`, 280, 130); c.fillStyle = '#7d8794'; c.font = `500 14px ${FONT_M}`; c.fillText('LOG LINES / S', 282, 152); };
  drawA(); drawB(); A.tex.needsUpdate = B.tex.needsUpdate = true;
  monitor(g, b, M, A.tex, -.38, y0, -.3, .24, .64, .4, 1.15); monitor(g, b, M, B.tex, .38, y0, -.3, -.24, .64, .4, 1.15);
  every(ctx, Z, g, 4, (t, k) => { if (k % 2) { for (let q = 0; q < 5; q++) { const i = R() * 60 | 0; cells[i] = clamp(cells[i] + (R() - .45) * .5, 0, 1); } drawA(); A.tex.needsUpdate = true; }
    else { bars.forEach((v, i) => { bars[i] = clamp(v + (R() - .5) * .22, .12, 1); }); trace.shift(); trace.push(clamp(trace[62] + (R() - .5) * .34, .08, .95)); drawB(); B.tex.needsUpdate = true; } });
  // the device under review, under a ring lamp
  b.box(L.whiteGloss, .22, .1, .15, .56, y0 + .05, .12, { ry: -.3, round: .02 }).box(M.ink, .09, .045, .004, .535, y0 + .06, .193, { ry: -.3 }).box(glow(acc, 3), .07, .028, .004, .534, y0 + .06, .196, { ry: -.3, cast: false })
    .geo(L.plasticGrey, new THREE.TorusGeometry(.07, .007, 6, 24, Math.PI), .68, y0 + .1, .1, { ry: 1.2 }).cyl(M.steel, .05, .012, .82, y0 + .006, -.2, { seg: 16 }).cyl(M.steel, .008, .44, .82, y0 + .22, -.2, { seg: 8 }).cyl(M.steel, .007, .36, .7, y0 + .47, -.07, { seg: 8, rx: Math.PI / 2 - .5, ry: -.75 })
    .geo(M.ink, new THREE.TorusGeometry(.075, .014, 8, 32), .58, y0 + .4, .08, { rx: Math.PI / 2 }).geo(glow(0xfff4e0, 5), new THREE.TorusGeometry(.075, .006, 6, 32), .58, y0 + .388, .08, { rx: Math.PI / 2, cast: false });
  // what else is on the desk, and the chair pushed back
  b.box(M.ink, .42, .014, .13, -.12, y0 + .007, .14, { ry: .05 }).box(M.ink, .06, .02, .1, .2, y0 + .01, .16, { round: .008 }).geo(L.pWhite, lathe([[0, 0], [.036, 0], [.04, .09], [.034, .09], [.03, .01], [0, .01]]), -.72, y0, .12);
  P.books(ctx, b, R, -.68, y0, -.28, 4);
  const ch = P.grp(g, -.5, 0, .86, 2.5), cb = new Builder(ch); cb.cyl(PM.charcoal, .23, .07, 0, .48, 0, { seg: 24, tile: 0 }).cyl(M.steel, .025, .34, 0, .28, 0, { seg: 10 }).box(PM.charcoal, .42, .4, .06, 0, .84, -.21, { round: .025, rx: -.12 }).box(M.steel, .03, .3, .02, 0, .6, -.23);
  for (let k = 0; k < 5; k++) { const a = k * TAU / 5; cb.box(M.steel, .03, .025, .3, Math.sin(a) * .15, .09, Math.cos(a) * .15, { ry: a }).geo(M.ink, new THREE.SphereGeometry(.03, 10, 8), Math.sin(a) * .3, .03, Math.cos(a) * .3); } cb.finish();
  b.finish();
  // the assistant: a light with two rings
  const as = P.grp(g, .98, 1.58, -.18); fx(ctx, mesh(as, new THREE.SphereGeometry(.06, 20, 14), glow(acc, 5), 0, 0, 0, { cast: false })); fx(ctx, mesh(as, new THREE.SphereGeometry(.15, 20, 14), soft(acc, .1), 0, 0, 0, { cast: false }));
  const r1 = fx(ctx, mesh(as, new THREE.TorusGeometry(.17, .005, 6, 48), glow(acc, 3), 0, 0, 0, { cast: false })), r2 = fx(ctx, mesh(as, new THREE.TorusGeometry(.23, .005, 6, 48), glow(acc, 2.2), 0, 0, 0, { cast: false }));
  Z.tick.push(t => { as.position.y = 1.58 + Math.sin(t * 1.3) * .04; r1.rotation.set(t * .9, t * .5, 0); r2.rotation.set(1.2 + t * .4, 0, t * .7); });
}

// ------------------------------------------------------------------ 2 · Pendar: a laser on an optical table
async function pendar(ctx, Z, g, M, r) {
  const L = ctx.L, PM = P.mats(ctx), b = new Builder(g), red = 0xff5a4f, y0 = .85, yb = y0 + .12;
  const holes = canvasTex(512, 256, (c, w, h) => { c.fillStyle = '#17181b'; c.fillRect(0, 0, w, h); c.fillStyle = '#050506'; for (let y = 8; y < h; y += 16) for (let x = 8; x < w; x += 16) { c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fill(); } });
  const top = new THREE.MeshStandardMaterial({ map: holes, roughness: .42, metalness: .7 }), side = M.ink;
  mesh(g, new THREE.BoxGeometry(1.9, .1, 1.0), [side, side, top, side, side, side], 0, y0 - .05, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(M.steel, .08, y0 - .1, .08, sx * .86, (y0 - .1) / 2, sz * .41);
  b.box(M.steel, 1.72, .05, .05, 0, .2, -.41).box(M.steel, 1.72, .05, .05, 0, .2, .41).box(M.ink, 1.7, .02, .78, 0, .235, 0);
  b.box(L.plasticGrey, .42, .36, .4, -.5, .425, 0, { round: .02 }).box(M.ink, .3, .22, .004, -.5, .45, .203).box(L.pRed, .2, .06, .004, -.5, .3, .204);       // the rig it replaced, on the shelf below
  // laser head, two mirrors, a lens, the spectrometer
  b.box(M.ink, .36, .11, .13, -.72, yb, -.14, { round: .01 }).box(L.pRed, .1, .03, .004, -.76, yb + .02, -.073).cyl(M.steel, .018, .03, -.53, yb, -.14, { rz: Math.PI / 2, seg: 12 }).box(M.steel, .3, .06, .1, -.72, y0 + .03, -.14);
  for (let k = 0; k < 6; k++) b.box(M.steel, .008, .03, .12, -.86 + k * .045, yb + .07, -.14);
  const mirror = (x, z, ry) => { b.cyl(M.steel, .012, .11, x, y0 + .055, z, { seg: 8 }).box(M.ink, .075, .075, .02, x - Math.sin(ry) * .014, yb, z - Math.cos(ry) * .014, { ry }).cyl(PM.mirror, .03, .006, x, yb, z, { rx: Math.PI / 2, ry, seg: 20 }).cyl(M.steel, .03, .012, x, y0 + .006, z, { seg: 12 }); };
  mirror(.74, -.14, -Math.PI / 4); mirror(.74, .28, -Math.PI * 3 / 4);
  b.cyl(M.steel, .012, .08, .16, y0 + .04, .28, { seg: 8 }).cyl(M.steel, .03, .012, .16, y0 + .006, .28, { seg: 12 }).geo(M.steel, new THREE.TorusGeometry(.04, .008, 8, 24), .16, yb, .28, { ry: Math.PI / 2 }).cyl(L.glass, .036, .008, .16, yb, .28, { rz: Math.PI / 2, seg: 20, cast: false });
  b.box(L.pBlue, .38, .17, .3, -.62, y0 + .085, .28, { round: .012 }).box(M.ink, .004, .05, .012, -.428, yb, .28).box(L.pWhite, .16, .04, .004, -.66, y0 + .13, .432).geo(M.ink, new THREE.TorusGeometry(.1, .006, 6, 20, Math.PI), -.82, y0 + .04, .28, { ry: Math.PI / 2 });
  const beam = glow(red, 8), halo = soft(red, .16), pts = [[-.52, -.14], [.74, -.14], [.74, .28], [-.43, .28]], hb = new Builder(g);
  for (let k = 0; k < 3; k++) { const [x0, z0] = pts[k], [x1, z1] = pts[k + 1], l = Math.hypot(x1 - x0, z1 - z0), o = { rz: Math.PI / 2, ry: -Math.atan2(z1 - z0, x1 - x0), seg: 8, cast: false }; b.cyl(beam, .004, l, (x0 + x1) / 2, yb, (z0 + z1) / 2, o); hb.cyl(halo, .02, l, (x0 + x1) / 2, yb, (z0 + z1) / 2, o); b.geo(beam, new THREE.SphereGeometry(.011, 8, 6), x1, yb, z1, { cast: false }); }
  hb.finish(); g.children.filter(m => m.material === halo).forEach(m => fx(ctx, m));
  // a shelf over the table: the oscilloscope and the acquisition app
  for (const sx of [-1, 1]) b.box(M.steel, .04, .62, .04, sx * .9, y0 + .31, -.44); b.box(M.ink, 1.86, .025, .3, 0, y0 + .63, -.38);
  const ys = y0 + .645; b.box(L.plasticGrey, .4, .25, .26, -.5, ys + .125, -.38, { round: .012 }).box(M.ink, .24, .19, .004, -.56, ys + .125, -.248);
  for (let k = 0; k < 6; k++) b.cyl(M.ink, .014, .014, -.38 + (k % 2) * .05, ys + .06 + Math.floor(k / 2) * .06, -.245, { rx: Math.PI / 2, seg: 10 });
  const S = live(256, 192), U = live(512, 320); let rows = 48213, peak = .5;
  const sm = mesh(g, new THREE.PlaneGeometry(.22, .17), lit(S.tex, 1.3), -.56, ys + .125, -.2455, { cast: false }); void sm;
  monitor(g, b, M, U.tex, .42, ys, -.38, -.12, .6, .37, 1.1);
  const drawS = t => { const c = S.c; c.fillStyle = '#04100a'; c.fillRect(0, 0, 256, 192); c.strokeStyle = '#123a24'; c.lineWidth = 1; for (let k = 1; k < 8; k++) { c.beginPath(); c.moveTo(k * 32, 0); c.lineTo(k * 32, 192); c.stroke(); } for (let k = 1; k < 6; k++) { c.beginPath(); c.moveTo(0, k * 32); c.lineTo(256, k * 32); c.stroke(); }
    peak = clamp(peak + (hash(t * 13.7) - .5) * .05, .38, .62); c.strokeStyle = '#7dffb0'; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= 256; x += 3) { const u = x / 256, y = 160 - 120 * Math.exp(-((u - peak) ** 2) / .0035) * (.9 + .1 * Math.sin(t * 6)) - 14 * Math.exp(-((u - peak - .2) ** 2) / .002) - hash(x * .37 + t * 91) * 7; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); };
  const drawU = t => { const c = U.c; c.fillStyle = '#12151b'; c.fillRect(0, 0, 512, 320); c.fillStyle = '#1d222b'; c.fillRect(0, 0, 512, 40); c.fillStyle = '#d6dde6'; c.font = `600 18px ${FONT_M}`; c.fillText('Acquisition · Qt/PySide6', 16, 26); c.fillStyle = '#ff5a4f'; c.beginPath(); c.arc(486, 20, 7, 0, 7); c.fill();
    c.fillStyle = '#0a0c10'; c.fillRect(16, 56, 300, 190); c.strokeStyle = '#ff7a6e'; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= 300; x += 4) { const u = x / 300, y = 226 - 150 * Math.exp(-((u - peak) ** 2) / .004) - hash(x + t * 50) * 6; x ? c.lineTo(16 + x, y) : c.moveTo(16, y); } c.stroke();
    c.fillStyle = '#8f9aa6'; c.font = `500 15px ${FONT_M}`; ['OVERNIGHT RUN', 'SENSOR 3 OF 8', 'CSV EXPORT ON'].forEach((s, i) => c.fillText(s, 334, 78 + i * 26)); c.fillStyle = '#f2ede2'; c.font = `600 34px ${FONT_D}`; c.fillText(rows.toLocaleString('en-US'), 334, 200); c.fillStyle = '#8f9aa6'; c.font = `500 14px ${FONT_M}`; c.fillText('ROWS WRITTEN', 334, 222);
    c.fillStyle = '#1d222b'; c.fillRect(16, 266, 480, 14); c.fillStyle = '#ff7a6e'; c.fillRect(16, 266, 480 * ((t * .03) % 1), 14); c.fillStyle = '#8f9aa6'; c.fillText('LabVIEW rig: retired', 16, 304); };
  drawS(0); drawU(0); S.tex.needsUpdate = U.tex.needsUpdate = true;
  every(ctx, Z, g, 10, (t, k) => { drawS(t); S.tex.needsUpdate = true; rows += 3; if (k % 5 === 0) { drawU(t); U.tex.needsUpdate = true; } });
  Z.tick.push(t => { halo.opacity = .14 + .05 * Math.sin(t * 37) * Math.sin(t * 5.3); });
  b.finish();
}

// ------------------------------------------------------------------ 3 · Bose: a speaker, headphones, and the one bad log line
async function bose(ctx, Z, g, M, r) {
  const L = ctx.L, b = new Builder(g), R = rng(631), white = 0xe6e6e6;
  // the speaker on a block, its cones working
  const sp = P.grp(g, -.66, 0, -.05, .32), sb = new Builder(sp);
  sb.box(M.block, .9, .62, .5, 0, .31, 0).box(M.bronze, .94, .03, .54, 0, .635, 0).box(L.plasticDark, .9, .44, .3, 0, .87, 0, { round: .05 }).box(M.ink, .8, .34, .01, 0, .87, .151).box(glow(white, 2), .5, .008, .004, 0, .685, .153, { cast: false })
    .geo(M.steel, new THREE.TorusGeometry(.3, .014, 8, 32, Math.PI), 0, 1.07, 0).box(M.steel, .1, .02, .05, .26, 1.095, 0).cyl(M.steel, .016, .02, -.36, 1.0, .153, { rx: Math.PI / 2, seg: 10 });
  for (const s of [-1, 1]) sb.geo(M.steel, new THREE.TorusGeometry(.135, .012, 8, 40), s * .21, .87, .156).cyl(L.rubber, .03, .012, 0, .93 - (s + 1) * .06, .157, { rx: Math.PI / 2, seg: 14 });
  sb.finish();
  const cones = [-1, 1].map(s => { const c = mesh(sp, lathe([[0, .03], [.03, .034], [.05, .02], [.11, -.01], [.125, .005]]), L.rubber, s * .21, .87, .15, { rx: Math.PI / 2 }); return c; });
  const rings = Array.from({ length: 5 }, () => fx(ctx, mesh(sp, new THREE.TorusGeometry(.2, .006, 6, 56), soft(white, .22), 0, .87, .2, { cast: false })));
  // the headphones, turning on a column
  b.cyl(M.block, .26, .82, .66, .41, .42, { seg: 40 }).geo(M.bronze, new THREE.TorusGeometry(.26, .018, 8, 48), .66, .82, .42, { rx: Math.PI / 2 });
  const turn = P.grp(g, .66, .82, .42);
  await ctx.loadModel('phones', { parent: turn, h: .72, envI: 1.4 }).catch(() => { const fb = new Builder(turn); fb.geo(L.plasticDark, new THREE.TorusGeometry(.18, .02, 8, 32, Math.PI), 0, .4, 0); for (const s of [-1, 1]) fb.cyl(L.plasticDark, .09, .06, s * .18, .36, 0, { rz: Math.PI / 2, seg: 20 }); fb.finish(); });
  // the waterfall of log lines
  const Wf = live(384, 832), mods = ['fw/dsp', 'fw/bt', 'fw/anc', 'fw/pwr', 'app/ota', 'fw/eq', 'fw/mic'], msgs = ['frame ok', 'link quality 92', 'anc filter set', 'battery 81%', 'chunk acked', 'eq preset loaded', 'gain trim +0.5', 'sync ok', 'heartbeat', 'codec aac'];
  b.box(M.ink, .86, 1.82, .06, .02, 1.2, -1.08, { ry: .06 }).box(M.block, .5, .28, .3, .02, .14, -1.08, { ry: .06 }).box(M.bronze, .9, .03, .1, .02, .29, -1.08, { ry: .06 });
  mesh(g, new THREE.PlaneGeometry(.78, 1.69), lit(Wf.tex, 1.15), .022, 1.2, -1.048, { ry: .06, cast: false });
  const ROWS = 40, buf = []; let n = 48170, since = 0, hold = 0, badAt = -1;
  const mk = bad => { n++; const s = (n * 37) % 60, ms = (n * 613) % 1000; return bad ? { t: `12:04:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')} ERROR fw/dsp: buffer underrun 0x3F`, lvl: 3 } : { t: `12:04:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')} ${R() < .12 ? 'WARN ' : R() < .4 ? 'DEBUG' : 'INFO '} ${mods[R() * mods.length | 0]}: ${msgs[R() * msgs.length | 0]}`, lvl: 0 }; };
  for (let k = 0; k < ROWS; k++) buf.push(mk(false));
  const draw = () => { const c = Wf.c; c.fillStyle = '#07090c'; c.fillRect(0, 0, 384, 832); c.font = `500 12.5px ${FONT_M}`; c.textBaseline = 'middle';
    buf.forEach((l, i) => { const y = 34 + i * 19; if (l.lvl === 3) { c.fillStyle = hold ? 'rgba(255,70,60,.3)' : 'rgba(255,70,60,.14)'; c.fillRect(0, y - 9.5, 384, 19); } c.fillStyle = l.lvl === 3 ? '#ff6a5e' : l.t.includes('WARN') ? '#e0a94a' : l.t.includes('DEBUG') ? '#566070' : '#9aa6b4'; c.fillText(l.t, 8, y, 368); });
    c.fillStyle = '#10141a'; c.fillRect(0, 0, 384, 22); c.fillStyle = '#e6e6e6'; c.font = `600 12px ${FONT_M}`; c.fillText(`FIRMWARE LOG · LINE ${n.toLocaleString('en-US')}`, 8, 11);
    c.fillStyle = hold ? '#2a0f0d' : '#10141a'; c.fillRect(0, 796, 384, 36); c.fillStyle = hold ? '#ff8a7e' : '#7d8794'; c.font = `600 14px ${FONT_M}`; c.fillText(hold ? 'STOPPED · THE ONE BAD LINE' : 'STREAMING · 3-PHASE PIPELINE', 8, 814); if (hold) { c.strokeStyle = '#ff6a5e'; c.lineWidth = 2; c.strokeRect(2, 34 + badAt * 19 - 10, 380, 20); } };
  draw(); Wf.tex.needsUpdate = true;
  every(ctx, Z, g, 10, () => { if (hold) { hold--; if (!hold) since = 0; draw(); Wf.tex.needsUpdate = true; return; }
    since++; buf.pop(); buf.unshift(mk(since === 60)); badAt = buf.findIndex(l => l.lvl === 3); if (badAt === 18) hold = 32; draw(); Wf.tex.needsUpdate = true; });
  Z.tick.push((t, dt) => { turn.rotation.y += dt * .5; const beat = hold ? 0 : 1; cones.forEach((c, i) => { c.position.z = .15 + beat * Math.sin(t * 22 + i) * .006 * (1 + Math.sin(t * 3.1)); });
    rings.forEach((m, k) => { const u = (t * .45 + k / 5) % 1; m.scale.setScalar(.5 + u * 3.2); m.position.z = .2 + u * .9; m.material.opacity = beat * (1 - u) ** 2 * .22; }); });
  b.finish();
}

// ------------------------------------------------------------------ 4 · RTX: an engine, the old application, the cloud
async function rtx(ctx, Z, g, M, r) {
  const L = ctx.L, b = new Builder(g), acc = new THREE.Color(r.accent).getHex(), hx = r.accent;
  const eng = P.grp(g, -.38, 0, .3, .28), holder = await ctx.loadModel('turbine', { parent: eng, size: 2.05, envI: 1.4 }).catch(() => null);
  if (holder) { g.updateWorldMatrix(true, true); const s = new THREE.Box3().setFromObject(holder).getSize(V); if (s.x > s.z * 1.15) holder.rotation.y = Math.PI / 2; }   // the dais group is a quarter turn round, so world x is local z
  else { b.cyl(M.steel, .32, 1.7, -.38, .62, .3, { rz: Math.PI / 2, ry: .28, seg: 24, r2: .26 }).box(L.pYellow, 1.5, .08, .7, -.38, .2, .3, { ry: .28 }); }
  // the old application's cabinet
  const cab = P.grp(g, 1.08, 0, -.8, -.5), cb = new Builder(cab), face = canvasTex(256, 600, (c, w, h) => { c.fillStyle = '#b9b3a2'; c.fillRect(0, 0, w, h); c.fillStyle = '#23262b'; c.fillRect(20, 24, w - 40, 200); for (const x of [84, 172]) { c.strokeStyle = '#8d949c'; c.lineWidth = 5; c.beginPath(); c.arc(x, 120, 36, 0, 7); c.stroke(); c.fillStyle = '#5d636b'; c.beginPath(); c.arc(x, 120, 10, 0, 7); c.fill(); }
    c.fillStyle = '#23262b'; c.fillRect(20, 250, w - 40, 70); for (let j = 0; j < 3; j++) for (let i = 0; i < 12; i++) { c.fillStyle = (i * 7 + j * 5) % 4 === 0 ? '#e0a94a' : '#3b4048'; c.fillRect(30 + i * 16.5, 260 + j * 19, 10, 10); } for (let k = 0; k < 9; k++) { c.fillStyle = '#8a8474'; c.fillRect(20, 350 + k * 24, w - 40, 3); } c.fillStyle = '#5d584c'; c.font = `700 22px ${FONT_M}`; c.fillText('LEGACY · ON-PREM', 24, h - 22); });
  cb.box(L.plasticGrey, .62, 1.5, .5, 0, .75, 0, { round: .015 }).box(M.ink, .66, .05, .54, 0, .025, 0); cb.finish();
  mesh(cab, new THREE.PlaneGeometry(.56, 1.31), new THREE.MeshStandardMaterial({ map: face, roughness: .6, metalness: 0 }), 0, .78, .2515, { cast: false });
  const lamp = fx(ctx, mesh(cab, new THREE.BoxGeometry(.03, .03, .004), new THREE.MeshBasicMaterial({ color: 0xff8a30 }), .2, 1.34, .254, { cast: false }));
  // the cloud, and workloads rising into it
  const cl = P.grp(g, .5, 2.3, -.5), cm = new THREE.MeshStandardMaterial({ color: 0xdfe8f5, roughness: 1, metalness: 0, emissive: acc, emissiveIntensity: .2 }); cm.userData.envI = .4;
  for (const [x, y, z, s] of [[0, 0, 0, .34], [-.36, -.04, .04, .26], [.36, -.03, 0, .28], [.16, .14, -.06, .26], [-.16, .12, .08, .24], [-.6, -.08, 0, .17], [.62, -.08, .04, .18], [.02, -.08, .16, .24]]) mesh(cl, new THREE.SphereGeometry(s, 24, 16), cm, x, y, z, { cast: false });
  fx(ctx, mesh(cl, new THREE.SphereGeometry(.62, 20, 12), soft(acc, .07), 0, 0, 0, { cast: false })).scale.set(1.5, .6, .8);
  const A = new THREE.Vector3(1.08, 1.54, -.8), Bz = new THREE.Vector3(.5, 2.12, -.5), N = 9, cube = new THREE.BoxGeometry(.07, .07, .07), work = Array.from({ length: N }, () => fx(ctx, mesh(g, cube, glow(acc, 3.5), 0, 0, 0, { cast: false })));
  // the roadmap: an arc of light on the dais, four milestones along it
  const phi = 1.12, RA = 1.6; b.geo(glow(acc, 3), new THREE.TorusGeometry(RA, .011, 6, 80, 2 * phi).rotateZ(Math.PI / 2 - phi), 0, .012, 0, { rx: Math.PI / 2, cast: false });
  ['Discovery', 'Execution', 'Xeta Cloud', '2028 goals'].forEach((s, k) => { const a = Math.PI / 2 + phi * (1 - k * 2 / 3), x = Math.cos(a) * RA, z = Math.sin(a) * RA; b.cyl(M.bronze, .055, .02, x, .01, z, { seg: 16 }).cyl(glow(k === 3 ? 0xffffff : acc, 5), .028, .006, x, .022, z, { seg: 12, cast: false });
    const t = canvasTex(256, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = k === 3 ? '#ffffff' : hx; c.font = `700 34px ${FONT_D}`; c.fillText(s.toUpperCase(), w / 2, h / 2 + 2); });
    fx(ctx, mesh(g, new THREE.PlaneGeometry(.5, .125), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }), Math.cos(a) * (RA - .2), .016, Math.sin(a) * (RA - .2), { rx: -Math.PI / 2, ry: Math.PI / 2 - a, cast: false })); });
  Z.tick.push(t => { cl.position.y = 2.3 + Math.sin(t * .7) * .03; lamp.material.color.setScalar(Math.sin(t * 4) > .2 ? 1 : .12).multiply(new THREE.Color(0xff8a30));
    work.forEach((m, k) => { const u = (t * .2 + k / N) % 1, e = smooth(0, 1, u); m.position.lerpVectors(A, Bz, e); m.position.x += Math.sin(u * Math.PI) * (.34 + .1 * Math.sin(k * 2.4)); m.position.z += Math.sin(u * Math.PI) * .25 * Math.cos(k * 1.7); m.rotation.set(u * 4, u * 5 + k, 0); m.scale.setScalar(u < .1 ? u * 10 : 1 - .75 * smooth(.7, 1, u)); }); });
  b.finish();
}

// ------------------------------------------------------------------ 5 · AWS: a data hall in miniature
async function aws(ctx, Z, g0, M, r) {
  const g = P.grp(g0, 0, 0, 0, 1.22), b = new Builder(g), R = rng(651), acc = new THREE.Color(r.accent).getHex(), cold = 0x6fc8ff;
  const tiles = canvasTex(512, 512, (c, w) => { c.fillStyle = '#1a1c20'; c.fillRect(0, 0, w, w); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { c.fillStyle = (j === 3 || j === 4) ? '#22262c' : '#1d2024'; c.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); if (j === 3 || j === 4) { c.fillStyle = '#0c0d10'; for (let y = 10; y < 60; y += 10) for (let x = 10; x < 60; x += 10) { c.beginPath(); c.arc(i * 64 + x, j * 64 + y, 2.2, 0, 7); c.fill(); } } } });
  mesh(g, new THREE.BoxGeometry(2.5, .04, 2.2), [M.ink, M.ink, new THREE.MeshStandardMaterial({ map: tiles, roughness: .5, metalness: .3 }), M.ink, M.ink, M.ink], 0, .02, 0);
  // two rows of four racks facing a cold aisle
  const F = [live(128, 384), live(128, 384)], leds = F.map(() => Array.from({ length: 30 }, () => [R(), R(), R()]));
  const drawF = k => { const c = F[k].c; c.fillStyle = '#050607'; c.fillRect(0, 0, 128, 384); leds[k].forEach((l, i) => { const y = 8 + i * 12.4; c.fillStyle = '#14171b'; c.fillRect(6, y, 116, 9.5); c.fillStyle = l[0] > .12 ? '#39e07a' : '#16301f'; c.fillRect(12, y + 3, 5, 4); c.fillStyle = l[1] > .82 ? '#ffb23a' : l[1] > .4 ? '#39e07a' : '#16301f'; c.fillRect(21, y + 3, 5, 4); c.fillStyle = l[2] > .5 ? '#2a8cff' : '#12233a'; c.fillRect(110, y + 3, 5, 4); c.fillStyle = '#0a0b0d'; for (let x = 36; x < 104; x += 5) c.fillRect(x, y + 2, 2.4, 5.5); }); F[k].tex.needsUpdate = true; };
  drawF(0); drawF(1);
  const rear = new THREE.MeshStandardMaterial({ map: canvasTex(128, 384, (c, w, h) => { c.fillStyle = '#15171a'; c.fillRect(0, 0, w, h); c.fillStyle = '#060708'; for (let y = 8; y < h - 4; y += 7) for (let x = 8 + (y % 14 ? 3 : 0); x < w - 6; x += 7) { c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill(); } c.strokeStyle = '#2c3036'; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4); c.fillStyle = '#3a3f47'; c.fillRect(w - 16, h / 2 - 14, 6, 28); }), roughness: .5, metalness: .6 });
  const racks = [], fills = [];
  for (const row of [-1, 1]) for (let i = 0; i < 4; i++) { const x = -.63 + i * .42, z = row * .54, k = racks.length, plan = .34 + hash(k * 3.3 + 1) * .44;
    b.box(M.ink, .36, 1.0, .44, x, .54, z).box(M.steel, .38, .025, .46, x, 1.052, z).box(M.steel, .38, .02, .46, x, .05, z);
    mesh(g, new THREE.PlaneGeometry(.31, .93), lit(F[(i + (row > 0 ? 1 : 0)) % 2].tex, 1.1), x, .545, z - row * .2215, { ry: row > 0 ? Math.PI : 0, cast: false }); mesh(g, new THREE.PlaneGeometry(.32, .94), rear, x, .545, z + row * .2215, { ry: row > 0 ? 0 : Math.PI, cast: false });
    // capacity above the rack: a ghost column to plan, a fill rising to it
    fx(ctx, mesh(g, new THREE.BoxGeometry(.2, plan, .2), soft(acc, .07), x, 1.2 + plan / 2, z, { cast: false })); b.box(glow(0xffffff, 3), .24, .006, .24, x, 1.2 + plan, z, { cast: false }).box(M.steel, .24, .012, .24, x, 1.195, z, { cast: false });
    const f = fx(ctx, mesh(g, new THREE.BoxGeometry(.16, 1, .16), soft(acc, .55, 1.5), x, 1.2, z, { cast: false })); fills.push({ f, plan, k }); racks.push([x, z, row]); }
  for (const row of [-1, 1]) { b.box(M.steel, 1.9, .02, .14, 0, 1.13, row * .54).box(M.steel, 1.9, .05, .012, 0, 1.15, row * .54 - .07).box(M.steel, 1.9, .05, .012, 0, 1.15, row * .54 + .07); for (let k = 0; k < 5; k++) b.cyl(M.ink, .012, 1.86, 0, 1.15, row * .54 - .04 + k * .02, { rz: Math.PI / 2, seg: 6 }); }
  b.box(glow(cold, 2.4), 1.72, .006, .04, 0, .043, 0, { cast: false }); for (const s of [-1, 1]) b.box(glow(cold, 1.2), 1.72, .006, .012, 0, .043, s * .26, { cast: false });
  fx(ctx, mesh(g, new THREE.BoxGeometry(1.7, .96, .5), soft(cold, .035), 0, .54, 0, { cast: false }));
  // three agents going from rack to rack
  const agents = [acc, 0x6fe3ff, 0xffffff].map((c, j) => { const a = P.grp(g, 0, 1.3, 0); fx(ctx, mesh(a, new THREE.SphereGeometry(.03, 14, 10), glow(c, 5), 0, 0, 0, { cast: false })); fx(ctx, mesh(a, new THREE.SphereGeometry(.085, 14, 10), soft(c, .16), 0, 0, 0, { cast: false })); const scan = fx(ctx, mesh(a, new THREE.PlaneGeometry(.3, .012), soft(c, .8), 0, -.4, 0, { cast: false })); return { a, scan, j }; });
  every(ctx, Z, g, 5, (t, k) => { const q = k % 2; leds[q].forEach(l => { if (R() < .3) l[0] = R(); if (R() < .1) l[1] = R(); if (R() < .4) l[2] = R(); }); drawF(q); });
  Z.tick.push((t, dt) => { fills.forEach(({ f, plan, k }) => { const u = (t * .06 + k * .13) % 1, h = Math.max(.004, plan * smooth(0, .62, u) * (1 - smooth(.94, 1, u))); f.scale.y = h; f.position.y = 1.2 + h / 2; });
    agents.forEach(({ a, scan, j }) => { const step = t * .42 + j * 1.37, i = Math.floor(hash(Math.floor(step) + j * 17) * 8), [x, z, row] = racks[i], tz = z - row * .29, e = Math.min(1, dt * 3.2); a.position.x += (x - a.position.x) * e; a.position.z += (tz - a.position.z) * e; a.position.y = 1.12 + Math.sin(t * 2 + j) * .02; scan.rotation.y = row > 0 ? Math.PI : 0; scan.position.y = -.12 - ((step % 1)) * .9; scan.material.opacity = (step % 1) < .85 ? .7 : 0; }); });
  b.finish();
}

export const DIORAMAS = [src, empowerreg, pendar, bose, rtx, aws];
void FONT_D;
