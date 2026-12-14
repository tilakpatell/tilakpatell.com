// The Projects station’s architecture and the space outside it: the sky, the
// hangar, the promenade, the four project bays and the observation deck.
// The owner’s reference station’s world.js, converted one for one onto the
// site’s kit (lib/three/built/): the same rooms, boxes, pieces and numbers.

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, TAU, canvasTex, paintDecal, wrapText, FONT_D, FONT_M, seeded } from '../../../../../lib/three/built/kit';

export const SUN = new THREE.Vector3(-0.3, 0.3, -0.9).normalize();
const PLANET_DIR = new THREE.Vector3(0.15, -0.62, -0.77).normalize();
const PLANET_R = 900,
  PLANET_D = PLANET_R / Math.sin((44 * Math.PI) / 180);

// Bay layout: centre x, which side of the promenade, accent colour.
export const BAYS = {
  bayA: { cx: 36, front: true, accent: 0x9bbc0f, code: 'A', name: 'GAME BOY EMULATOR' },
  bayB: { cx: 58, front: true, accent: 0xffc35a, code: 'B', name: 'OPEN SOURCE' },
  bayC: { cx: 36, front: false, accent: 0x3ee6b0, code: 'C', name: 'GPU CHECKPOINT-RESTART' },
  bayD: { cx: 58, front: false, accent: 0x6aa8ff, code: 'D', name: 'DEVSPACE' },
};

// Walkable rectangles [x0, x1, z0, z1]; the camera must stay inside their union.
export const WALK = [
  [-21, 21, -29.2, 29],
  [20.5, 24, 9.1, 14.9],
  [23.5, 74.5, 8.7, 15.3],
  [31.7, 40.3, 6.8, 9],
  [28.7, 43.3, -5.3, 7.0],
  [53.7, 62.3, 6.8, 9],
  [50.7, 65.3, -5.3, 7.0],
  [31.7, 40.3, 15, 17.2],
  [28.7, 43.3, 17.0, 29.3],
  [53.7, 62.3, 15, 17.2],
  [50.7, 65.3, 17.0, 29.3],
  [73, 75, 9.1, 14.9],
  [74.7, 99.3, -1.3, 25.3],
  [-14.8, 14.8, -36.2, -29],
];

// ── helpers ──
function floor(ctx, Z, mat, x0, x1, z0, z1) {
  const w = x1 - x0,
    d = z1 - z0,
    g = new THREE.PlaneGeometry(w, d),
    t = mat.userData.tile || 2,
    uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * w) / t, (z0 + (1 - uv.getY(i)) * d) / t);
  const m = mesh(Z.group, g, mat, (x0 + x1) / 2, 0, (z0 + z1) / 2, { rx: -Math.PI / 2, cast: false, recv: true });
  ctx.floors.push(m);
  return m;
}
function decal(Z, tex, w, d, x, z, ry = 0, y = 0.006, opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    roughness: opts.rough ?? 0.62,
    metalness: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    opacity: opts.opacity ?? 1,
  });
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  const o = mesh(Z.group, g, m, x, y, z, { ry, cast: false, recv: true });
  o.renderOrder = 2;
  return o;
}
// Self-lit sign on a dark backing plate. ry = 0 faces +z.
export function sign(ctx, Z, w, h, x, y, z, ry, tex, boost = 1.5, frame = true) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  Z.group.add(g);
  if (frame) mesh(g, new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.08), ctx.L.blackMetal, 0, 0, -0.05, { cast: false });
  const s = mesh(g, new THREE.PlaneGeometry(w, h), screenMat(tex, boost, { transparent: false, side: THREE.FrontSide }), 0, 0, 0);
  s.material.depthWrite = true;
  return g;
}
const hex = (c) => '#' + new THREE.Color(c).getHexString();

// ── space ──
const NOISE_GLSL = /* glsl */ `
  float hash13( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
  float vnoise( vec3 p ) {
    vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( hash13( i ), hash13( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash13( i + vec3( 0, 1, 0 ) ), hash13( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                mix( mix( hash13( i + vec3( 0, 0, 1 ) ), hash13( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash13( i + vec3( 0, 1, 1 ) ), hash13( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
  }
  float fbm( vec3 p ) { float a = 0.5, s = 0.0; for ( int i = 0; i < 5; i++ ) { s += a * vnoise( p ); p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.96875; }
  float fbm3( vec3 p ) { float a = 0.5, s = 0.0; for ( int i = 0; i < 3; i++ ) { s += a * vnoise( p ); p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.875; }`;

export function buildSky(ctx) {
  const g = new THREE.Group();
  g.name = 'sky';
  ctx.scene.add(g);
  const turn = ctx.turn ?? new THREE.Matrix4();
  const at = new THREE.Vector3();
  const follow = (m, off) => {
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    // (round the eye, wherever it is; turned as the station is turned, where whoever stages it has turned it:
    // ctx.turn, the station’s own frame in the world, a rotation)
    m.onBeforeRender = function (r, s, cam) {
      const e = cam.matrixWorld.elements;
      at.copy(off).applyMatrix4(turn);
      this.matrixWorld.copy(turn).setPosition(e[12] + at.x, e[13] + at.y, e[14] + at.z);
    };
    ctx.noAO.push(m);
    g.add(m);
    return m;
  };
  const farVS = /* glsl */ `
    varying vec3 vP; varying vec3 vW;
    void main() { vP = position; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = ( projectionMatrix * viewMatrix * w ).xyww; }`;
  const uni = { uSun: { value: SUN }, uTime: { value: 0 }, uPC: { value: PLANET_DIR.clone().multiplyScalar(PLANET_D) }, uPR: { value: PLANET_R }, uTurn: { value: new THREE.Matrix3().setFromMatrix4(turn).transpose() } };
  ctx.skyU = uni;

  // star dome + sun disc
  const dome = follow(
    new THREE.Mesh(
      new THREE.SphereGeometry(1500, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: uni,
        vertexShader: farVS,
        fragmentShader: /* glsl */ `
      uniform vec3 uSun; varying vec3 vP;
      ${NOISE_GLSL}
      vec3 stars( vec3 d, float sc, float th, float rad ) {
        vec3 p = d * sc, ip = floor( p ), fp = fract( p );
        float h = hash13( ip );
        vec3 o = vec3( hash13( ip + 1.3 ), hash13( ip + 2.7 ), hash13( ip + 4.1 ) ) * 0.6 + 0.2;
        float b = step( th, h ) * smoothstep( rad, 0.0, length( fp - o ) );
        vec3 col = mix( vec3( 1.0, 0.76, 0.56 ), vec3( 0.68, 0.82, 1.0 ), hash13( ip + 7.7 ) );
        return col * b * ( 0.5 + 3.5 * pow( hash13( ip + 9.1 ), 5.0 ) );
      }
      void main() {
        vec3 d = normalize( vP );
        vec3 c = stars( d, 70.0, 0.93, 0.16 ) * 1.6 + stars( d, 130.0, 0.9, 0.2 ) + stars( d, 230.0, 0.86, 0.28 ) * 0.55;
        float band = exp( -pow( dot( d, normalize( vec3( 0.35, 0.8, 0.48 ) ) ) * 3.2, 2.0 ) );
        float neb = fbm( d * 3.0 + 4.0 ) * fbm( d * 9.0 );
        c += band * ( vec3( 0.045, 0.05, 0.075 ) * neb * 2.2 + stars( d, 320.0, 0.6, 0.3 ) * 0.25 );
        c += vec3( 0.006, 0.008, 0.014 );
        float sd = max( dot( d, uSun ), 0.0 );
        c += vec3( 1.0, 0.93, 0.82 ) * ( smoothstep( 0.99988, 0.99996, sd ) * 30.0 + pow( sd, 2600.0 ) * 2.5 + pow( sd, 140.0 ) * 0.16 + pow( sd, 14.0 ) * 0.02 );
        gl_FragColor = vec4( c, 1.0 );
      }`,
      }),
    ),
    new THREE.Vector3(),
  );
  dome.renderOrder = 1000;

  // planet
  const planet = follow(
    new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_R, 96, 64),
      new THREE.ShaderMaterial({
        depthWrite: false,
        uniforms: uni,
        vertexShader: farVS,
        fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform float uTime; uniform mat3 uTurn; varying vec3 vP; varying vec3 vW;
      ${NOISE_GLSL}
      void main() {
        vec3 n = normalize( vP ), V = uTurn * normalize( cameraPosition - vW );
        vec3 q = n * 2.3 + vec3( 3.1, 1.7, 5.3 );
        vec3 warp = vec3( fbm3( q * 1.4 ), fbm3( q * 1.4 + 4.2 ), fbm3( q * 1.4 + 8.1 ) );
        float h = fbm( q + warp * 0.9 );
        float land = smoothstep( 0.5, 0.545, h ), lat = abs( n.y );
        vec3 ocean = mix( vec3( 0.004, 0.018, 0.055 ), vec3( 0.012, 0.07, 0.13 ), smoothstep( 0.36, 0.5, h ) );
        float dry = fbm( q * 3.1 + 10.0 );
        vec3 landc = mix( vec3( 0.028, 0.065, 0.022 ), vec3( 0.17, 0.125, 0.07 ), smoothstep( 0.38, 0.62, dry + ( 0.45 - lat ) * 0.35 ) );
        landc = mix( landc, vec3( 0.11, 0.1, 0.095 ), smoothstep( 0.62, 0.72, h ) );
        vec3 alb = mix( ocean, landc, land );
        float ice = smoothstep( 0.8, 0.9, lat + ( h - 0.5 ) * 0.3 );
        alb = mix( alb, vec3( 0.7, 0.76, 0.82 ), ice );
        vec3 cq = n * 3.6 + vec3( uTime * 0.0035, 0.0, uTime * 0.002 );
        float cw = fbm3( cq * 0.8 + 7.0 );
        float clouds = smoothstep( 0.48, 0.7, fbm( cq + vec3( cw * 1.7, cw * 0.8, -cw * 1.3 ) ) );
        float ndl = dot( n, uSun ), day = smoothstep( -0.1, 0.2, ndl );
        vec3 sunC = mix( vec3( 1.0, 0.5, 0.24 ), vec3( 1.0, 0.97, 0.92 ), smoothstep( -0.02, 0.13, ndl ) );
        alb = alb * 1.6 + vec3( 0.012, 0.03, 0.07 );
        vec3 col = alb * day * sunC * 2.0;
        vec3 hv = normalize( uSun + V );
        col += sunC * pow( max( dot( n, hv ), 0.0 ), 160.0 ) * ( 1.0 - land ) * ( 1.0 - clouds ) * 2.5 * day;
        col = mix( col, vec3( 0.86, 0.89, 0.93 ) * day * sunC * 1.9, clouds * 0.93 );
        float city = smoothstep( 0.62, 0.8, fbm3( q * 70.0 ) ) * smoothstep( 0.5, 0.7, fbm3( q * 9.0 + 3.0 ) ) * land * ( 1.0 - clouds * 0.85 ) * ( 1.0 - ice );
        col += vec3( 1.0, 0.7, 0.36 ) * city * ( 1.0 - smoothstep( -0.2, -0.04, ndl ) ) * 2.2;
        float rim = pow( 1.0 - max( dot( n, V ), 0.0 ), 4.0 );
        float tw = smoothstep( -0.14, 0.0, ndl ) * ( 1.0 - smoothstep( 0.0, 0.16, ndl ) );
        col = mix( col, vec3( 0.3, 0.55, 1.0 ) * day * 1.3, rim * 0.55 );
        col += vec3( 1.0, 0.42, 0.13 ) * tw * ( 0.1 + rim * 0.7 ) + vec3( 0.004, 0.01, 0.026 ) * rim;
        gl_FragColor = vec4( col, 1.0 );
      }`,
      }),
    ),
    uni.uPC.value,
  );
  planet.renderOrder = 1001;

  // atmosphere halo: analytic limb glow outside the disc
  const halo = follow(
    new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_R * 1.09, 64, 48),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        transparent: true,
        blending: THREE.AdditiveBlending,
        uniforms: uni,
        vertexShader: farVS,
        fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform vec3 uPC; uniform float uPR; uniform mat3 uTurn; varying vec3 vW;
      void main() {
        vec3 v = uTurn * normalize( vW - cameraPosition );
        float b = dot( v, uPC ), d2 = dot( uPC, uPC ) - b * b;
        if ( d2 < uPR * uPR || b < 0.0 ) discard;
        float alt = ( sqrt( d2 ) - uPR ) / uPR;
        vec3 n = normalize( v * b - uPC );
        float ndl = dot( n, uSun );
        float glowA = exp( -alt / 0.006 ) * 1.3 + exp( -alt / 0.022 ) * 0.1;
        vec3 atm = mix( vec3( 1.0, 0.38, 0.1 ), vec3( 0.3, 0.58, 1.0 ), smoothstep( -0.1, 0.1, ndl ) );
        gl_FragColor = vec4( atm * glowA * smoothstep( -0.32, 0.1, ndl ) * 0.8, 1.0 );
      }`,
      }),
    ),
    uni.uPC.value,
  );
  halo.renderOrder = -100;
  return g;
}

// ── hangar ──
export function buildHangar(ctx) {
  const { L, zones } = ctx,
    Z = zones.hangar,
    b = createBuilder(Z.group),
    G = Z.group;
  floor(ctx, Z, L.deck, -22.9, 22.9, -37, 30.9);
  // shell
  b.bb(L.wall, -23, 23, 0, 16, 30, 31);
  b.bb(L.wall, -23, -22, 0, 16, -31, 31);
  b.bb(L.wall, 22, 23, 0, 16, -31, 8.5).bb(L.wall, 22, 23, 0, 16, 15.5, 31).bb(L.wall, 22, 23, 4.4, 16, 8.5, 15.5);
  b.bb(L.wall, -23, -16, 0, 16, -31, -30).bb(L.wall, 16, 23, 0, 16, -31, -30).bb(L.wall, -16, 16, 12, 16, -31, -30);
  b.bb(L.panelDark, -23.5, 23.5, 16, 17, -31.5, 31.5);
  // apron outside the field
  b.bb(L.hull, -23, 23, -1, -0.02, -37.2, -31);
  for (const s of [-1, 1]) b.bb(L.hull, s * 16.2 - 0.3, s * 16.2 + 0.3, 0, 0.5, -37, -31);
  for (let x = -15; x <= 15; x += 3) b.box(glow(0x9fd8ff, 5), 0.22, 0.06, 0.22, x, 0.04, -36.6);
  // bay door frame
  for (const s of [-1, 1]) {
    b.box(L.hull, 0.7, 12, 2.4, s * 15.65, 6, -30.5);
    b.box(L.hazard, 0.06, 11.2, 1.3, s * 15.28, 5.6, -30.6);
    b.box(L.hull, 3.6, 0.9, 2.4, s * 13.9, 10.35, -30.5, { rz: -s * 0.785 });
    b.box(glow(0xbfe8ff, 6), 0.09, 10.6, 0.09, s * 15.26, 5.4, -29.25);
    b.box(L.hull, 0.5, 0.5, 0.5, s * 15.1, 11.2, -29.1);
  }
  b.box(L.hull, 31.4, 0.9, 2.4, 0, 11.6, -30.5);
  b.box(L.hazard, 24, 0.06, 1.3, 0, 11.13, -30.6);
  b.box(glow(0xbfe8ff, 6), 24, 0.09, 0.09, 0, 11.1, -29.25);
  // ribs + roof structure
  const RIBS = [-25, -14, -3, 8, 19];
  for (const z of RIBS) {
    for (const s of [-1, 1]) {
      b.box(L.hull, 1.0, 16, 0.8, s * 21.5, 8, z);
      b.box(L.hull, 1.5, 0.3, 1.0, s * 21.3, 1.2, z);
      b.box(L.hull, 4.2, 0.45, 0.5, s * 19.6, 13.9, z, { rz: s * 0.72 });
      b.box(glow(0xffb454, 3), 0.05, 3.2, 0.1, s * 20.98, 3.4, z);
    }
    b.box(L.hull, 44, 1.0, 0.7, 0, 15.5, z).box(L.hull, 44, 0.22, 1.3, 0, 14.95, z);
  }
  for (const x of [-15, -5, 5, 15]) b.box(L.hull, 0.5, 0.6, 61, x, 15.7, 0);
  // ceiling light fixtures
  for (const z of [-19.5, -8.5, 2.5, 13.5, 24.5])
    for (const x of [-9, 9]) {
      b.box(L.hull, 2.5, 0.34, 5.2, x, 14.45, z);
      b.box(glow(0xfff0dc, 4.5), 2.05, 0.04, 4.7, x, 14.26, z);
      for (const dz of [-2, 2]) b.cyl(L.steel, 0.04, 0.55, x, 14.88, z + dz, { seg: 8 });
    }
  // west catwalk
  b.bb(L.grate, -22, -19.2, 6, 6.05, -28.5, 28.5);
  b.bb(L.hull, -19.4, -19.2, 5.78, 6.1, -28.5, 28.5);
  for (let z = -28.4; z <= 28.5; z += 2.84) b.box(L.steel, 0.07, 1.1, 0.07, -19.28, 6.62, z);
  for (const y of [6.6, 7.14]) b.box(L.steel, 0.06, 0.06, 57, -19.28, y, 0);
  for (const z of RIBS) {
    b.box(L.hull, 2.6, 0.26, 0.3, -20.5, 5.84, z);
    b.box(L.hull, 2.9, 0.2, 0.26, -20.7, 4.95, z, { rz: -0.62 });
  }
  // control room on the east wall
  b.bb(L.hullLight, 18.4, 22, 6, 10, -13.5, -3.5);
  b.bb(L.hull, 18.2, 22, 5.7, 6, -13.7, -3.3).bb(L.hull, 18.2, 22, 10, 10.3, -13.7, -3.3);
  for (const z of [-13.4, -10.9, -8.5, -6.1, -3.6]) b.box(L.hull, 0.12, 2.2, 0.16, 18.36, 8.2, z);
  const win = canvasTex(1024, 256, (c, w, h) => {
    const g2 = c.createLinearGradient(0, 0, 0, h);
    g2.addColorStop(0, '#f6b25e');
    g2.addColorStop(1, '#5a2c12');
    c.fillStyle = g2;
    c.fillRect(0, 0, w, h);
    const R = seeded(4);
    for (let i = 0; i < 9; i++) {
      const x = 30 + i * 112,
        y = 90 + R() * 30;
      c.fillStyle = '#081018';
      c.fillRect(x, y, 84, 120);
      c.fillStyle = ['#6fd6ff', '#ffb454', '#8cffb0'][i % 3];
      for (let k = 0; k < 9; k++) c.fillRect(x + 8, y + 10 + k * 11, 20 + R() * 50, 4);
    }
    c.fillStyle = 'rgba(20,10,4,.75)';
    for (const x of [210, 520, 800]) {
      c.beginPath();
      c.ellipse(x, 120, 26, 34, 0, 0, 7);
      c.fill();
      c.fillRect(x - 46, 150, 92, 110);
    }
  });
  const wm = mesh(G, new THREE.PlaneGeometry(9.8, 2.1), screenMat(win, 2.2, { transparent: false, side: THREE.FrontSide }), 18.38, 8.2, -8.5, { ry: -Math.PI / 2 });
  wm.material.depthWrite = true;
  for (const z of [-12, -5]) b.box(L.hull, 0.3, 6, 0.3, 19, 3, z, {});
  // pipes
  for (const [y, r, m] of [
    [11, 0.14, L.copper],
    [11.5, 0.2, L.steel],
    [12.05, 0.13, L.pRed],
  ]) {
    b.cyl(m, r, 60, -21.72, y, 0, { rx: Math.PI / 2, seg: 14 });
    b.cyl(m, r, 44, 0, y + 1.2, 29.72, { rz: Math.PI / 2, seg: 14 });
  }
  for (const [y, r, m] of [
    [12.6, 0.18, L.steel],
    [13.15, 0.12, L.copper],
  ])
    b.cyl(m, r, 60, 21.72, y, 0, { rx: Math.PI / 2, seg: 14 });
  for (const z of [-19.5, -8.5, 2.5, 13.5, 24.5]) {
    b.box(L.hull, 0.5, 1.5, 0.12, -21.7, 11.5, z);
    b.box(L.hull, 0.5, 1.0, 0.12, 21.7, 12.85, z);
  }
  // overhead crane
  for (const s of [-1, 1]) b.box(L.hull, 0.45, 0.55, 58, s * 13.4, 13.5, 0);
  b.box(L.pYellow, 27.4, 0.9, 1.1, 0, 13.65, -17).box(L.hazard, 1.2, 0.92, 1.12, -12.6, 13.65, -17).box(L.hazard, 1.2, 0.92, 1.12, 12.6, 13.65, -17);
  b.box(L.hull, 1.7, 0.7, 1.7, 6, 12.95, -17).cyl(L.steel, 0.035, 3.4, 6, 10.9, -17, { seg: 8 }).box(L.pYellow, 0.55, 0.7, 0.4, 6, 8.9, -17);
  b.geo(L.steel, new THREE.TorusGeometry(0.2, 0.05, 8, 16, Math.PI * 1.4), 6, 8.38, -17, { rz: -2.2 });
  // crates
  const crate = (m, w, h, d, x, y, z, ry = 0) => b.box(m, w, h, d, x, y + h / 2, z, { ry });
  crate(L.crateBlue, 2.4, 2.4, 2.4, -18.6, 0, 25.6, 0.04);
  crate(L.crateSand, 2.4, 2.4, 2.4, -15.9, 0, 26, -0.06);
  crate(L.crateOlive, 2.4, 2.4, 2.4, -17.4, 2.4, 25.8, 0.12);
  crate(L.crateGrey, 1.3, 1.3, 1.3, -13.6, 0, 24.3, 0.5);
  crate(L.crateOrange, 1.3, 1.3, 1.3, -18.9, 0, 22.4, 0.1);
  crate(L.crateBlue, 1.3, 1.3, 1.3, -18.8, 1.3, 22.5, -0.2);
  crate(L.crateSand, 1.3, 1.3, 1.3, -17.2, 0, 21.7, 0.3);
  crate(L.crateOlive, 2.4, 2.4, 2.4, 18.4, 0, -24.5, 0.03);
  crate(L.crateGrey, 2.4, 2.4, 2.4, 18.3, 0, -21.6, -0.05);
  crate(L.crateOrange, 2.4, 2.4, 2.4, 18.5, 2.4, -23.1, 0.1);
  crate(L.crateBlue, 1.3, 1.3, 1.3, 15.6, 0, -24.9, 0.4);
  crate(L.crateSand, 1.3, 1.3, 1.3, 15.9, 0, -22.2, -0.3);
  crate(L.crateGrey, 1.3, 1.3, 1.3, 19.2, 0, 26.4, 0.1);
  crate(L.crateOlive, 1.3, 1.3, 1.3, 17.6, 0, 26.7, -0.15);
  crate(L.crateOrange, 1.3, 1.3, 1.3, 18.5, 1.3, 26.5, 0.3);
  // barrels
  const R = seeded(21);
  for (const [x, z] of [
    [-18.5, -22],
    [-17.7, -22.4],
    [-18.2, -21.2],
    [-17.2, -21.5],
    [-16.5, -22.3],
    [-18.9, -20.4],
  ]) {
    const m = [L.pRed, L.pBlue, L.pWhite][Math.floor(R() * 3)];
    b.cyl(m, 0.31, 0.92, x, 0.46, z, { seg: 20, tile: 1 });
    for (const y of [0.25, 0.68]) b.cyl(m, 0.325, 0.04, x, y, z, { seg: 20 });
    b.cyl(L.steel, 0.28, 0.02, x, 0.93, z, { seg: 20 });
  }
  // fuel bowser + hose
  b.cyl(L.whiteGloss, 0.85, 3.3, 7.5, 1.55, -13, { rz: Math.PI / 2, seg: 32 });
  for (const s of [-1, 1]) {
    b.geo(L.whiteGloss, new THREE.SphereGeometry(0.85, 24, 12, 0, TAU, 0, Math.PI / 2), 7.5 + s * 1.65, 1.55, -13, { rz: (-s * Math.PI) / 2, sy: 0.5 });
    b.cyl(L.pOrange, 0.87, 0.12, 7.5 + s * 1.0, 1.55, -13, { rz: Math.PI / 2, seg: 32 });
  }
  b.box(L.hull, 3.9, 0.22, 1.5, 7.5, 0.55, -13);
  for (const sx of [-1.4, 1.4]) for (const sz of [-0.8, 0.8]) b.cyl(L.rubber, 0.34, 0.22, 7.5 + sx, 0.34, -13 + sz, { rx: Math.PI / 2, seg: 20 });
  b.box(L.pOrange, 0.5, 0.7, 0.6, 5.3, 1.1, -13);
  // (the reference ran it up to its own ship's belly on the pad; no ship stands there till yours lands, so it
  // lies on the deck beside the bowser, off the line a ship comes in on)
  const hose = new THREE.CatmullRomCurve3([
    new THREE.Vector3(5.1, 1.0, -13),
    new THREE.Vector3(4.6, 0.12, -12.4),
    new THREE.Vector3(4.9, 0.07, -11.0),
    new THREE.Vector3(6.1, 0.07, -10.4),
    new THREE.Vector3(7.3, 0.07, -10.9),
    new THREE.Vector3(7.6, 0.07, -11.6),
  ]);
  b.geo(L.rubber, new THREE.TubeGeometry(hose, 60, 0.055, 8), 0, 0, 0);
  // tool chest, cones, work lights
  b.box(L.redGloss, 1.5, 0.95, 0.62, 9.5, 0.62, 3.5, { ry: 0.5 });
  b.box(L.blackMetal, 1.52, 0.04, 0.64, 9.5, 1.11, 3.5, { ry: 0.5 });
  for (const y of [0.36, 0.62, 0.88]) b.box(L.steel, 1.1, 0.03, 0.02, 9.5 - 0.149, y, 3.5 + 0.273, { ry: 0.5 });
  for (const [x, z] of [
    [4.5, -14.5],
    [-11, -12.5],
    [-12.5, 0],
    [5.2, 2.6],
    [-3.5, 5.5],
  ]) {
    b.cyl(L.pOrange, 0.2, 0.55, x, 0.3, z, { r2: 0.04, seg: 16 });
    b.box(L.pOrange, 0.46, 0.04, 0.46, x, 0.02, z);
    b.cyl(L.pWhite, 0.145, 0.1, x, 0.36, z, { r2: 0.12, seg: 16 });
  }
  ctx.workLights = [];
  for (const [x, z, ry] of [
    [10.5, -2.5, -1.9],
    [-13, 5, 1.2],
  ]) {
    b.cyl(L.blackMetal, 0.03, 2.1, x, 1.05, z, { seg: 8 });
    for (let k = 0; k < 3; k++)
      b.cyl(L.blackMetal, 0.02, 1.0, x + Math.cos(k * 2.09) * 0.32, 0.42, z + Math.sin(k * 2.09) * 0.32, { seg: 6, rz: Math.cos(k * 2.09) * 0.7, rx: -Math.sin(k * 2.09) * 0.7 });
    b.box(L.pYellow, 0.62, 0.42, 0.14, x, 2.2, z, { ry });
    b.box(glow(0xffe2b8, 9), 0.54, 0.34, 0.02, x + Math.sin(ry) * 0.08, 2.2, z + Math.cos(ry) * 0.08, { ry });
    ctx.workLights.push([x + Math.sin(ry) * 0.5, 2.2, z + Math.cos(ry) * 0.5]);
  }
  // door beacons (animated)
  const beacons = [];
  for (const s of [-1, 1]) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffa020 });
    beacons.push(m);
    mesh(G, new THREE.SphereGeometry(0.2, 16, 8, 0, TAU, 0, Math.PI / 2), m, s * 15.1, 11.45, -29.1);
  }
  Z.tick.push((t) => {
    const k = Math.pow(Math.max(0, Math.sin(t * 2.6)), 6);
    beacons[0].color.setRGB(1 + k * 14, 0.6 + k * 6, 0.1);
    beacons[1].color.copy(beacons[0].color);
  });
  // floor paint
  const yel = new THREE.MeshStandardMaterial({ color: 0xc9941a, roughness: 0.62, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  yel.userData.shared = true;
  const wht = yel.clone();
  wht.color.set(0xc4c7cb);
  wht.userData.shared = true;
  b.box(L.hazard, 30.4, 0.012, 1.4, 0, 0.007, -28.6, { cast: false });
  for (let z = -26.5; z < -15; z += 3.4) b.box(yel, 0.28, 0.01, 2, -3, 0.006, z, { cast: false });
  for (const s of [-1, 1]) b.box(wht, 0.16, 0.01, 54, s * 17.6, 0.006, -0.5, { cast: false });
  b.box(wht, 35.2, 0.01, 0.16, 0, 0.006, 26.5, { cast: false });
  const pad = paintDecal(
    1024,
    1024,
    (c) => {
      c.strokeStyle = '#d9a520';
      c.lineWidth = 22;
      c.beginPath();
      c.arc(512, 512, 478, 0, 7);
      c.stroke();
      c.lineWidth = 9;
      c.setLineDash([50, 34]);
      c.beginPath();
      c.arc(512, 512, 385, 0, 7);
      c.stroke();
      c.setLineDash([]);
      c.strokeStyle = '#cfd2d6';
      c.lineWidth = 12;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        c.beginPath();
        c.moveTo(512 + Math.cos(a) * 250, 512 + Math.sin(a) * 250);
        c.lineTo(512 + Math.cos(a) * 385, 512 + Math.sin(a) * 385);
        c.stroke();
      }
      c.fillStyle = '#cfd2d6';
      c.font = `700 150px ${FONT_D}`;
      c.textAlign = 'center';
      c.fillText('01', 512, 950 - 20);
      c.font = `600 44px ${FONT_D}`;
      c.fillText('PAD', 512, 118);
    },
    0.5,
    3,
  );
  decal(Z, pad, 24, 24, -2, -3, 0.5);
  const mk = (txt, px, w, h, col = '#cfd2d6') =>
    paintDecal(
      w,
      h,
      (c) => {
        c.fillStyle = col;
        c.font = `700 ${px}px ${FONT_D}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(txt, w / 2, h / 2 + px * 0.04);
      },
      0.52,
      px,
    );
  decal(Z, mk('HANGAR BAY 01', 150, 1536, 200), 15, 1.95, -3, 12.2, Math.PI);
  decal(Z, mk('TP-01  ·  KEEP CLEAR OF FIELD', 96, 2048, 128, '#d9a520'), 22, 1.38, 0, -26.6);
  decal(Z, mk('PROJECT BAYS  ▶', 120, 1024, 160, '#d9a520'), 7.6, 1.2, 15.6, 12);
  // signage
  const board = canvasTex(2048, 820, (c, w, h) => {
    c.fillStyle = '#05090e';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(111,214,255,.25)';
    c.lineWidth = 2;
    for (let x = 0; x < w; x += 64) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, h);
      c.stroke();
    }
    for (let y = 0; y < h; y += 64) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    c.fillStyle = '#ffb454';
    c.fillRect(70, 70, 12, 200);
    c.fillStyle = '#ffb454';
    c.font = `500 38px ${FONT_M}`;
    c.fillText('ORBITAL STATION TP-01  /  HANGAR BAY 01', 110, 104);
    c.fillStyle = '#eef4fa';
    c.font = `700 170px ${FONT_D}`;
    c.fillText('TILAK PATEL', 104, 262);
    c.fillStyle = '#9fb3c6';
    c.font = `500 44px ${FONT_D}`;
    c.fillText('B.S. Computer Science  ·  Northeastern University  ·  May 2027', 110, 340);
    const rows = [
      ['BAY A', 'Game Boy emulator', 'C++ · SDL3 · CMake'],
      ['BAY B', 'Open source: github/awesome-copilot', 'Python · Copilot SDK'],
      ['BAY C', 'GPU checkpoint-restart research', 'C · MPI · NCCL · Linux'],
      ['BAY D', 'Devspace, HackBeanpot 1st place', 'Java · React · Spring Boot · CUDA'],
      ['DECK', 'Mission log: AWS · RTX · Bose · Pendar · SRC', '2025 to present'],
    ];
    rows.forEach((r, i) => {
      const y = 440 + i * 72;
      c.fillStyle = 'rgba(111,214,255,.1)';
      c.fillRect(104, y - 44, w - 208, 60);
      c.fillStyle = '#6fd6ff';
      c.font = `600 40px ${FONT_M}`;
      c.fillText(r[0], 124, y);
      c.fillStyle = '#eef4fa';
      c.font = `600 42px ${FONT_D}`;
      c.fillText(r[1], 300, y);
      c.fillStyle = '#9fb3c6';
      c.font = `400 34px ${FONT_M}`;
      c.textAlign = 'right';
      c.fillText(r[2], w - 124, y);
      c.textAlign = 'left';
    });
  });
  sign(ctx, Z, 15, 6, -4, 8.6, 29.9, Math.PI, board, 1.25);
  const pdoor = canvasTex(1024, 128, (c, w, h) => {
    c.fillStyle = '#06090d';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffb454';
    c.font = `600 70px ${FONT_D}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('PROMENADE  ·  PROJECT BAYS', w / 2, h / 2 + 4);
  });
  sign(ctx, Z, 6.4, 0.8, 21.94, 5.1, 12, -Math.PI / 2, pdoor, 2);
  const wallNo = paintDecal(
    512,
    512,
    (c) => {
      c.fillStyle = '#d7dadd';
      c.font = `700 400px ${FONT_D}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('01', 256, 276);
    },
    0.5,
    9,
  );
  for (const [x, ry, z] of [
    [-21.96, Math.PI / 2, -8.5],
    [21.96, -Math.PI / 2, 24],
  ]) {
    const m = new THREE.MeshStandardMaterial({ map: wallNo, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    mesh(G, new THREE.PlaneGeometry(4.6, 4.6), m, x, 3.4, z, { ry, cast: false });
  }
  b.finish();

  // force field
  const ff = new THREE.Mesh(
    new THREE.PlaneGeometry(30.6, 11.2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: /* glsl */ `
      uniform float uTime; varying vec2 vUv;
      float hexd( vec2 p ) { p = abs( p ); return max( dot( p, vec2( 0.5, 0.866 ) ), p.x ); }
      void main() {
        vec2 p = vUv * vec2( 30.6, 11.2 ) * 1.1, r = vec2( 1.0, 1.732 ), h = r * 0.5;
        vec2 a = mod( p, r ) - h, bb = mod( p - h, r ) - h; vec2 g = dot( a, a ) < dot( bb, bb ) ? a : bb;
        float edge = smoothstep( 0.44, 0.5, hexd( g ) );
        vec2 e = min( vUv, 1.0 - vUv ); float border = smoothstep( 0.04, 0.0, min( e.x * 2.7, e.y ) );
        float wave = 0.5 + 0.5 * sin( vUv.y * 26.0 - uTime * 1.3 + sin( vUv.x * 9.0 ) );
        float aa = edge * ( 0.004 + 0.012 * wave * wave ) + border * 0.35 + 0.004;
        gl_FragColor = vec4( vec3( 0.35, 0.75, 1.0 ) * aa * 1.6, 1.0 );
      }`,
    }),
  );
  ff.position.set(0, 5.55, -30.55);
  G.add(ff);
  ctx.noAO.push(ff);
  // dust in the sun shaft
  const N = 2600,
    pos = new Float32Array(N * 3),
    ph = new Float32Array(N),
    Rd = seeded(8);
  for (let i = 0; i < N; i++) {
    const t = Rd() * 46,
      x = (Rd() * 2 - 1) * 15 - SUN.x * t,
      y = Rd() * 11 - SUN.y * t,
      z = -30 - SUN.z * t;
    if (y < 0.1 || x > 21 || z > 29) {
      i--;
      continue;
    }
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    ph[i] = Rd() * 6.28;
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dg.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
  const dust = new THREE.Points(
    dg,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `attribute float ph; uniform float uTime; uniform float uPx; varying float vA;
      void main(){ vec3 p = position + vec3( sin( uTime * 0.11 + ph ), sin( uTime * 0.07 + ph * 1.7 ) * 0.6, cos( uTime * 0.09 + ph * 1.3 ) ) * 0.5;
        vec4 mv = modelViewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * mv; float d = -mv.z;
        gl_PointSize = uPx * ( 0.6 + fract( ph * 3.7 ) ) * 16.0 / d; vA = smoothstep( 2.0, 7.0, d ) * ( 0.25 + 0.75 * fract( ph * 5.3 ) ); }`,
      fragmentShader: 'varying float vA; void main(){ float d = length( gl_PointCoord - 0.5 ); gl_FragColor = vec4( vec3( 1.0, 0.92, 0.8 ) * smoothstep( 0.5, 0.0, d ) * vA * 0.16, 1.0 ); }',
    }),
  );
  dust.frustumCulled = false;
  G.add(dust);
  ctx.noAO.push(dust);
  ctx.dust = dust;
  ctx.noProbe.push(dust);
  Z.tick.push((t) => {
    ff.material.uniforms.uTime.value = t;
    dust.material.uniforms.uTime.value = t;
  });

  Z.rig = {
    spots: [
      { p: [9, 14.6, 9], t: [-2.5, 1.4, -4.5], c: 0xfff1de, i: 3400, a: 0.62, pen: 0.65, d: 46 },
      { p: [-13, 14.6, 4], t: [-4, 1, -5], c: 0xcfe2ff, i: 1700, a: 0.6, pen: 0.8, d: 46 },
      { p: [5, 14.6, 23], t: [2, 0, 19], c: 0xfff1de, i: 1500, a: 1.0, pen: 0.7, d: 40 },
      { p: [0, 14.6, -19], t: [0, 0, -21], c: 0xe6f0ff, i: 1300, a: 1.0, pen: 0.7, d: 40 },
    ],
    points: [
      { p: ctx.workLights[0], c: 0xffd9a8, i: 70, d: 16 },
      { p: ctx.workLights[1], c: 0xffd9a8, i: 70, d: 16 },
      { p: [17, 8.2, -8.5], c: 0xffb878, i: 60, d: 18 },
      { p: [0, 10.4, -28.4], c: 0x9fd8ff, i: 160, d: 30 },
    ],
  };
}

// ── promenade ──
export function buildPromenade(ctx) {
  const { L, zones } = ctx,
    Z = zones.prom,
    b = createBuilder(Z.group);
  const M = L.rm.prom;
  floor(ctx, Z, M.floor, 22.9, 74.1, 7.4, 16.6);
  for (const [z0, z1] of [
    [7.4, 8],
    [16, 16.6],
  ]) {
    for (const [x0, x1] of [
      [22.95, 31],
      [41, 53],
      [63, 74],
    ])
      b.bb(M.wall, x0, x1, 0, 5, z0, z1);
    for (const [x0, x1] of [
      [31, 41],
      [53, 63],
    ])
      b.bb(M.wall, x0, x1, 4.2, 5, z0, z1);
  }
  b.bb(M.ceil, 22.95, 74.05, 5, 5.6, 7.4, 16.6);
  b.box(L.hull, 51, 0.14, 2.6, 48.5, 4.93, 12);
  for (const z of [9.25, 14.75]) {
    b.box(glow(0xfff2e0, 5.5), 50.8, 0.05, 0.24, 48.5, 4.97, z);
    b.box(L.hull, 51, 0.1, 0.08, 48.5, 4.95, z + 0.19).box(L.hull, 51, 0.1, 0.08, 48.5, 4.95, z - 0.19);
  }
  for (const [x0, x1] of [
    [23, 31],
    [41, 53],
    [63, 74],
  ])
    for (const z of [8.05, 15.95]) b.box(glow(0x7fd4ff, 2.6), x1 - x0 - 0.3, 0.035, 0.035, (x0 + x1) / 2, 0.07, z);
  for (const x of [24.4, 30.5, 41.5, 47, 52.5, 63.5, 68.2, 72.9]) {
    for (const z of [8.16, 15.84]) {
      b.box(L.hull, 0.5, 5, 0.32, x, 2.5, z);
      b.box(glow(0xffb454, 2.6), 0.05, 3.6, 0.03, x, 2.3, z + (z < 12 ? 0.17 : -0.17));
    }
    b.box(L.hull, 0.5, 0.32, 8, x, 4.84, 12);
  }
  // bay door trims
  for (const key of Object.keys(BAYS)) {
    const B = BAYS[key],
      zw = B.front ? 7.7 : 16.3,
      zf = B.front ? 8.02 : 15.98,
      ry = B.front ? 0 : Math.PI;
    for (const s of [-1, 1]) b.box(L.brushedDark, 0.3, 4.2, 0.76, B.cx + s * 4.85, 2.1, zw);
    b.box(L.brushedDark, 10, 0.2, 0.76, B.cx, 4.1, zw);
    b.box(glow(B.accent, 2.4), 9.4, 0.04, 0.05, B.cx, 3.98, zw + (B.front ? 0.36 : -0.36));
    const t = canvasTex(1024, 128, (c, w, h) => {
      c.fillStyle = '#05080c';
      c.fillRect(0, 0, w, h);
      c.fillStyle = hex(B.accent);
      c.fillRect(0, 0, 150, h);
      c.fillStyle = '#05080c';
      c.font = `700 84px ${FONT_D}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(B.code, 75, h / 2 + 6);
      c.fillStyle = '#eef4fa';
      let fs = 58;
      c.font = `600 ${fs}px ${FONT_D}`;
      while (c.measureText(B.name).width > w - 220 && fs > 30) {
        fs -= 2;
        c.font = `600 ${fs}px ${FONT_D}`;
      }
      c.textAlign = 'left';
      c.fillText(B.name, 186, h / 2 + 5);
    });
    sign(ctx, Z, 5.6, 0.7, B.cx, 4.6, zf, ry, t, 1.8, false);
  }
  // wall boards between the bay doors
  const boardBg = (c, w, h, title, col) => {
    c.fillStyle = '#060a0f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = col;
    c.fillRect(0, 0, w, 10);
    c.font = `500 34px ${FONT_M}`;
    c.fillText(title, 56, 82);
  };
  const skills = canvasTex(2048, 640, (c, w, h) => {
    boardBg(c, w, h, 'TECHNICAL SKILLS', '#6fd6ff');
    const rows = [
      ['Languages', ['Python', 'C/C++', 'Java', 'C#/.NET', 'SQL', 'Assembly (x86)', 'JavaScript']],
      ['Frameworks', ['FastAPI', 'Spring Boot', 'React', 'Node.js', 'PyTorch', 'LangGraph', 'Qt/PySide6']],
      ['Tools & platforms', ['AWS (Redshift, Bedrock)', 'Docker', 'Git', 'Linux', 'GitHub Actions', 'MongoDB', 'Grafana', 'MCP']],
    ];
    rows.forEach((r, i) => {
      const y = 190 + i * 150;
      c.fillStyle = '#eef4fa';
      c.font = `600 52px ${FONT_D}`;
      c.fillText(r[0], 56, y);
      let x = 56;
      c.font = `500 36px ${FONT_M}`;
      for (const s of r[1]) {
        const tw = c.measureText(s).width + 36;
        c.strokeStyle = 'rgba(111,214,255,.55)';
        c.lineWidth = 2;
        c.strokeRect(x, y + 24, tw, 58);
        c.fillStyle = '#bfe6fb';
        c.fillText(s, x + 18, y + 66);
        x += tw + 16;
      }
    });
  });
  sign(ctx, Z, 8.4, 2.62, 47, 2.45, 8.02, 0, skills, 1.3);
  const edu = canvasTex(2048, 640, (c, w, h) => {
    boardBg(c, w, h, 'EDUCATION', '#ffb454');
    c.fillStyle = '#eef4fa';
    c.font = `700 96px ${FONT_D}`;
    c.fillText('Northeastern University', 56, 210);
    c.fillStyle = '#9fb3c6';
    c.font = `500 50px ${FONT_D}`;
    c.fillText('B.S. Computer Science  ·  GPA 3.6 / 4.0  ·  Boston, MA  ·  May 2027', 56, 290);
    c.fillStyle = '#ffb454';
    c.font = `500 34px ${FONT_M}`;
    c.fillText('COURSEWORK', 56, 400);
    c.fillStyle = '#dfe8f0';
    c.font = `500 44px ${FONT_D}`;
    wrapText(c, 'Grad AI  ·  Grad HPC  ·  Algorithms  ·  Computer Systems  ·  Systems Security  ·  Robotics  ·  Theory of Computation', 56, 470, w - 112, 62);
  });
  sign(ctx, Z, 8.4, 2.62, 47, 2.45, 15.98, Math.PI, edu, 1.3);
  const dir = canvasTex(1024, 640, (c, w, h) => {
    boardBg(c, w, h, 'STATION DIRECTORY', '#ffb454');
    [
      ['A', 'Game Boy emulator', '#9bbc0f'],
      ['B', 'Open source', '#ffc35a'],
      ['C', 'GPU checkpoint-restart', '#3ee6b0'],
      ['D', 'Devspace', '#6aa8ff'],
      ['▶', 'Mission log deck', '#eef4fa'],
    ].forEach((r, i) => {
      const y = 180 + i * 96;
      c.fillStyle = r[2];
      c.fillRect(56, y - 54, 70, 70);
      c.fillStyle = '#05080c';
      c.font = `700 52px ${FONT_D}`;
      c.textAlign = 'center';
      c.fillText(r[0], 91, y);
      c.textAlign = 'left';
      c.fillStyle = '#eef4fa';
      c.font = `600 52px ${FONT_D}`;
      c.fillText(r[1], 160, y);
    });
  });
  sign(ctx, Z, 4.2, 2.62, 27.4, 2.45, 15.98, Math.PI, dir, 1.3);
  const ml = canvasTex(1024, 640, (c, w, h) => {
    boardBg(c, w, h, 'AHEAD', '#6fd6ff');
    c.fillStyle = '#eef4fa';
    c.font = `700 120px ${FONT_D}`;
    c.fillText('MISSION LOG', 56, 250);
    c.fillStyle = '#9fb3c6';
    c.font = `500 46px ${FONT_D}`;
    wrapText(c, 'Five roles, 2025 to present: SRC, Pendar, Bose, RTX, AWS', 56, 340, w - 112, 60);
    c.fillStyle = '#6fd6ff';
    c.font = `700 150px ${FONT_D}`;
    c.fillText('▶', 820, 560);
  });
  sign(ctx, Z, 4.2, 2.62, 68.3, 2.45, 8.02, 0, ml, 1.3);
  b.finish();
  Z.rig = {
    spots: [
      { p: [27, 4.7, 12], t: [27.5, 0, 12], c: 0xfff0dc, i: 260, a: 1.0, pen: 0.8, d: 14 },
      { p: [47, 4.7, 12], t: [47, 0, 12], c: 0xfff0dc, i: 260, a: 1.0, pen: 0.8, d: 14 },
      { p: [36, 4.7, 12], t: [36, 0, 12], c: 0xfff0dc, i: 220, a: 1.0, pen: 0.8, d: 14 },
      { p: [58, 4.7, 12], t: [58, 0, 12], c: 0xfff0dc, i: 220, a: 1.0, pen: 0.8, d: 14 },
    ],
    points: [
      { p: [68, 3.6, 12], c: 0xfff0dc, i: 40, d: 14 },
      { p: [41.5, 3, 12], c: 0xffe6cc, i: 16, d: 10 },
      { p: [52.5, 3, 12], c: 0xffe6cc, i: 16, d: 10 },
      { p: [31, 3, 12], c: 0xffe6cc, i: 16, d: 10 },
    ],
  };
}

// ── project bays ──
export function buildBay(ctx, key) {
  const { L, zones } = ctx,
    Z = zones[key],
    B = BAYS[key],
    b = createBuilder(Z.group),
    cx = B.cx,
    H = 6.5;
  const M = L.rm[key];
  const z0 = B.front ? -6 : 16.6,
    z1 = B.front ? 7.4 : 30;
  floor(ctx, Z, M.floor, cx - 8, cx + 8, z0, z1);
  for (const s of [-1, 1]) b.bb(M.wall, cx + (s < 0 ? -8.6 : 8), cx + (s < 0 ? -8 : 8.6), 0, H, z0 - 0.6, z1 + (B.front ? 0.6 : 0));
  if (!B.front) b.bb(M.wall, cx - 8.6, cx + 8.6, 0, H, 30, 30.6);
  else {
    b.bb(M.wall, cx - 8.6, cx - 6, 0, H, -6.6, -6).bb(M.wall, cx + 6, cx + 8.6, 0, H, -6.6, -6);
    b.bb(M.wall, cx - 6, cx + 6, 0, 0.7, -6.6, -6).bb(M.wall, cx - 6, cx + 6, 5.5, H, -6.6, -6);
    b.bb(L.brushedDark, cx - 6, cx + 6, 0.7, 0.82, -6.7, -5.9).bb(L.brushedDark, cx - 6, cx + 6, 5.38, 5.5, -6.7, -5.9);
    for (const x of [-6, -2, 2, 6]) b.box(L.brushedDark, 0.14, 4.8, 0.5, cx + x * 0.99, 3.1, -6.3);
    const gl = mesh(Z.group, new THREE.PlaneGeometry(12, 4.8), L.glass, cx, 3.1, -6.3, { cast: false, recv: false });
    ctx.noAO.push(gl);
  }
  b.bb(M.wall, cx - 8.6, cx + 8.6, 5, H, B.front ? 7.4 : 16, B.front ? 8 : 16.6);
  b.bb(M.ceil, cx - 8.6, cx + 8.6, H, H + 0.6, z0 - 0.6, z1 + 0.6);
  // cove lights
  const zc = (z0 + z1) / 2,
    dz = (z1 - z0) / 2 - 1.5;
  for (const s of [-1, 1]) {
    b.box(glow(0xfff2e0, 4.5), 12.6, 0.05, 0.16, cx, H - 0.03, zc + s * dz);
    b.box(glow(0xfff2e0, 4.5), 0.16, 0.05, dz * 2, cx + s * 6.4, H - 0.03, zc);
  }
  b.box(L.hull, 9, 0.14, 0.14, cx, H - 0.5, zc).box(L.hull, 0.14, 0.14, dz * 2 - 2, cx, H - 0.5, zc);
  for (const s of [-1, 1]) b.box(L.hull, 0.14, 0.14, dz * 2 - 2, cx + s * 3.4, H - 0.5, zc);
  for (const [dx, dzz] of [
    [-3.4, -2.5],
    [3.4, -2.5],
    [-3.4, 2.5],
    [3.4, 2.5],
    [0, 0],
  ]) {
    b.cyl(L.blackMetal, 0.14, 0.34, cx + dx, H - 0.72, zc + dzz, { seg: 16 });
    b.cyl(glow(0xfff2e0, 8), 0.1, 0.02, cx + dx, H - 0.9, zc + dzz, { seg: 16 });
  }
  // fins + accent base line
  for (const s of [-1, 1]) {
    if (key === 'bayC') for (let z = z0 + 1.2; z < z1 - 0.5; z += 2.4) b.box(L.brushedDark, 0.12, H, 0.2, cx + s * 7.93, H / 2, z);
    b.box(glow(B.accent, 2), 0.03, 0.04, z1 - z0 - 0.4, cx + s * 7.96, 0.08, zc);
  }
  if (!B.front) b.box(glow(B.accent, 2), 15.6, 0.04, 0.03, cx, 0.08, 29.96);
  b.finish();
}

// ── observation deck ──
export function buildDeck(ctx) {
  const { L, zones } = ctx,
    Z = zones.deck,
    b = createBuilder(Z.group),
    H = 8;
  const M = L.rm.deck;
  floor(ctx, Z, M.floor, 73.4, 100, -2, 26);
  b.bb(M.wall, 73.4, 74, 0, H, -2.6, 8.5).bb(M.wall, 73.4, 74, 0, H, 15.5, 26.6).bb(M.wall, 73.4, 74, 4.4, H, 8.5, 15.5);
  b.bb(M.wall, 73.4, 100.6, 0, H, 26, 26.6);
  // south wall with window
  b.bb(M.wall, 73.4, 77, 0, H, -2.6, -2).bb(M.wall, 97, 100.6, 0, H, -2.6, -2).bb(M.wall, 77, 97, 0, 0.8, -2.6, -2).bb(M.wall, 77, 97, 7, H, -2.6, -2);
  for (let x = 77; x <= 97.01; x += 4) b.box(L.brushedDark, 0.16, 6.2, 0.5, x, 3.9, -2.3);
  b.bb(L.brushedDark, 77, 97, 0.8, 0.94, -2.7, -1.9).bb(L.brushedDark, 77, 97, 6.86, 7, -2.7, -1.9);
  ctx.noAO.push(mesh(Z.group, new THREE.PlaneGeometry(20, 6.2), L.glass, 87, 3.9, -2.3, { cast: false, recv: false }));
  // east wall with window
  b.bb(M.wall, 100, 100.6, 0, H, -2.6, 1).bb(M.wall, 100, 100.6, 0, H, 23, 26.6).bb(M.wall, 100, 100.6, 0, 0.8, 1, 23).bb(M.wall, 100, 100.6, 7, H, 1, 23);
  for (let z = 1; z <= 23.01; z += 4.4) b.box(L.brushedDark, 0.5, 6.2, 0.16, 100.3, 3.9, z);
  b.bb(L.brushedDark, 99.9, 100.7, 0.8, 0.94, 1, 23).bb(L.brushedDark, 99.9, 100.7, 6.86, 7, 1, 23);
  ctx.noAO.push(mesh(Z.group, new THREE.PlaneGeometry(22, 6.2), L.glass, 100.3, 3.9, 12, { ry: -Math.PI / 2, cast: false, recv: false }));
  b.bb(M.ceil, 73.4, 100.6, H, H + 0.6, -2.6, 26.6);
  // ring light
  b.geo(glow(0xfff2e0, 6), new THREE.TorusGeometry(7, 0.07, 8, 96), 87, H - 0.5, 12, { rx: Math.PI / 2 });
  b.geo(L.hull, new THREE.TorusGeometry(7, 0.2, 8, 96), 87, H - 0.3, 12, { rx: Math.PI / 2, sz: 0.5 });
  b.geo(glow(0xfff2e0, 6), new THREE.TorusGeometry(3.2, 0.05, 8, 64), 87, H - 0.5, 12, { rx: Math.PI / 2 });
  for (let k = 0; k < 8; k++) b.box(L.hull, 0.1, 0.5, 0.1, 87 + Math.cos(k * 0.785) * 7, H - 0.22, 12 + Math.sin(k * 0.785) * 7);
  for (const z of [26 - 0.04]) b.box(glow(0x6fd6ff, 2), 25.6, 0.04, 0.03, 87, 0.08, z);
  // door trim
  for (const s of [-1, 1]) b.box(L.brushedDark, 0.76, 4.4, 0.3, 73.7, 2.2, 12 + s * 3.65);
  b.box(L.brushedDark, 0.76, 0.2, 7.6, 73.7, 4.3, 12);
  b.finish();
}
