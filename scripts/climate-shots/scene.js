// The page of scripts/climate-shots.mjs: the life on a world's land as this lane's fields
// place it (src/astra/climate/), drawn with the site's own scanned plants, so the
// fields can be judged by eye before the new engine draws them. A patch of the world's
// own ground in a local tangent frame (x east, z south, y up, metres) round a site;
// trees from scatterCell on the engine's lattice: the scanned model's near level to
// 25 m and its mid to 90 m, a billboard of its far level rendered at load to 5 km,
// and past that the canopy's colour in the ground; grass blades round the eye from
// the fields' grass and grassHeight. One sun with shadows, a physical sky, ACES film.
//   ?seed=&r=&kelvin=&tilt=&g=&k=&eq=&lon=&lat=   then window.shots.place({ km, look, heading }) and window.shots.ready
import * as T from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { terrainHeight } from '../../src/astra/terrain.js';
import { lifeFields } from '../../src/astra/climate/fields.js';
import { scatterCell, plantLevel, KIND_NAMES } from '../../src/astra/climate/scatter.js';
import { faceOf } from '../../src/astra/planet/cubeface.js';
import { loadSourced } from '../../src/astra/sourced.js';

const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d);
const W = { seed: num('seed', 614), radiusKm: num('r', 6625.84), kelvin: num('kelvin', 285.76), tilt: num('tilt', 21.4), gravity: num('g', 10.08) };
const kind = num('k', 1), eq = num('eq', 285.76), R = W.radiusKm * 1000, rad = Math.PI / 180;
const site = [num('lon', -123), num('lat', 43.5)];
const heightFn = (d, fp = 0) => terrainHeight({ x: d[0], y: d[1], z: d[2] }, kind, W.seed, W.radiusKm, false, eq, 0, true, true, fp) * R;
const world = { R, seed: W.seed, heightFn };

// the local frame at the site
const dirOf = (lon, lat) => [Math.cos(lat * rad) * Math.cos(lon * rad), Math.sin(lat * rad), Math.sin(lon * rad) * Math.cos(lat * rad)];
const up = dirOf(...site);
const eastV = (() => { const e = [-up[2], 0, up[0]], l = Math.hypot(...e); return e.map((v) => v / l); })();
const northV = [up[1] * eastV[2] - up[2] * eastV[1], up[2] * eastV[0] - up[0] * eastV[2], up[0] * eastV[1] - up[1] * eastV[0]];
const h0 = heightFn(up);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const toLocal = (dir, h) => {
  // a point on the sphere at height h, in metres from the site's ground, curvature kept
  const r = R + h, p = [dir[0] * r, dir[1] * r, dir[2] * r];
  return new T.Vector3(dot(p, eastV), dot(p, up) - (R + h0), -dot(p, northV));
};
const dirAtLocal = (x, z) => {
  const d = [up[0] * R + eastV[0] * x - northV[0] * z, up[1] * R + eastV[1] * x - northV[1] * z, up[2] * R + eastV[2] * x - northV[2] * z];
  const l = Math.hypot(...d);
  return d.map((v) => v / l);
};

const canvas = document.getElementById('c');
const gl = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
gl.setPixelRatio(1);
gl.setSize(innerWidth, innerHeight, false);
gl.toneMapping = T.ACESFilmicToneMapping;
gl.toneMappingExposure = 1.5;
gl.outputColorSpace = T.SRGBColorSpace;
gl.shadowMap.enabled = true;
gl.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene();
const cam = new T.PerspectiveCamera(55, innerWidth / innerHeight, 0.05, 60000);

// sky and sun: mid-morning, the sun behind the camera's right shoulder
const sunDir = new T.Vector3().setFromSphericalCoords(1, (90 - 34) * rad, 200 * rad);
const sky = new Sky();
sky.scale.setScalar(50000);
Object.assign(sky.material.uniforms, {});
sky.material.uniforms.turbidity.value = 3.2;
sky.material.uniforms.rayleigh.value = 1.2;
sky.material.uniforms.mieCoefficient.value = 0.004;
sky.material.uniforms.mieDirectionalG.value = 0.8;
sky.material.uniforms.sunPosition.value.copy(sunDir);
// three's sky is far brighter than a scene lit at this exposure: scale it to the sun's and the ground's light
sky.material.fragmentShader = sky.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( texColor * 0.32, 1.0 );');
scene.add(sky);
const pm = new T.PMREMGenerator(gl);
const envScene = new T.Scene();
envScene.add(sky.clone());
scene.environment = pm.fromScene(envScene, 0, 0.1, 60000).texture;
scene.environmentIntensity = 0.18;
const sun = new T.DirectionalLight(0xfff1dc, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
scene.fog = new T.FogExp2(0x9fb6cc, 0.00006);

const life = lifeFields({ seed: W.seed, radiusKm: W.radiusKm, kelvin: W.kelvin, tilt: W.tilt, gravity: W.gravity }, heightFn, { face: 64 });

// --- the ground: a grid of the world's own heights, finer near the site
const tex = new T.TextureLoader();
const load = (u, srgb) => { const t = tex.load(u); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; };
const grassMap = load('/astra/cover/cover_grass.webp', true), grassN = load('/astra/cover/cover_grass_n.webp');
const floorMap = load('/astra/forestfloor.webp', true);
function groundPatch(size, n) {
  const g = new T.PlaneGeometry(size, size, n, n);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, cover = new Float32Array(pos.count), grass = new Float32Array(pos.count);
  const f = {};
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), d = dirAtLocal(x, z), h = heightFn(d, size / n);
    const p = toLocal(d, h);
    pos.setXYZ(i, p.x, p.y, p.z);
    life.fieldsFn(d, Math.min(size / n, 30), f, h);
    cover[i] = f.canopy; grass[i] = f.grass;
  }
  g.setAttribute('cover', new T.BufferAttribute(cover, 1));
  g.setAttribute('grassy', new T.BufferAttribute(grass, 1));
  g.computeVertexNormals();
  return g;
}
const groundMat = new T.MeshStandardMaterial({ map: grassMap, normalMap: grassN, roughness: 0.95, metalness: 0 });
groundMat.onBeforeCompile = (s) => {
  s.uniforms.floorMap = { value: floorMap };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float cover; attribute float grassy; varying float vCover; varying float vGrassy; varying vec3 vW;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCover = cover; vGrassy = grassy; vW = (modelMatrix * vec4(position, 1.0)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D floorMap; varying float vCover; varying float vGrassy; varying vec3 vW;')
    .replace('#include <map_fragment>', `
      float dist = length(vW - cameraPosition);
      vec2 uvA = vW.xz / 3.0, uvB = vW.xz / 37.0;
      vec3 meadow = texture2D(map, uvA).rgb * mix(vec3(0.9), texture2D(map, uvB).rgb * 1.6, 0.5) * vec3(0.95, 1.0, 0.5);
      vec3 floorC = texture2D(floorMap, vW.xz / 4.0).rgb;
      // past the trees' last ring the crowns are the ground's own colour, from above
      vec3 crowns = mix(vec3(0.03, 0.055, 0.025), vec3(0.075, 0.1, 0.045), texture2D(map, vW.xz / 61.0).g);
      float far = smoothstep(1500.0, 2300.0, dist);
      vec3 base = mix(meadow * mix(vec3(0.7, 0.62, 0.45), vec3(0.95, 1.05, 0.7), vGrassy), floorC * 0.7, smoothstep(0.35, 0.8, vCover));
      // past the gathered trees (5 km round the site) the crowns are the ground's colour at any distance
      float outside = smoothstep(4800.0, 5000.0, length(vW.xz));
      diffuseColor.rgb = mix(base, crowns, max(far, outside) * vCover);`);
};
const rings = [[600, 300], [4000, 400], [24000, 300]];
for (const [size, n] of rings) {
  const m = new T.Mesh(groundPatch(size, n), groundMat);
  m.receiveShadow = true;
  m.renderOrder = -size;
  if (size > 600) m.position.y -= size / 4000; // the finer patch sits over the coarser
  scene.add(m);
}

// --- the scanned plants, as the site loads them (src/astra/sourced.js): each grown form's near,
// mid and far geometry by piece (bark, leaves, cut faces) and the pieces' own maps
const SPECIES = { conifer: 'black-spruce', broadleaf: 'red-oak', tropical: 'red-oak', acacia: 'red-oak' };
async function species(name) {
  const s = await loadSourced(`/astra/plants/${name}`, 0.5, 8);
  const mats = {};
  for (const p of s.pieces) {
    const m = s.maps[p.name];
    mats[p.name] = new T.MeshStandardMaterial({ map: m.map, normalMap: m.normal, roughness: p.roughness, metalness: 0,
      color: p.colour ? new T.Color().fromArray(p.colour) : 0xffffff, alphaTest: p.cutout ? 0.5 : 0, side: p.cutout ? T.DoubleSide : T.FrontSide });
  }
  const forms = {};
  for (const [name, levels] of Object.entries(s.forms)) {
    if (!name.startsWith('forest-')) continue;
    const box = new T.Box3();
    for (const g of Object.values(levels[2])) box.union(g.boundingBox);
    forms[name] = { levels: levels.map((byPiece) => Object.entries(byPiece).map(([piece, geometry]) => ({ geometry, material: mats[piece] }))),
      height: box.max.y - box.min.y, base: box.min.y, width: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) };
  }
  return forms;
}
async function billboard(f) {
  // the far level seen from the side and a little above, into a texture with alpha
  const size = 256, rt = new T.WebGLRenderTarget(size, size * 2, { samples: 4, colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  const s = new T.Scene(), c = new T.OrthographicCamera(-f.width / 2, f.width / 2, f.height + f.base, f.base, 0.1, 1000);
  for (const p of f.levels[2]) s.add(new T.Mesh(p.geometry, p.material));
  s.environment = scene.environment; s.environmentIntensity = 0.18 * 1.5;
  const key = new T.DirectionalLight(0xfff1dc, 2.6 * 1.5); key.position.copy(sunDir).multiplyScalar(100);
  s.add(key);
  c.position.set(0, 0, 200); c.lookAt(0, 0, 0);
  const tm = gl.toneMapping; gl.toneMapping = T.NoToneMapping;
  gl.setRenderTarget(rt); gl.setClearColor(0, 0); gl.clear(); gl.render(s, c); gl.setRenderTarget(null);
  gl.toneMapping = tm;
  return rt.texture;
}

const plants = []; // {kind, p: Vector3, height, crown, yaw, id}
function gather(radius) {
  const L = plantLevel(R), M = 32 * 2 ** L, step = (R * Math.PI / 2) / M;
  const seen = new Set();
  for (let z = -radius; z <= radius; z += step) for (let x = -radius; x <= radius; x += step) {
    if (x * x + z * z > radius * radius) continue;
    const f = faceOf(dirAtLocal(x, z));
    const X = Math.floor(((f.s + 1) / 2) * M), Y = Math.floor(((f.t + 1) / 2) * M), key = `${f.face}/${X}/${Y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const c = scatterCell(world, life, f.face, L, X, Y, (d) => heightFn(d, 2));
    for (let k = 0; k < c.count; k++) {
      const name = KIND_NAMES[c.species[k]];
      const pw = [c.centre[0] + c.positions[3 * k], c.centre[1] + c.positions[3 * k + 1], c.centre[2] + c.positions[3 * k + 2]];
      const r = Math.hypot(...pw), d = pw.map((v) => v / r);
      plants.push({ kind: name, p: toLocal(d, r - R), height: c.scale[k], crown: c.crown[k], yaw: c.yaw[k], id: c.id[k] });
    }
  }
}

const log = (...a) => console.log('[shots]', ...a);
async function build() {
  const t0 = performance.now();
  gather(5000);
  log('plants', plants.length, Math.round(performance.now() - t0), 'ms');
  const forms = {};
  for (const sp of new Set(Object.values(SPECIES))) {
    const f = await species(sp);
    for (const [name, form] of Object.entries(f)) forms[`${sp}/${name}`] = { ...form, board: await billboard(form) };
  }
  log('forms', Object.keys(forms).join(' '), Math.round(performance.now() - t0), 'ms');
  loaded = forms;
  return { plants: plants.length, ms: Math.round(performance.now() - t0) };
}
let loaded = null, drawn = [];
// instances by form and ring, about the eye: the author's near model to 25 m, its mid to 90 m, a billboard past that
function instance(eye) {
  const forms = loaded;
  for (const m of drawn) scene.remove(m);
  drawn = [];
  const names = (sp) => Object.keys(forms).filter((k) => k.startsWith(sp + '/'));
  const buckets = {};
  for (const pl of plants) {
    const tree = pl.kind !== 'shrub' && pl.kind !== 'dwarfShrub';
    const list = names(SPECIES[pl.kind] ?? 'red-oak'), key = list[pl.id % list.length], f = forms[key];
    const d = pl.p.distanceTo(eye);
    const ring = d < 25 ? 0 : d < 90 ? 1 : 2;
    const b = (buckets[`${key}|${ring}`] ??= { key, ring, list: [] });
    b.list.push({ ...pl, scale: (tree ? pl.height : pl.height * 1.8) / f.height });
  }
  const m4 = new T.Matrix4(), qt = new T.Quaternion(), yAxis = new T.Vector3(0, 1, 0), sc = new T.Vector3();
  let instances = 0, triangles = 0;
  for (const { key, ring, list } of Object.values(buckets)) {
    const f = forms[key];
    if (ring === 2) {
      const geo = new T.PlaneGeometry(f.width, f.height).translate(0, f.height / 2 + f.base, 0);
      // the card was lit when it was drawn: here it takes only the light's strength, not a wall's shading
      const mat = new T.MeshBasicMaterial({ map: f.board, alphaTest: 0.35, side: T.DoubleSide, fog: true });
      mat.onBeforeCompile = (s) => {
        // a mipmap averages a crown's alpha away: hold its cover as it shrinks, so far trees do not vanish
        s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `
          vec2 dt = max(abs(dFdx(vMapUv)), abs(dFdy(vMapUv))) * vec2(256.0, 512.0);
          diffuseColor.a = clamp(diffuseColor.a * (1.0 + 0.9 * max(0.0, log2(max(dt.x, dt.y)))), 0.0, 1.0);
          #include <alphatest_fragment>`);
        // a billboard turns about its own vertical axis to face the eye
        s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
          vec4 base = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
          vec3 toEye = cameraPosition - (modelMatrix * base).xyz; toEye.y = 0.0; toEye = normalize(toEye);
          vec3 right = vec3(toEye.z, 0.0, -toEye.x);
          vec4 mvPosition = viewMatrix * modelMatrix * vec4(base.xyz + right * transformed.x * sx + vec3(0.0, transformed.y * sy, 0.0), 1.0);
          gl_Position = projectionMatrix * mvPosition;`);
      };
      const im = new T.InstancedMesh(geo, mat, list.length);
      list.forEach((pl, i) => im.setMatrixAt(i, m4.compose(pl.p, qt.identity(), sc.setScalar(pl.scale))));
      im.frustumCulled = false;
      scene.add(im); drawn.push(im); instances += list.length;
      continue;
    }
    for (const part of f.levels[ring]) {
      const im = new T.InstancedMesh(part.geometry, part.material, list.length);
      list.forEach((pl, i) => im.setMatrixAt(i, m4.compose(pl.p, qt.setFromAxisAngle(yAxis, pl.yaw * Math.PI * 2), sc.setScalar(pl.scale))));
      im.castShadow = im.receiveShadow = true;
      im.frustumCulled = false;
      scene.add(im); drawn.push(im);
      triangles += (part.geometry.index ? part.geometry.index.count : part.geometry.attributes.position.count) / 3 * list.length;
    }
    instances += list.length;
  }
  return { instances, meshTriangles: Math.round(triangles) };
}

// --- grass blades round a place, by the fields' grass and grassHeight
let grassMesh = null;
function grassAround(cx, cz, radius) {
  if (grassMesh) { scene.remove(grassMesh); grassMesh.geometry.dispose(); }
  // a tuft: seven blades leaning out from one root, each tapering and bending
  const blade = new T.BufferGeometry(), segs = 4, v = [], idx = [];
  for (let b = 0; b < 7; b++) {
    const ang = b * 2.399963, lean = 0.12 + 0.05 * (b % 3), len = 0.75 + 0.1 * (b % 4), o = v.length / 3;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, w = 0.007 * (1 - t * 0.9), out = lean * t * t + 0.02 * b / 7;
      for (const side of [-1, 1]) v.push(ca * out - sa * w * side, t * len, sa * out + ca * w * side);
      if (i < segs) { const a = o + 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  blade.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  blade.setIndex(idx);
  blade.computeVertexNormals();
  const list = [], f = {};
  let s = 12345;
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
  const N = 520000;
  for (let i = 0; i < N; i++) {
    const a = rnd() * Math.PI * 2, r = radius * Math.sqrt(rnd()), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    const d = dirAtLocal(x, z);
    if (i % 16 === 0) life.fieldsFn(d, 2, f);
    if (rnd() > f.grass * (1 - 0.85 * f.canopy)) continue;
    const h = heightFn(d), p = toLocal(d, h);
    list.push([p, f.grassHeight * (0.5 + 0.9 * rnd()), rnd(), rnd()]);
  }
  const mat = new T.MeshStandardMaterial({ color: 0x6f8a3a, roughness: 0.75, side: T.DoubleSide, vertexColors: false });
  const im = new T.InstancedMesh(blade, mat, list.length);
  const m4 = new T.Matrix4(), qt = new T.Quaternion(), e = new T.Euler(), sc = new T.Vector3(), col = new T.Color();
  list.forEach(([p, h, yaw, tint], i) => {
    e.set((tint - 0.5) * 0.5, yaw * Math.PI * 2, (yaw - 0.5) * 0.4);
    im.setMatrixAt(i, m4.compose(p, qt.setFromEuler(e), sc.set(1.6, h, 1.6)));
    // greens to the straw of a summer meadow
    im.setColorAt(i, col.setRGB(0.16 + 0.22 * tint, 0.24 + 0.1 * tint, 0.06 + 0.03 * (1 - tint)));
  });
  im.receiveShadow = true; im.castShadow = true; im.frustumCulled = false;
  scene.add(im);
  grassMesh = im;
  return list.length;
}

// a place to stand: a clearing within 40 m of its forest's edge, looking at the trees
function findEdge() {
  const f = {}, g = {};
  for (let r = 50; r < 1200; r += 23) for (let a = 0; a < 6.283; a += 0.37) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    life.fieldsFn(dirAtLocal(x, z), 2, f);
    if (f.canopy > 0.02 || f.grass < 0.3) continue;
    for (let b = 0; b < 6.283; b += 0.2) {
      let clear = true;
      for (const k of [3, 8, 14]) { life.fieldsFn(dirAtLocal(x - Math.sin(b) * k, z - Math.cos(b) * k), 2, g); if (g.canopy > 0.05) clear = false; }
      life.fieldsFn(dirAtLocal(x - Math.sin(b) * 38, z - Math.cos(b) * 38), 2, g);
      if (clear && g.canopy > 0.9) return { x, z, heading: b };
    }
  }
  return { x: 0, z: 0, heading: 0.6 };
}

window.shots = {
  ready: build(),
  findEdge,
  place({ x = 0, z = 0, km, look = -0.2, heading = 0.6, grass = 0 }) {
    const g = toLocal(dirAtLocal(x, z), heightFn(dirAtLocal(x, z)));
    cam.position.set(x, g.y + km * 1000, z);
    cam.rotation.set(0, 0, 0);
    cam.rotation.order = 'YXZ';
    cam.rotation.y = heading; cam.rotation.x = look;
    const rings = instance(cam.position);
    const n = grass ? grassAround(x - Math.sin(heading) * grass * 0.6, z - Math.cos(heading) * grass * 0.6, grass) : (grassMesh && (scene.remove(grassMesh), grassMesh = null), 0);
    // the sun's shadow box follows the view, wider from higher
    const reach = Math.max(60, Math.min(900, km * 1000 * 2.2));
    const c = new T.Vector3(x - Math.sin(heading) * reach * 0.6, g.y, z - Math.cos(heading) * reach * 0.6);
    sun.position.copy(c).addScaledVector(sunDir, 3000); sun.target.position.copy(c);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 8000 });
    sun.shadow.camera.updateProjectionMatrix();
    gl.render(scene, cam);
    const info = gl.info.render;
    return { grass: n, ...rings, calls: info.calls, triangles: info.triangles };
  },
};
