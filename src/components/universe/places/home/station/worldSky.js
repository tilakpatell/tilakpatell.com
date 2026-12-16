// The space outside the owner’s stations: the star dome, the sun’s disc, the
// planet and its atmosphere’s halo, and the sun’s direction (SUN). Part of his
// world.js, converted one for one onto the site’s kit; every station’s sky
// (his runner’s takes where a station’s planet hangs).

import * as THREE from 'three';

export const SUN = new THREE.Vector3(-0.3, 0.3, -0.9).normalize();
const PLANET_DIR0 = new THREE.Vector3(0.15, -0.62, -0.77).normalize();
const PLANET_R = 900,
  PLANET_D = PLANET_R / Math.sin((44 * Math.PI) / 180);

const NOISE_GLSL = /* glsl */ `
  float hash13( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
  float vnoise( vec3 p ) {
    vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( hash13( i ), hash13( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash13( i + vec3( 0, 1, 0 ) ), hash13( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                mix( mix( hash13( i + vec3( 0, 0, 1 ) ), hash13( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash13( i + vec3( 0, 1, 1 ) ), hash13( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
  }
  float fbm( vec3 p ) { float a = 0.5, s = 0.0; for ( int i = 0; i < 5; i++ ) { s += a * vnoise( p ); p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.96875; }
  float fbm3( vec3 p ) { float a = 0.5, s = 0.0; for ( int i = 0; i < 3; i++ ) { s += a * vnoise( p ); p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.875; }`;

// (his runner’s takes where the planet hangs, a station its own: { planetDir: [x, y, z] })
export function buildSky(ctx, opts = {}) {
  const PLANET_DIR = opts.planetDir ? new THREE.Vector3(...opts.planetDir).normalize() : PLANET_DIR0;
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
