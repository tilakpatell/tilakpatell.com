// Pure GLSL-free and TSL-free core shared by ./sky.js (WebGL/GLSL) and
// ./nodes/sky.js (WebGPU/TSL): seeded nebula layout, grain texture, panorama
// loader, system sky setup, star buffer uploads, sun placement and bake loop.

import * as THREE from 'three';
import { tileFbm } from '../../lib/texture';
import { RIM, coreBearing } from './systems';
import { beaconsOf } from './skyBeacons';
import { aimStars, skyStarsOf } from './skyStars';
import { panoramaUrl } from './skyPanorama';
import { skyLandmark } from './landmarks';

export const SKY_R = 5200; // (inside the camera's far plane, outside everything else)
const SUN_R = 4800;
const TODAY = 4200; // how many stars a sky holds where no level is given
const GRAIN_SIZE = 256;

// the grain: fbm that tiles, made once (in code: nothing to fetch), with
// its mipmaps, so where it's finer than the pixels it fades to even
let grainTexture = null;
export function grainMap() {
  if (grainTexture) return grainTexture;
  const fbm = tileFbm(11, { base: 8, octaves: 5 });
  const data = new Uint8Array(GRAIN_SIZE * GRAIN_SIZE * 4);
  for (let y = 0; y < GRAIN_SIZE; y++)
    for (let x = 0; x < GRAIN_SIZE; x++) {
      const v = Math.round(Math.min(1, Math.max(0, fbm(x / GRAIN_SIZE, y / GRAIN_SIZE))) * 255);
      const i = (y * GRAIN_SIZE + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  const t = new THREE.DataTexture(data, GRAIN_SIZE, GRAIN_SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  grainTexture = t;
  return t;
}

// the same numbers for the same system, every visit (and for every pilot)
function seeded(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NEBULAE = [
  ['#c4508f', '#4f7fd0'],
  ['#5fa8c8', '#9a5fc8'],
  ['#d07a4a', '#4a9a8a'],
  ['#7a5fd0', '#d05f7a'],
];

// A system's nebulae: three clouds of glowing gas, each with the way to it
// (a unit vector, nearer the band than not), its colour, its size (radians)
// and how twisted it is.
function nebulaeFrom(sys, rand, landmarks = true) {
  const more = seeded(`${sys.id}/nebulae`);
  const toward = (r) => {
    const v = new THREE.Vector3(r() * 2 - 1, (r() * 2 - 1) * 0.5, r() * 2 - 1).normalize();
    return [v.x, v.y, v.z];
  };
  const dirs = [toward(rand), toward(rand)];
  const k = Math.floor(rand() * NEBULAE.length);
  const other = NEBULAE[(k + 1 + Math.floor(more() * (NEBULAE.length - 1))) % NEBULAE.length];
  const colors = [...NEBULAE[k], other[more() < 0.5 ? 0 : 1]];
  dirs.push(toward(more));
  const out = dirs.map((dir, i) => ({ dir, color: colors[i], size: 0.18 + more() * 0.27, warp: 0.6 + more() }));
  // (and where the atlas has a nebula near, landmarks.js's, the third is that one, where it really is from here: the Akkadese
  // Maelstrom over Kessel, the Kaliida Nebula over Naboo; not in a sky borrowed where there's no jumping, which is no place)
  const near = landmarks ? skyLandmark(sys) : null;
  if (near) out[2] = { ...out[2], dir: near.dir, color: near.color, size: near.size };
  return out;
}

export function nebulaeOf(sys) {
  const rand = seeded(sys.id);
  rand(); // (the sky's seed)
  return nebulaeFrom(sys, rand);
}

// the size of a face of the baked sky, in pixels, by lib/device's detail level
const BAKE = { ultra: 2048, high: 1536, mid: 1024, low: 512 };
export const bakeSize = ({ small = false, level = null } = {}) => (small ? 512 : (BAKE[level] ?? 1024));
// and the most stars it draws: the brightest of the atlas's systems from where it is
const STAR_COUNT = { ultra: 12000, high: 12000, mid: 7000, low: 3000 };
export const starCount = ({ small = false, level = null } = {}) => (small ? 3000 : (STAR_COUNT[level] ?? TODAY));

// a panorama's KTX2, through the site's loader (lib/three/gltf.js's, its
// transcoder fetched the first time) and the asset base; null if it fails
function loadPanorama(url, renderer) {
  return Promise.all([import('../../lib/three/gltf'), import('../../lib/assetBase')])
    .then(([{ ktx2Loader }, { withFallback }]) => ktx2Loader({ renderer }).then((k) => withFallback((u) => k.loadAsync(u))(url)))
    .then((tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    })
    .catch(() => null);
}

const STAR_ATTRS = ['position', 'aStops', 'aColor', 'aSeed'];

export function createSkyCore(
  { small = false, level = null, renderer = null, beacons: showBeacons = true, clouds = true, band = true, stars: showStars = true, wilds = null, atlas = null } = {},
  { makeCube, makeLookMat, makeBakeMat, makeStars, makeSunMat, prepareBake, noise },
) {
  const group = new THREE.Group();
  group.renderOrder = -20;
  const made = [];
  let gone = false;

  // (no mipmaps: the sky's only ever magnified, and at 2048 they'd be another third)
  const cube = makeCube(bakeSize({ small, level }));
  const cubeCamera = new THREE.CubeCamera(1, 10000, cube);

  // the sphere you see: it looks the baked cube up (black till there is one)
  const skyGeo = new THREE.SphereGeometry(SKY_R, 64, 32);
  const lookMat = makeLookMat(cube);
  const sky = new THREE.Mesh(skyGeo, lookMat);
  sky.renderOrder = -20;
  sky.frustumCulled = false;
  sky.visible = band;
  group.add(sky);
  made.push(skyGeo, lookMat);

  // what's baked into it, once a system (bake): the same sphere, with the
  // galaxy's shader on it, alone in a scene of its own, seen by a cube
  // camera from its middle
  const bakeMat = makeBakeMat();
  made.push(bakeMat);
  const bakeScene = new THREE.Scene();
  const bakeSphere = new THREE.Mesh(skyGeo, bakeMat);
  bakeSphere.frustumCulled = false;
  bakeScene.add(bakeSphere);

  // the stars: positions made per system (setSystem), drawn in one go
  const n = showStars ? starCount({ small, level }) : 0;
  const { starGeo, starMat, stars, setCount } = makeStars(n);
  stars.frustumCulled = false;
  stars.renderOrder = -19;
  stars.visible = showStars;
  group.add(stars);
  made.push(starGeo, starMat);

  // the system's suns (up to three)
  const sunGeo = new THREE.PlaneGeometry(2, 2);
  made.push(sunGeo);
  const suns = [0, 1, 2].map(() => {
    const mat = makeSunMat();
    const m = new THREE.Mesh(sunGeo, mat);
    m.frustumCulled = false;
    m.renderOrder = -18;
    m.visible = false;
    group.add(m);
    made.push(mat);
    return m;
  });
  const sunDirs = [];

  // the other systems a jump can take you to (skyBeacons.js): the way to each, nothing drawn; each is a
  // star of the field above, at its true light
  const beacons = [];
  let focused = null;
  let starList = null; // (skyStars.js's, for the system it was last set)
  let aims = null; // (and the ones the nose can be put on, made when first asked for)

  // the game's star field for the system, loaded once a system and baked
  // in again when it's here (null: none, the sky as it was)
  let baked = null;
  let wanted = null;
  const panoramas = new Map(); // url → Promise<texture | null>
  const setPanorama = (sys) => {
    const url = panoramaUrl(sys, level);
    wanted = url;
    bakeMat.uniforms.uPanoOn.value = 0;
    bakeMat.uniforms.uPano.value = null;
    if (!url) return;
    if (!panoramas.has(url)) panoramas.set(url, loadPanorama(url, renderer));
    panoramas.get(url).then((tex) => {
      if (gone || !tex || wanted !== url) return;
      bakeMat.uniforms.uPano.value = tex;
      bakeMat.uniforms.uPanoOn.value = 1;
      if (baked) out.bake(baked);
    });
  };
  made.push({ dispose: () => panoramas.forEach((p) => p.then((t) => t?.dispose())) });

  const out = {
    group,
    // the directions toward the system's suns, unit vectors (bodies.js lights by them)
    sunDirs,
    beacons,
    // the number its noise is read at for the system it was last set
    get seed() {
      return bakeMat.uniforms.uSeed.value;
    },
    noise,
    setSystem(sys) {
      setPanorama(sys);
      const rand = seeded(sys.id);
      const { dir, d } = coreBearing(sys);
      const near = Math.max(0, 1 - d / RIM);
      // what the bake draws (bake: until then the sky is the last system's)
      const u = bakeMat.uniforms;
      u.uCore.value.set(...dir);
      u.uNear.value = near * near * 0.85 + near * 0.15;
      u.uSide.value = Math.min(0.95, Math.max(0, (d / RIM - 0.45) * 1.6));
      u.uSeed.value = rand() * 40;
      nebulaeFrom(sys, rand, showBeacons).forEach((nb, i) => {
        u.uNebDir.value[i].set(...nb.dir);
        u.uNebCol.value[i].set(clouds ? nb.color : 0x000000); // (worked out all the same, and shown black)
        u.uNebShape.value[i].set(nb.size, nb.warp);
      });
      // the stars: the atlas's systems, each where it lies from here (skyStars.js), the named among them
      const shown = beaconsOf(sys, showBeacons && wilds ? wilds(sys) : []);
      starList = n && atlas ? skyStarsOf(sys, atlas(), { most: n }) : null;
      aims = null;
      if (starList) {
        starGeo.attributes.position.array.set(starList.dir);
        starGeo.attributes.aStops.array.set(starList.stops);
        starGeo.attributes.aColor.array.set(starList.tint);
        starGeo.attributes.aSeed.array.set(starList.seed);
        for (const name of STAR_ATTRS) starGeo.attributes[name].needsUpdate = true;
      }
      setCount(starList?.count ?? 0, n);
      starMat.uniforms.uFocus.value = -1;
      // its suns
      sunDirs.length = 0;
      suns.forEach((m, i) => {
        const s = sys.suns[i];
        m.visible = Boolean(s);
        if (!s) return;
        const d3 = new THREE.Vector3(...s.dir).normalize();
        sunDirs.push(d3);
        m.position.copy(d3).multiplyScalar(SUN_R);
        m.scale.setScalar(SUN_R * 0.11 * s.size);
        m.material.uniforms.uColor.value.set(s.color).multiplyScalar(2.2);
      });
      // the other systems a jump can take you to: the way to each (skyBeacons.js)
      beacons.length = 0;
      focused = null;
      for (const o of shown) beacons.push({ id: o.id, dir: new THREE.Vector3(...o.dir) });
    },
    // the star the nose is on (an id, or null): it beats where it is, the aim's cue
    focus(id) {
      if (id === focused) return;
      focused = id;
      starMat.uniforms.uFocus.value = id && starList ? starList.ids.indexOf(id) : -1;
    },
    // the atlas's stars bright enough from here to put the nose on: [{ id, dir, seen }] (skyStars.js's aimStars)
    get stars() {
      return (aims ??= starList ? aimStars(starList) : []);
    },
    // the sky and its stars round the camera, wherever it flies; `live: false` holds the stars' waver still
    update(camera, t = 0, { live = true } = {}) {
      group.position.copy(camera.position);
      starMat.uniforms.uTime.value = t;
      starMat.uniforms.uLive.value = live ? 1 : 0;
    },
    setRatio(dpr) {
      starMat.uniforms.uDpr.value = dpr;
    },
    // how deep the dark between is, 0 (as baked, the galaxy's) to 1, and to 2 the whole dimmed too
    setDeep(k) {
      lookMat.uniforms.uDeep.value = Math.max(0, Math.min(2, k));
    },
    prepare(r = renderer) {
      if (gone || !r || !band) return Promise.resolve();
      return prepareBake(r, bakeScene, cubeCamera, cube, () => gone);
    },
    // the system's sky (setSystem's) drawn into the cube, once, and the
    // sphere looking it up from then on; the renderer is left as it was
    bake(r = renderer) {
      if (gone || !r || !band) return;
      baked = r;
      const was = { target: r.getRenderTarget(), face: r.getActiveCubeFace(), level: r.getActiveMipmapLevel(), autoClear: r.autoClear, toneMapping: r.toneMapping, xr: r.xr?.enabled };
      r.autoClear = true;
      r.toneMapping = THREE.NoToneMapping;
      try {
        cubeCamera.update(r, bakeScene);
      } finally {
        r.setRenderTarget(was.target, was.face, was.level);
        r.autoClear = was.autoClear;
        r.toneMapping = was.toneMapping;
        if (r.xr) r.xr.enabled = was.xr;
      }
      lookMat.uniforms.uSky.value = cube.texture;
    },
    dispose() {
      gone = true;
      for (const x of made) x.dispose();
      cube.dispose();
    },
  };
  return out;
}
