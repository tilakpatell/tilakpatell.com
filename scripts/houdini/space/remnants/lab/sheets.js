// How a remnant's shell is held: one rippled shell of three sheets, drawn
// three ways on the graphics chip at the frame's real size, so the choice is
// made on what is sharp at 100% and what it costs a frame (the remnants
// lane's step 2; a lab page, never shipped):
//
//   ray     each sheet an 8K map of its radius over the sphere's directions,
//           found per pixel by stepping the ray through the sheet's band and
//           bisecting where it crosses
//   volume  the sheets voxelised into a cube (the dense stand-in for a sparse
//           volume of the same voxel), marched through the band
//   mesh    each sheet a finely divided sphere, its points set from the same
//           map, rasterised; the normal per pixel from the map
//
// All three shade a crossing alike: a sheet THICK thick glowing evenly is
// THICK / |cos| bright where the eye crosses it at that angle, so the sheet
// is brightest edge on: its threads.
//
// ?method=ray|volume|mesh&camera=far|near|inside&n=512 (mesh points a face's
// side) &vox=512 (volume's side) &step=0.003 (ray's step, radii)
// window.__lab: { ready, draw(), time(frames) -> ms of the method's own pass }
import * as THREE from 'three';

const q = new URLSearchParams(location.search);
const W = Number(q.get('w')) || 3840;
const H = Number(q.get('h')) || 2160;
const method = q.get('method') || 'mesh';
const cameraName = q.get('camera') || 'near';
const N = Number(q.get('n')) || 512;
const VOX = Number(q.get('vox')) || 512;
const STEP = Number(q.get('step')) || 0.003;

const SHEETS = [1.0, 0.972, 0.944]; // each sheet's mean radius
const AMP = 0.024; // its ripples' reach either side
const THICK = 0.006; // how thick it is (radii)
const MAP = [8192, 4096];

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const gl = renderer.getContext();
const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');

// the ripples: plane waves over the sphere, their reach falling with their frequency
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const WAVES = 48;
function waves() {
  const k = [];
  const a = [];
  let total = 0;
  for (let i = 0; i < WAVES; i++) {
    const z = rand() * 2 - 1;
    const t = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - z * z);
    const f = 4 * Math.pow(80, i / (WAVES - 1)); // 4 to 320 a radius: 1.6 to 0.02 radii a wave
    const amp = Math.pow(f, -1.05);
    total += amp;
    k.push(new THREE.Vector4(s * Math.cos(t), s * Math.sin(t), z, f));
    a.push(new THREE.Vector2(amp, rand() * 6.283));
  }
  for (const v of a) v.x /= total;
  return { k, a };
}

const EQUIRECT = /* glsl */ `
vec2 equirect(vec3 d) { return vec2(atan(d.z, d.x) / 6.2831853 + .5, asin(clamp(d.y, -1., 1.)) / 3.1415927 + .5); }
`;

function quad(frag, uniforms, extra = {}) {
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'out vec4 fragOut;\n#define gl_FragColor fragOut\n' + frag, depthTest: false, depthWrite: false, ...extra });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  return { scene, m };
}
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// ── the sheets' maps: radius over direction, 8K equirect, half float ──
const maps = SHEETS.map((base) => {
  const rt = new THREE.WebGLRenderTarget(MAP[0], MAP[1], { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, wrapS: THREE.RepeatWrapping });
  const { k, a } = waves();
  const { scene } = quad(
    /* glsl */ `precision highp float; in vec2 vUv;
    uniform vec4 uK[${WAVES}]; uniform vec2 uA[${WAVES}]; uniform float uBase, uAmp;
    void main() {
      float lon = (vUv.x - .5) * 6.2831853, lat = (vUv.y - .5) * 3.1415927;
      vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
      float h = 0.;
      for (int i = 0; i < ${WAVES}; i++) h += uA[i].x * sin(uK[i].w * dot(uK[i].xyz, d) + uA[i].y);
      gl_FragColor = vec4(uBase + uAmp * h * 2.2, 0., 0., 1.);
    }`,
    { uK: { value: k }, uA: { value: a }, uBase: { value: base }, uAmp: { value: AMP } },
  );
  renderer.setRenderTarget(rt);
  renderer.render(scene, flat);
  return rt.texture;
});
renderer.setRenderTarget(null);

// how a crossing is shaded, the same for all three
const SHADE = /* glsl */ `
uniform sampler2D uMap0, uMap1, uMap2;
float radiusOf(int s, vec3 d) {
  vec2 uv = equirect(d);
  return s == 0 ? textureLod(uMap0, uv, 0.).r : s == 1 ? textureLod(uMap1, uv, 0.).r : textureLod(uMap2, uv, 0.).r;
}
// the sheet's normal at p (on sheet s): F = |p| - R(p/|p|)
vec3 sheetNormal(int s, vec3 p) {
  vec3 d = normalize(p);
  vec3 e1 = normalize(cross(abs(d.y) < .99 ? vec3(0., 1., 0.) : vec3(1., 0., 0.), d));
  vec3 e2 = cross(d, e1);
  const float E = .0012;
  float r1 = radiusOf(s, normalize(d + E * e1)) - radiusOf(s, normalize(d - E * e1));
  float r2 = radiusOf(s, normalize(d + E * e2)) - radiusOf(s, normalize(d - E * e2));
  return normalize(d - (r1 * e1 + r2 * e2) / (2. * E * length(p)));
}
const vec3 COLOUR[3] = vec3[3](vec3(.15, .75, .8), vec3(.9, .22, .2), vec3(.9, .5, .2));
vec3 crossing(int s, vec3 p, vec3 view) {
  float c = abs(dot(sheetNormal(s, p), view));
  return COLOUR[s] * (${THICK.toFixed(4)} / max(c, .02)) * 6.;
}
`;

const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });
const camera = new THREE.PerspectiveCamera(50, W / H, 0.001, 20);
const CAMERAS = { far: [[2.6, 0, 0], [0, 0, 0]], near: [[1.12, 0.05, 0.25], [0.2, 0.02, 0.95]], inside: [[0.4, 0, 0], [-1, 0, 0]] };
const [eye, look] = CAMERAS[cameraName];
camera.position.set(...eye);
camera.lookAt(...look);
camera.updateMatrixWorld();
const shared = { uMap0: { value: maps[0] }, uMap1: { value: maps[1] }, uMap2: { value: maps[2] } };

const RAY = /* glsl */ `
uniform mat4 uInvProj, uInvView; uniform vec3 uEye;
vec3 rayDir(vec2 uv) { vec4 v = uInvProj * vec4(uv * 2. - 1., 1., 1.); return normalize((uInvView * vec4(v.xyz / v.w, 0.)).xyz); }
// where the ray is between radii a and b (two pieces at most)
int band(vec3 o, vec3 d, float a, float b, out vec4 seg) {
  float m = dot(o, d), c = dot(o, o);
  float hb = m * m - c + b * b;
  if (hb < 0.) return 0;
  float t0 = -m - sqrt(hb), t3 = -m + sqrt(hb);
  float ha = m * m - c + a * a;
  t0 = max(t0, 0.);
  if (ha < 0.) { seg = vec4(t0, t3, 0., 0.); return t3 > t0 ? 1 : 0; }
  float t1 = -m - sqrt(ha), t2 = -m + sqrt(ha);
  seg = vec4(t0, max(t1, t0), max(t2, 0.), t3);
  return 2;
}
`;
const rayUniforms = () => ({ uInvProj: { value: camera.projectionMatrixInverse }, uInvView: { value: camera.matrixWorld }, uEye: { value: camera.position } });

let pass;
if (method === 'ray') {
  pass = quad(
    /* glsl */ `precision highp float; in vec2 vUv; ${EQUIRECT} ${SHADE} ${RAY}
    void main() {
      vec3 d = rayDir(vUv);
      vec3 light = vec3(0.);
      for (int s = 0; s < 3; s++) {
        float base = s == 0 ? ${SHEETS[0].toFixed(3)} : s == 1 ? ${SHEETS[1].toFixed(3)} : ${SHEETS[2].toFixed(3)};
        vec4 seg;
        int pieces = band(uEye, d, base - ${(AMP * 1.3).toFixed(4)}, base + ${(AMP * 1.3).toFixed(4)}, seg);
        for (int k = 0; k < 2; k++) {
          if (k >= pieces) break;
          float t = k == 0 ? seg.x : seg.z, end = k == 0 ? seg.y : seg.w;
          vec3 p = uEye + d * t;
          float f = length(p) - radiusOf(s, normalize(p));
          for (int i = 0; i < 600; i++) {
            if (t >= end) break;
            float t1 = min(t + ${STEP.toFixed(4)}, end);
            vec3 p1 = uEye + d * t1;
            float f1 = length(p1) - radiusOf(s, normalize(p1));
            if (sign(f1) != sign(f)) {
              float lo = t, hi = t1, flo = f;
              for (int b = 0; b < 6; b++) {
                float mid = .5 * (lo + hi);
                vec3 pm = uEye + d * mid;
                float fm = length(pm) - radiusOf(s, normalize(pm));
                if (sign(fm) == sign(flo)) { lo = mid; flo = fm; } else hi = mid;
              }
              light += crossing(s, uEye + d * .5 * (lo + hi), d);
            }
            t = t1; f = f1;
          }
        }
      }
      gl_FragColor = vec4(light, 1.);
    }`,
    { ...shared, ...rayUniforms() },
  );
} else if (method === 'volume') {
  // voxelised: each sheet's glow across it, widened by the voxel so nothing aliases (what a sparse grid of this voxel holds)
  const box = 1.06;
  const vox3 = new THREE.WebGL3DRenderTarget(VOX, VOX, VOX, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false });
  vox3.texture.minFilter = vox3.texture.magFilter = THREE.LinearFilter;
  const h = (2 * box) / VOX;
  const width = Math.sqrt((THICK / 2) ** 2 + (h / 2) ** 2);
  const fill = quad(
    /* glsl */ `precision highp float; in vec2 vUv; ${EQUIRECT} ${SHADE}
    uniform float uZ;
    void main() {
      vec3 p = (vec3(vUv, uZ) * 2. - 1.) * ${box.toFixed(3)};
      float e = 0.;
      for (int s = 0; s < 3; s++) { float x = (length(p) - radiusOf(s, normalize(p))) / ${width.toFixed(5)}; e += exp(-x * x); }
      gl_FragColor = vec4(min(e, 1.), 0., 0., 1.);
    }`,
    { ...shared, uZ: { value: 0 } },
  );
  for (let z = 0; z < VOX; z++) {
    fill.m.uniforms.uZ.value = (z + 0.5) / VOX;
    renderer.setRenderTarget(vox3, z);
    renderer.render(fill.scene, flat);
  }
  renderer.setRenderTarget(null);
  // (the integral across a sheet is width * sqrt(pi); a crossing is THICK / |cos| bright: scale to match)
  pass = quad(
    /* glsl */ `precision highp float; precision highp sampler3D; in vec2 vUv; ${EQUIRECT} ${RAY}
    uniform sampler3D uVox;
    void main() {
      vec3 d = rayDir(vUv);
      vec4 seg;
      int pieces = band(uEye, d, ${(SHEETS[2] - AMP * 1.3).toFixed(4)}, ${(SHEETS[0] + AMP * 1.3).toFixed(4)}, seg);
      float sum = 0.;
      const float dt = ${(h / 1.5).toFixed(5)};
      for (int k = 0; k < 2; k++) {
        if (k >= pieces) break;
        float t = k == 0 ? seg.x : seg.z, end = k == 0 ? seg.y : seg.w;
        for (int i = 0; i < 4000; i++) {
          if (t >= end) break;
          vec3 p = uEye + d * t;
          sum += textureLod(uVox, p / ${(2 * box).toFixed(3)} + .5, 0.).r * dt;
          t += dt;
        }
      }
      gl_FragColor = vec4(vec3(.5, .6, .55) * sum / ${(width * Math.sqrt(Math.PI)).toFixed(5)} * ${THICK.toFixed(4)} * 6., 1.);
    }`,
    { ...rayUniforms(), uVox: { value: vox3.texture } },
  );
} else {
  // a sphere of six faces, n by n points each
  const pos = new Float32Array(6 * N * N * 3);
  const index = [];
  const faces = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]];
  let v = 0;
  for (const [a, b, c, sgn] of faces) {
    const start = v;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const p = [0, 0, 0];
        p[a] = (i / (N - 1)) * 2 - 1;
        p[b] = (j / (N - 1)) * 2 - 1;
        p[c] = sgn;
        pos.set(p, v * 3);
        v++;
      }
    }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const k = start + j * N + i;
      index.push(k, k + 1, k + N, k + 1, k + N + 1, k + N);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  const scene = new THREE.Scene();
  for (let s = 0; s < 3; s++) {
    const m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { ...shared, uEye: { value: camera.position } },
      vertexShader: /* glsl */ `${EQUIRECT} ${SHADE.replace(/const vec3 COLOUR[\s\S]*$/, '')}
        out vec3 vP;
        void main() { vec3 d = normalize(position); vP = d * radiusOf(${s}, d); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: /* glsl */ `out vec4 fragOut;\n#define gl_FragColor fragOut\nprecision highp float; ${EQUIRECT} ${SHADE} uniform vec3 uEye; in vec3 vP;
        void main() { vec3 p = normalize(vP) * radiusOf(${s}, normalize(vP)); gl_FragColor = vec4(crossing(${s}, p, normalize(p - uEye)), 1.); }`,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      transparent: true,
    });
    const mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  pass = { scene, camera, additive: true };
}

const show = quad('precision highp float; in vec2 vUv; uniform sampler2D uT; void main(){ vec3 c = texture(uT, vUv).rgb; gl_FragColor = vec4(pow(1. - exp(-c), vec3(1. / 2.2)), 1.); }', { uT: { value: target.texture } });

function drawPass() {
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  renderer.render(pass.scene, pass.camera ?? flat);
}
function draw() {
  drawPass();
  renderer.setRenderTarget(null);
  renderer.render(show.scene, flat);
}

async function time(frames = 12) {
  const out = [];
  for (let i = 0; i < frames; i++) {
    const query = timer ? gl.createQuery() : null;
    const t0 = performance.now();
    if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    drawPass();
    if (query) gl.endQuery(timer.TIME_ELAPSED_EXT);
    gl.finish();
    const cpu = performance.now() - t0;
    if (query) {
      for (let k = 0; k < 200 && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE); k++) await new Promise((r) => setTimeout(r, 5));
      out.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(query);
    } else out.push(cpu);
  }
  out.sort((a, b) => a - b);
  draw();
  return { ms: Math.round(out[out.length >> 1] * 100) / 100, gpuTimer: Boolean(timer) };
}

draw();
window.__lab = { ready: true, draw, time, method, camera: cameraName, n: N, vox: VOX, step: STEP };
