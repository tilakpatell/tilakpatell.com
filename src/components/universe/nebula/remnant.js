// A supernova remnant's shell, solved in Houdini and drawn as the sheet it
// is (scripts/houdini/space/remnants/: shell_solve.py, export.py), behind a
// preview switch: with `?remnant=<member>` (remnant-1, ...; `<member>@<cloud
// id>` for another remnant than the Veil) the Veil's marched shell gives way
// to the solved one. Visitors never see it: the hook is the deep-space
// lane's to agree (#3001), and the maps live in public/houdini-space/ only on
// a machine that baked or fetched them.
//
// Why a sheet and not a volume (the lane's test, 17 Dec, at 3840 x 2160 on
// the RTX 5090): an old remnant's threads are a thin rippled sheet seen edge
// on. A 512-cube's voxel is 70 pixels at a camera near the shell and blurs
// them away; radius maps crossed per pixel are as sharp but cost 1.4 to 3.7
// ms and cannot fold; the solved surface itself, rasterised, is as sharp,
// folds where the solve folded it, and costs 0.6 ms from every camera.
//
// A thin sheet glowing evenly through its thickness is as bright as the path
// the eye takes through it: its own light over |cos| of the angle it is seen
// at, so it is brightest edge on (capped where the sheet's curve limits the
// path, EDGE). Each piece's light is its shock's (shell_light.py): bright only
// where the shock is radiative, [O III] at the front where it is fast,
// hydrogen and sulphur behind it by its cooling length. The sheet is drawn
// once a line, each pushed back along its normal by its own lag.
import * as THREE from 'three';

// The sheet's points a face's side on each level: the same sheet on every
// level, fewer triangles on the lighter ones (every other point), never a
// stand-in. A bake without the size has the largest it does have under it.
export const REMNANT_SIZE = Object.freeze({ low: 129, mid: 257, high: 513, ultra: 513 });

// Its look: the light's gain, how far behind the front the cooler lines sit
// (of the reach, at the longest lag), the least |cos| a sheet is seen at, and
// where its mean radius sits in its cloud (of the cloud's radius: its bulges
// stay inside the sphere the cloud is drawn in). The lag is the cooling zone's
// true depth: about 10^16 cm behind a 100 km/s shock (Hester 1987, the Cygnus
// Loop's filaments as edge-on sheets), a hundredth of a light-year, 0.00024 of
// a reach of 42 ly. (It was 0.006, a quarter of a light-year: each thread then
// showed as three side by side, the review of 17 December.)
export const REMNANT_LOOK = Object.freeze({ gain: 0.012, lag: 0.00024, edge: 0.035, reach: 0.85 });

// How strong each line is beside H-alpha, by the shock's speed (the light map's
// G, the shock's speed over the fastest radiative one's). Radiative shock models
// (Raymond; Hartigan, Raymond and Hartmann 1987): [O III] 500.7 nm is all but
// absent below about 80 km/s and climbs to H-alpha's own strength or more past
// about 100, so it comes on over a narrow range of speed, not in proportion to
// it; [S II] 672 nm stands at 0.4 to 1 of H-alpha in a remnant, more in the
// slower shocks (the very ratio that tells a remnant from an H II region).
export const REMNANT_LINES = Object.freeze({ oxygen: Object.freeze({ from: 0.25, to: 0.6, strength: 1.4 }), sulphur: Object.freeze({ slow: 0.8, fast: 0.4 }) });

// The lines: [O III] 500.7 nm at the front, H-alpha 656 nm and [S II] 672 nm
// behind it, each as the eye takes it (narrowband natural: teal, red, a
// deeper red), and how much of the piece's light is in it: oxygen's by how
// fast the shock is, sulphur's by how slow.
export const LINES = Object.freeze([
  { colour: [0.06, 0.72, 0.78], lag: 0, weight: 'fast' },
  { colour: [1.0, 0.16, 0.14], lag: 1, weight: 'all' },
  { colour: [0.85, 0.22, 0.08], lag: 1.7, weight: 'slow' },
]);

const MEMBER = /^(remnant-\d{1,3})(?:@([a-z0-9-]{1,64}))?$/;

// ?remnant=<member>[@<cloud id>] → { member, cloud } (the Veil when no cloud is named), or null
export function remnantMember(search = typeof location !== 'undefined' ? location.search : '') {
  const m = MEMBER.exec(new URLSearchParams(search).get('remnant') ?? '');
  return m ? { member: m[1], cloud: m[2] ?? 'veil' } : null;
}

// the size a level draws, from what the bake has: the largest at or under the level's
export function remnantSize(tier, tiers) {
  const want = REMNANT_SIZE[tier] ?? REMNANT_SIZE.mid;
  const have = tiers.map((t) => t.n).filter((n) => n <= want);
  return have.length ? Math.max(...have) : Math.min(...tiers.map((t) => t.n));
}

// A face's quads as triangles, six faces of n by n points; each point's place
// in the atlas (column, row, face) as its position, read by the vertex shader.
export function remnantGrid(n) {
  const cells = new Float32Array(6 * n * n * 3);
  const index = new Uint32Array(6 * (n - 1) * (n - 1) * 6);
  let v = 0;
  let k = 0;
  for (let f = 0; f < 6; f++) {
    const start = v;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        cells[v * 3] = i;
        cells[v * 3 + 1] = j;
        cells[v * 3 + 2] = f;
        v++;
      }
    }
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        const a = start + j * n + i;
        index.set([a, a + 1, a + n, a + 1, a + n + 1, a + n], k);
        k += 6;
      }
    }
  }
  return { cells, index };
}

const VERT = /* glsl */ `
uniform sampler2D uHi;
uniform sampler2D uLo;
uniform sampler2D uLight;
uniform vec3 uBoxLo;
uniform vec3 uBoxHi;
uniform float uN;
uniform float uLag;
uniform float uLineLag;
uniform vec3 uLineColour;
uniform vec3 uLineWeight; // (oxygen's, hydrogen's, sulphur's: which line this copy is)
uniform vec3 uOxygen; // (from, to, strength)
uniform vec2 uSulphur; // (slow, fast)
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLight;
ivec2 texel(float i, float j, float f) {
  float n = uN;
  return ivec2(int(clamp(i, 0., n - 1.) + mod(f, 3.) * n), int(clamp(j, 0., n - 1.) + floor(f / 3.) * n));
}
vec3 pointAt(ivec2 t) {
  vec3 hi = floor(texelFetch(uHi, t, 0).rgb * 255. + .5);
  vec3 lo = floor(texelFetch(uLo, t, 0).rgb * 255. + .5);
  return mix(uBoxLo, uBoxHi, (hi * 256. + lo) / 65535.);
}
void main() {
  float i = position.x, j = position.y, f = position.z;
  vec3 p = pointAt(texel(i, j, f));
  // (its normal from its neighbours along the face, one-sided at the face's edge; faces 0, 2, 4 wind outward)
  vec3 di = pointAt(texel(i + 1., j, f)) - pointAt(texel(i - 1., j, f));
  vec3 dj = pointAt(texel(i, j + 1., f)) - pointAt(texel(i, j - 1., f));
  vec3 n = normalize(cross(di, dj) + 1e-9) * (mod(f, 2.) < .5 ? 1. : -1.);
  vec3 s = texelFetch(uLight, texel(i, j, f), 0).rgb;
  float flux = s.r * s.r;
  // (each line's strength beside H-alpha by the shock's speed, REMNANT_LINES)
  float oxygen = uOxygen.z * smoothstep(uOxygen.x, uOxygen.y, s.g);
  float sulphur = mix(uSulphur.x, uSulphur.y, s.g);
  float weight = dot(uLineWeight, vec3(oxygen, 1., sulphur));
  // (the cooler lines sit behind the front, the way it came from)
  p -= n * uLag * uLineLag * s.b;
  vLight = uLineColour * flux * weight;
  vec4 world = modelMatrix * vec4(p, 1.);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAG = /* glsl */ `
uniform float uGain;
uniform float uEdge;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLight;
out vec4 fragOut;
void main() {
  // a thin sheet: its light over |cos| of the angle the eye crosses it at
  float c = abs(dot(normalize(vNormal), normalize(cameraPosition - vWorld)));
  fragOut = vec4(vLight * uGain / max(c, uEdge), 0.);
}
`;

async function bitmap(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`remnant: ${url} is ${res.status}`);
  const image = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' });
  const t = new THREE.Texture(image);
  t.flipY = false;
  t.colorSpace = THREE.NoColorSpace;
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

// createRemnantShell({ member, cloud } | null, tier) → { cloud, object, ready, load(), holds(id), place(at, scale, radius), dispose() }
//   object: the sheet, its lines, hidden until place() sets it where its cloud is drawn (the map's own units)
//   holds(id): whether the cloud of that id is this sheet's, its march to give way once it has landed
export function createRemnantShell(which, tier, { fetchJson = (url) => fetch(url).then((r) => r.json()), load = bitmap } = {}) {
  const object = new THREE.Group();
  object.name = 'nebula-remnant';
  object.visible = false;
  const uniforms = {
    uHi: { value: null },
    uLo: { value: null },
    uLight: { value: null },
    uBoxLo: { value: new THREE.Vector3() },
    uBoxHi: { value: new THREE.Vector3() },
    uN: { value: 2 },
    uLag: { value: 0 },
    uGain: { value: REMNANT_LOOK.gain },
    uEdge: { value: REMNANT_LOOK.edge },
    uOxygen: { value: new THREE.Vector3(REMNANT_LINES.oxygen.from, REMNANT_LINES.oxygen.to, REMNANT_LINES.oxygen.strength) },
    uSulphur: { value: new THREE.Vector2(REMNANT_LINES.sulphur.slow, REMNANT_LINES.sulphur.fast) },
  };
  const state = { ready: false, asked: false, disposed: false, centre: new THREE.Vector3(), reach: 1, textures: [], geometry: null, materials: [] };
  const shell = {
    cloud: which?.cloud ?? null,
    object,
    uniforms,
    get ready() {
      return state.ready;
    },
    holds: (id) => Boolean(which) && state.ready && id === which.cloud,
    load() {
      if (!which || state.asked) return null;
      state.asked = true;
      const at = `/houdini-space/${which.member}`;
      return fetchJson(`${at}/meta.json`)
        .then(async (meta) => {
          const n = remnantSize(tier, meta.tiers);
          const [hi, lo, light] = await Promise.all([load(`${at}/shape-${n}-hi.webp`), load(`${at}/shape-${n}-lo.webp`), load(`${at}/light-${n}.webp`)]);
          if (state.disposed) return [hi, lo, light].forEach((t) => t.dispose());
          state.textures = [hi, lo, light];
          Object.assign(uniforms, { uHi: { value: hi }, uLo: { value: lo }, uLight: { value: light } });
          uniforms.uBoxLo.value.set(...meta.box[0]);
          uniforms.uBoxHi.value.set(...meta.box[1]);
          uniforms.uN.value = n;
          uniforms.uLag.value = REMNANT_LOOK.lag * meta.reach;
          state.centre.set(...meta.centre);
          state.reach = meta.reach;
          const { cells, index } = remnantGrid(n);
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(cells, 3));
          g.setIndex(new THREE.BufferAttribute(index, 1));
          state.geometry = g;
          for (const line of LINES) {
            const m = new THREE.ShaderMaterial({
              glslVersion: THREE.GLSL3,
              vertexShader: VERT,
              fragmentShader: FRAG,
              uniforms: {
                ...uniforms,
                uLineLag: { value: line.lag },
                uLineColour: { value: new THREE.Vector3(...line.colour) },
                uLineWeight: { value: new THREE.Vector3(line.weight === 'fast' ? 1 : 0, line.weight === 'all' ? 1 : 0, line.weight === 'slow' ? 1 : 0) },
              },
              // (light added as it is, the frame's alpha left alone: three's AdditiveBlending weighs by the source's alpha)
              blending: THREE.CustomBlending,
              blendEquation: THREE.AddEquation,
              blendSrc: THREE.OneFactor,
              blendDst: THREE.OneFactor,
              blendSrcAlpha: THREE.ZeroFactor,
              blendDstAlpha: THREE.OneFactor,
              transparent: true,
              depthWrite: false,
              depthTest: true,
              side: THREE.DoubleSide,
            });
            const mesh = new THREE.Mesh(g, m);
            mesh.frustumCulled = false;
            mesh.renderOrder = -4;
            state.materials.push(m);
            object.add(mesh);
          }
          state.ready = true;
        })
        .catch(() => {});
    },
    // (where its cloud is drawn this frame: `at` its middle in the group's units, `scale` the drawing's (a far cloud is drawn
    // nearer and smaller, index.js's placement), `radius` the cloud's own; the sheet's reach is its gas's reach)
    place(at, scale, radius) {
      if (!state.ready) return;
      const s = (scale * radius * REMNANT_LOOK.reach) / state.reach;
      object.scale.setScalar(s);
      object.position.copy(at).addScaledVector(state.centre, -s);
      object.visible = true;
    },
    hide() {
      object.visible = false;
    },
    dispose() {
      state.disposed = true;
      state.textures.forEach((t) => t.dispose());
      state.materials.forEach((m) => m.dispose());
      state.geometry?.dispose();
      object.removeFromParent();
      state.ready = false;
    },
  };
  return shell;
}
