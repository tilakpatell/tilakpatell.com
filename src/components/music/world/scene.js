// The music planet's courtyard, drawn. It decides nothing (./layout.js says
// what stands where; MusicWorld.jsx walks and plays): it builds the planet
// and draws what it's handed, at whatever hour it's told.
//
//   the sky      the hour of the raga the room is tuned to (./sky.js, ./samay.js),
//                with that hour's weather in the air (./weather.js)
//   the dunes    saffron sand to the horizon, chhatris standing on them
//   the terrace  sandstone paving (Poly Haven scans), a parapet of pillars and
//                jali, little chhatris on its corners, a stepped pool with diyas
//   the music    the instruments (Meshy models: scripts/meshy-music.mjs) on a
//                rug before the chhatri, brass lamps either side lighting them;
//                the jal tarang's bowls and the kirtan codex by the pool (./props.js)
//   the baithak  dhurries and cushions for the listeners, a toran, a rangoli,
//                diyas on every ledge (./dressing.js)
//
// Instruments glow when they sound, and what they play floats up as sargam.

import * as THREE from 'three';
import { createStage } from '../../../lib/stage3d';
import { outlivers } from '../../../lib/three/outlivers';
import { budget, device } from '../../../lib/device';
import { antiTile } from '../../../lib/three/surface';
import { createGhosts } from '../../middleearth/towns/ghosts';
import { groundWorld } from '../../../lib/three/groundwork';
import { houseOn } from '../../../lib/three/house';
import { LOOK } from './look';
import { EYE, GADDI, INSTRUMENTS, LAMPS, PARAPET, PAVILION, POOL, RUG, TERRACE } from './layout';
import { sharpen } from '../../../lib/three/textures';
import { createSky } from './sky';
import { createWeather } from './weather';
import { createDressing } from './dressing';
import { createProps } from './props';
import { canvas, flameTexture, rand } from './make';

// (the site's shared loader, fetched only once the courtyard is up)
const loaders = () => import('../../../lib/three/gltf');

const LAMP_LIGHT = 13; // a samai's five wicks, on the rug and whoever plays there

// ── small helpers ──
// smooth value noise, for the dunes
function noise2(seed) {
  const r = rand(seed);
  const N = 256;
  const g = new Float32Array(N * N).map(() => r());
  const at = (i, j) => g[((j & (N - 1)) * N + (i & (N - 1))) | 0];
  return (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = x - i;
    const v = y - j;
    const su = u * u * (3 - 2 * u);
    const sv = v * v * (3 - 2 * v);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * su;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * su;
    return a + (b - a) * sv;
  };
}

// ── the world ──────────────────────────────────────────────────────────────
export async function createMusicWorld(el, { onLost, time = 'sunset' } = {}) {
  const tier = device().tier;
  const fit = budget(tier);
  const small = tier !== 'high';
  const stage = createStage(el, { shadows: true, fov: 64, near: 0.05, far: 9000, onLost, exposure: 1.08, bloom: LOOK.bloom });
  // what would keep the renderer and this page after it's gone (lib/three/outlivers)
  const outliving = outlivers(stage.renderer);
  const { scene, camera, renderer } = stage;
  stage.grade({ contrast: 0.1, saturation: 1.08, vignette: 0.24, grain: 0.018, shadow: [0.0, 0.006, 0.03], high: [0.035, 0.014, 0] });
  const aniso = Math.min(fit.aniso, renderer.capabilities.getMaxAnisotropy());
  scene.fog = new THREE.Fog('#c8734a', 70, 1100);
  camera.rotation.order = 'YXZ';

  // ── textures ──
  const texLoader = new THREE.TextureLoader();
  const tex = (url, { srgb = false, repeat = [1, 1] } = {}) => {
    const t = texLoader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  // a Poly Haven scan: colour, normal, and AO/roughness packed in one
  const scan = (name, repeat, extra = {}) => {
    const arm = tex(`/games/tex/${name}/arm.webp`, { repeat });
    return new THREE.MeshStandardMaterial({
      map: tex(`/games/tex/${name}/color.webp`, { srgb: true, repeat }),
      normalMap: tex(`/games/tex/${name}/normal.webp`, { repeat }),
      aoMap: arm,
      roughnessMap: arm,
      roughness: 1,
      metalness: 0,
      ...extra,
    });
  };

  // ── the light, and the sky it comes from ──
  const hemi = new THREE.HemisphereLight('#7c78b8', '#7a4524', 0.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffa060', 2.4);
  sun.target.position.set(0, 0, -3);
  scene.add(sun, sun.target);
  // the house look (lib/three/house): one shadow colour from the hour's sky
  // light on everything, fog the colour of the sky, the house tone mapper
  const house = houseOn({ renderer, scene, sun, hemi });
  if (renderer.shadowMap.enabled) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(fit.shadowMap, fit.shadowMap);
    const c = sun.shadow.camera;
    c.left = -20;
    c.right = 20;
    c.top = 20;
    c.bottom = -20;
    c.near = 1;
    c.far = 140;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
  }
  // the sky keeps the raga's hour: its sun or moon, its light, its fog, and
  // what the lacquer, the brass and the pool reflect (./sky.js)
  const sky = createSky({ scene, renderer, sun, hemi, house, bloom: stage.bloomPass });
  sky.set(time, { now: true });
  const weather = createWeather({ scene, tier });

  // ── the dunes ──
  const floors = []; // what the courtyard's light is baked on: the dunes and the paving
  const dune = noise2(11);
  const groundAt = (x, z) => {
    const d = Math.hypot(x, z);
    const far = THREE.MathUtils.smoothstep(d, 26, 110);
    const h = dune(x * 0.012, z * 0.012) * 9 + dune(x * 0.035 + 7, z * 0.035) * 2.4 + dune(x * 0.004 - 3, z * 0.004) * 26;
    return -TERRACE.height - 0.05 + far * (h - 6);
  };
  {
    const seg = small ? 110 : 180;
    const g = new THREE.PlaneGeometry(2400, 2400, seg, seg);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, groundAt(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    // (the sand repeats 140 times across the dunes: a turned second copy,
    // blended in by a slow noise, keeps the repeat from showing)
    const sand = antiTile(scan('music-dunes', [140, 140], { color: new THREE.Color('#ffc890') }), { frequency: 0.03, scale: 0.7 });
    const dunes = new THREE.Mesh(g, sand);
    dunes.receiveShadow = true;
    scene.add(dunes);
    floors.push(dunes);
  }

  // ── the terrace ──
  const T = TERRACE.half;
  const stoneFloor = scan('music-terrace', [1, 1], { color: new THREE.Color('#ffd0ae') });
  const dryStone = stoneFloor.color.clone();
  const stoneWall = scan('music-wall', [1, 1], { color: new THREE.Color('#f0b894') });
  const wallMat = (w, h) => {
    const m = stoneWall.clone();
    for (const k of ['map', 'normalMap', 'aoMap', 'roughnessMap']) {
      m[k] = stoneWall[k].clone();
      // the stone at its own scale (about 2.4 m to a tile), however long and thin the face
      m[k].repeat.set(w / 2.4, h / 2.4);
      m[k].needsUpdate = true;
    }
    return m;
  };
  const box = (w, h, d, mat, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  {
    // the paving, with a hole where the pool goes down (UVs in metres: a slab every 4.6 m)
    const outline = new THREE.Shape([new THREE.Vector2(-T, -T), new THREE.Vector2(T, -T), new THREE.Vector2(T, T), new THREE.Vector2(-T, T)]);
    const P = POOL.half + 0.3;
    outline.holes.push(new THREE.Path([new THREE.Vector2(POOL.x - P, -POOL.z - P), new THREE.Vector2(POOL.x - P, -POOL.z + P), new THREE.Vector2(POOL.x + P, -POOL.z + P), new THREE.Vector2(POOL.x + P, -POOL.z - P)]));
    for (const k of ['map', 'normalMap', 'aoMap', 'roughnessMap']) stoneFloor[k].repeat.set(1 / 4.6, 1 / 4.6);
    const floor = new THREE.Mesh(new THREE.ShapeGeometry(outline), stoneFloor);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    floors.push(floor);
    // the plinth it stands on
    const plinth = wallMat(T * 2, TERRACE.height + 0.6);
    for (const [x, z, ry] of [[0, T, 0], [0, -T, 0], [T, 0, Math.PI / 2], [-T, 0, Math.PI / 2]]) box(T * 2 + 0.3, TERRACE.height + 0.6, 0.3, plinth, x, -(TERRACE.height + 0.6) / 2 + 0.01, z, ry);
  }

  // the parapet: pillars, a coping, and jali between them
  {
    const jali = canvas(256, 256, (c, w, h) => {
      c.fillStyle = '#000';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#fff';
      c.lineWidth = 9;
      // interlocking circles, the commonest jali
      for (let i = -1; i <= 2; i++)
        for (let j = -1; j <= 2; j++) {
          c.beginPath();
          c.arc(i * 128, j * 128, 90, 0, Math.PI * 2);
          c.stroke();
          c.beginPath();
          c.arc(i * 128 + 64, j * 128 + 64, 90, 0, Math.PI * 2);
          c.stroke();
        }
      c.strokeRect(4, 4, w - 8, h - 8);
    });
    const alpha = new THREE.CanvasTexture(jali);
    sharpen(alpha);
    alpha.wrapS = alpha.wrapT = THREE.RepeatWrapping;
    const lattice = wallMat(2.2, 0.6);
    lattice.alphaMap = alpha;
    lattice.alphaTest = 0.5;
    lattice.side = THREE.DoubleSide;
    const H = T - PARAPET.inset;
    const pillar = wallMat(0.45, PARAPET.height);
    const coping = wallMat((T - PARAPET.inset) * 2, PARAPET.thick + 0.08); // sized for its top
    const step = 2.5;
    for (const side of [0, 1, 2, 3]) {
      const ry = side % 2 ? Math.PI / 2 : 0;
      const sign = side < 2 ? 1 : -1;
      const along = (v) => (side % 2 ? [sign * H, v] : [v, sign * H]);
      for (let v = -H; v <= H + 1e-6; v += step) {
        const [x, z] = along(v);
        box(0.42, PARAPET.height + 0.08, 0.42, pillar, x, (PARAPET.height + 0.08) / 2, z, ry);
        if (v + step <= H + 1e-6) {
          const [mx, mz] = along(v + step / 2);
          const panel = box(step - 0.42, PARAPET.height - 0.22, 0.08, lattice, mx, (PARAPET.height - 0.22) / 2 + 0.06, mz, ry);
          panel.castShadow = false;
        }
      }
      const [cx, cz] = along(0);
      box(H * 2 + 0.46, 0.12, PARAPET.thick + 0.08, coping, cx, PARAPET.height + 0.06, cz, ry);
    }
  }

  // the pool: a stepped kund, its water, and diyas floating on it
  let water = null;
  const diyas = [];
  {
    const P = POOL.half;
    const steps = 3;
    const rise = POOL.depth / steps;
    for (let k = 0; k < steps; k++) {
      const half = P - k * 0.42;
      const y = -k * rise - rise / 2;
      const m = wallMat(half * 2, rise);
      for (const [x, z, w, d] of [[0, half, half * 2, 0.42], [0, -half, half * 2, 0.42], [half, 0, 0.42, half * 2], [-half, 0, 0.42, half * 2]]) box(w, rise, d, m, POOL.x + x, y, POOL.z + z);
    }
    // a rim of coping round it
    const rim = wallMat(P * 2, 0.3); // sized for its top, which is what's seen
    for (const [x, z, w, d] of [[0, P + 0.15, P * 2 + 0.6, 0.3], [0, -P - 0.15, P * 2 + 0.6, 0.3], [P + 0.15, 0, 0.3, P * 2], [-P - 0.15, 0, 0.3, P * 2]]) box(w, 0.1, d, rim, POOL.x + x, 0.05, POOL.z + z);
    // the water: dark, still, the sky in it; small ripples
    const rip = canvas(256, 256, (c, w, h) => {
      const img = c.createImageData(w, h);
      const n = noise2(5);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const f = (x, y) => n(x / 18, y / 18) + 0.5 * n(x / 7 + 9, y / 7);
          const dx = f(i + 1, j) - f(i - 1, j);
          const dy = f(i, j + 1) - f(i, j - 1);
          const o = (j * w + i) * 4;
          img.data[o] = 128 + dx * 90;
          img.data[o + 1] = 128 + dy * 90;
          img.data[o + 2] = 255;
          img.data[o + 3] = 255;
        }
      c.putImageData(img, 0, 0);
    });
    const ripples = new THREE.CanvasTexture(rip);
    sharpen(ripples);
    ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
    ripples.repeat.set(3, 3);
    const wmat = new THREE.MeshStandardMaterial({ color: '#0b2226', roughness: 0.06, metalness: 0.0, normalMap: ripples, normalScale: new THREE.Vector2(0.25, 0.25), envMapIntensity: 1.6 });
    const inner = P - (steps - 1) * 0.42 - 0.21;
    water = new THREE.Mesh(new THREE.PlaneGeometry(inner * 2 + 0.01, inner * 2 + 0.01), wmat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(POOL.x, -0.32, POOL.z);
    water.receiveShadow = true;
    scene.add(water);
    // diyas: clay lamps afloat, each a flame
    const clay = new THREE.MeshStandardMaterial({ color: '#9a4a24', roughness: 0.85 });
    const r = rand(3);
    const flameTex = flameTexture();
    for (let k = 0; k < 9; k++) {
      const a = r() * Math.PI * 2;
      const d = 0.4 + r() * (inner - 0.6);
      const g = new THREE.Group();
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.05, 0.04, 14), clay);
      g.add(cup);
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color: new THREE.Color('#ffb060').multiplyScalar(3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      flame.scale.set(0.09, 0.14, 1);
      flame.position.y = 0.07;
      g.add(flame);
      g.position.set(POOL.x + Math.cos(a) * d, water.position.y + 0.02, POOL.z + Math.sin(a) * d);
      scene.add(g);
      diyas.push({ g, flame, phase: r() * 10, drift: { a: r() * Math.PI * 2, s: 0.02 + r() * 0.03 } });
    }
    const glow = new THREE.PointLight('#ff9a48', 3.5, 9, 2);
    glow.position.set(POOL.x, water.position.y + 0.4, POOL.z);
    scene.add(glow);
    diyas.light = glow;
  }

  // the rug, a dhurrie woven in red and indigo
  {
    const pattern = canvas(512, 360, (c, w, h) => {
      c.fillStyle = '#7c1b1b';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1f2a55';
      c.fillRect(14, 14, w - 28, h - 28);
      c.fillStyle = '#8f2420';
      c.fillRect(30, 30, w - 60, h - 60);
      // a border of small diamonds
      c.fillStyle = '#e6b25a';
      for (let x = 22; x < w - 14; x += 18) {
        for (const y of [22, h - 22]) {
          c.beginPath();
          c.moveTo(x, y - 5);
          c.lineTo(x + 5, y);
          c.lineTo(x, y + 5);
          c.lineTo(x - 5, y);
          c.fill();
        }
      }
      // the field: stepped lozenges
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 5; i++) {
          const cx = 70 + i * 93;
          const cy = 80 + j * 100;
          c.fillStyle = (i + j) % 2 ? '#22305f' : '#d39a46';
          for (let s = 3; s >= 1; s--) {
            c.beginPath();
            c.moveTo(cx, cy - s * 13);
            c.lineTo(cx + s * 13, cy);
            c.lineTo(cx, cy + s * 13);
            c.lineTo(cx - s * 13, cy);
            c.fill();
            c.fillStyle = s % 2 ? '#8f2420' : '#f0d7a0';
          }
        }
      // a weave
      c.globalAlpha = 0.08;
      c.fillStyle = '#000';
      for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
    });
    const t = new THREE.CanvasTexture(pattern);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(RUG.w, RUG.d), new THREE.MeshStandardMaterial({ map: t, roughness: 0.96 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(RUG.x, 0.006, RUG.z);
    rug.receiveShadow = true;
    scene.add(rug);
  }

  // the lamps' light (the brass stands come with the models)
  const flames = [];
  {
    const flameTex = flameTexture();
    for (const l of LAMPS) {
      const light = new THREE.PointLight('#ffb35a', LAMP_LIGHT, 15, 2);
      light.position.set(l.x, 1.3, l.z);
      scene.add(light);
      const ring = [];
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color: new THREE.Color('#ffc070').multiplyScalar(3.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        s.scale.set(0.06, 0.1, 1);
        s.position.set(l.x + Math.cos(a) * 0.12, 1.16, l.z + Math.sin(a) * 0.12);
        scene.add(s);
        ring.push(s);
      }
      flames.push({ light, ring, phase: l.x });
    }
  }

  // the baithak's dressing, and what was built here rather than modelled
  const dressing = createDressing({ scene, aniso, tier });
  const props = createProps({ scene, aniso });

  // ── the models ──
  const glows = new Map(); // instrument -> { mats, level }
  for (const [id, mats] of Object.entries(props.mats)) glows.set(id, { mats, level: 0 });
  const base = small ? '/models/music/sm/' : '/models/music/';
  const toLoad = ['pavilion', 'gaddi', 'lamp', 'sitar', 'tanpura', 'harmonium', 'tabla'];
  const models = loaders().then(({ gltfLoader }) => {
    const loader = gltfLoader();
    return Promise.all(toLoad.map((n) => loader.loadAsync(`${base}${n}.glb`).then((g) => [n, g.scene]).catch(() => [n, null])));
  });
  const placeModel = (name, model) => {
    if (!model) return;
    const instrument = INSTRUMENTS[name];
    const lacquer = name === 'sitar' || name === 'tanpura';
    const mats = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const m = o.material;
      if (m.map) m.map.anisotropy = aniso;
      // painted for a studio: here lacquer, wood, stone, cloth and brass at dusk
      m.metalness = name === 'lamp' ? 0.85 : 0;
      m.roughness = name === 'lamp' ? 0.32 : lacquer ? 0.42 : name === 'pavilion' ? 0.9 : 0.65;
      m.metalnessMap = null;
      if (name === 'lamp') m.color = new THREE.Color('#e6b860');
      // the chhatri in pink sandstone, the mattress's white not glaring under the lamps
      if (name === 'pavilion') m.color = new THREE.Color('#f2b49a');
      if (name === 'gaddi') m.color = new THREE.Color('#c9c0b6');
      if (instrument) {
        // its glow, when it sounds: its own colours, lit from within
        m.emissive = new THREE.Color('#ffcf8a');
        m.emissiveMap = m.map;
        m.emissiveIntensity = 0;
        mats.push(m);
      }
    });
    if (instrument) {
      model.position.set(instrument.x, instrument.y, instrument.z);
      model.rotation.y = instrument.turn;
      if (instrument.lean) model.rotation.z = instrument.lean;
      scene.add(model);
      glows.set(name, { mats, level: 0 });
      return;
    }
    if (name === 'pavilion') {
      model.position.set(PAVILION.x, 0, PAVILION.z);
      model.rotation.y = PAVILION.turn;
      scene.add(model);
      // little chhatris on the parapet's corners, and greater ones out on the dunes
      const H = TERRACE.half - PARAPET.inset;
      for (const [x, z] of [[-H, -H], [H, -H], [-H, H], [H, H]]) {
        const c = model.clone();
        c.scale.setScalar(0.2);
        c.position.set(x, PARAPET.height + 0.12, z);
        scene.add(c);
      }
      for (const [x, z, s, ry] of [[-120, -260, 1.6, 0.4], [210, -330, 2.2, -0.3], [-300, 40, 1.8, 1.1], [280, 120, 1.4, 0.7], [-60, 340, 2, -0.6]]) {
        const c = model.clone();
        c.scale.setScalar(s);
        c.position.set(x, groundAt(x, z) - 0.6, z);
        c.rotation.y = ry;
        c.traverse((o) => {
          o.castShadow = false;
        });
        scene.add(c);
      }
      return;
    }
    if (name === 'gaddi') {
      model.position.set(GADDI.x, 0.005, GADDI.z);
      model.rotation.y = GADDI.turn;
      scene.add(model);
      return;
    }
    if (name === 'lamp')
      for (const l of LAMPS) {
        const c = model.clone();
        c.position.set(l.x, 0, l.z);
        scene.add(c);
      }
  };
  // the courtyard's floor light, baked once everything stands in it (after
  // Bruno Simon's folio: lib/three/groundwork): the chhatri's, the
  // parapet's, the lamps' and the instruments' soft dusk shadows on the
  // paving and the sand, their feet darkened, a warm bounce off the
  // sandstone, and no shadow pass
  let ground = null;
  const loaded = models.then(async (list) => {
    if (stage.disposed) return [];
    for (const [n, m] of list) placeModel(n, m);
    ground = groundWorld({
      renderer,
      scene,
      floor: floors,
      area: { x0: -TERRACE.half - 14, z0: -TERRACE.half - 14, w: (TERRACE.half + 14) * 2, d: (TERRACE.half + 14) * 2 },
      sun,
      skip: [sky.rings, weather.group, ghosts.group],
      shade: 0x4a2418,
      height: groundAt,
      tier,
    });
    house.follow({ adopt: true });
    await stage.precompile();
    if (!stage.disposed) ground.bake();
    return list.filter(([, m]) => m).map(([n]) => n);
  });

  // ── what floats up from an instrument: the notes it plays ──
  const labelCache = new Map();
  const labelTex = (text) => {
    if (!labelCache.has(text)) {
      const c = canvas(256, 128, (x, w, h) => {
        x.font = '600 76px "Yatra One", "Cinzel", Georgia, serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.shadowColor = 'rgba(255,170,80,0.9)';
        x.shadowBlur = 18;
        x.fillStyle = '#fff6e0';
        x.fillText(text, w / 2, h / 2 + 4);
      });
      const t = new THREE.CanvasTexture(c);
      sharpen(t);
      t.colorSpace = THREE.SRGBColorSpace;
      labelCache.set(text, t);
    }
    return labelCache.get(text);
  };
  const floats = [];
  const TOPS = { tanpura: 1.5, sitar: 0.65, jaltarang: 0.3, codex: 0.75 };
  // (`from` is where on it the note came from, when that is known: a bowl)
  const spawn = (id, text, from = null) => {
    const i = INSTRUMENTS[id];
    if (!i || floats.length > 40) return;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(text), transparent: true, depthWrite: false, opacity: 0, color: new THREE.Color('#ffe0b0').multiplyScalar(1.6) }));
    if (from) s.position.set(from[0], from[1] + 0.12, from[2]);
    else s.position.set(i.x + (Math.random() - 0.5) * 0.5, TOPS[id] ?? 0.6, i.z + (Math.random() - 0.5) * 0.2);
    s.scale.set(0.42, 0.21, 1);
    scene.add(s);
    floats.push({ s, age: 0, life: 2.4, rise: 0.75 + Math.random() * 0.35 });
  };

  // ── drawing ──
  const fitTo = (w, h) => stage.resize(w, h);
  let clock = 0;
  // others online in the courtyard (MusicWorld's useTravellers). You don't
  // see yourself here, so they aren't figures either: each is a lamp, a diya
  // floating at a listener's height where they stand, pale and shimmering as
  // the other worlds' visitors are, with their name over it
  const ghosts = createGhosts({
    make: () => {
      const bowl = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.11, 0.02), new THREE.Vector2(0.15, 0.07), new THREE.Vector2(0.13, 0.08), new THREE.Vector2(0.09, 0.04), new THREE.Vector2(0, 0.04)], 16), new THREE.MeshStandardMaterial());
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 10).translate(0, 0.16, 0), new THREE.MeshStandardMaterial());
      const lamp = new THREE.Group();
      lamp.add(bowl, flame);
      lamp.scale.setScalar(1.3);
      lamp.position.y = 1.25;
      const group = new THREE.Group();
      group.add(lamp);
      return { group, top: 1.5, lamp, flame };
    },
    animate: (f, t) => {
      f.lamp.position.y = 1.25 + Math.sin(t * 1.6) * 0.06;
      f.flame.scale.set(1, 0.85 + 0.15 * Math.sin(t * 9), 1);
    },
    tag: 0.22,
    halo: 0.6,
  });
  scene.add(ghosts.group);

  const render = (state, ms = 16) => {
    const dt = Math.min(0.1, ms / 1000);
    clock += dt;
    ghosts.update(state.travellers ?? [], clock, dt);
    camera.position.set(state.x, (state.eye ?? EYE) + (state.bob || 0), state.z);
    camera.rotation.y = state.yaw;
    camera.rotation.x = state.pitch;
    // the sky turns to the raga's hour; once it's there the floor's light is baked again for its sun
    if (sky.update(dt, clock, camera) && ground) ground.rebake(sun);
    weather.update(dt, clock, camera, sky.state);
    const lit = sky.state.lamps;
    const flame = Math.min(1, lit * 1.5); // (a wick is alight or it isn't: the flames go out before the light has all gone)
    const wet = sky.state.wet;
    // rain on the paving: darker, and the sky in it
    stoneFloor.roughness = 1 - 0.6 * wet;
    stoneFloor.color.copy(dryStone).multiplyScalar(1 - 0.34 * wet);
    // the water moves a little (more under the rain), the flames flicker, the diyas drift
    if (water) {
      water.material.normalMap.offset.set(clock * (0.012 + 0.05 * wet), clock * (0.008 + 0.04 * wet));
      water.material.normalScale.setScalar(0.25 + 0.5 * wet);
    }
    for (const d of diyas) {
      const f = (0.85 + 0.15 * Math.sin(clock * 9 + d.phase) * Math.sin(clock * 5.3 + d.phase * 2)) * flame;
      d.flame.visible = flame > 0.02;
      d.flame.scale.set(0.09 * f, 0.14 * f, 1);
      d.g.position.x += Math.cos(d.drift.a + clock * 0.05) * d.drift.s * dt;
      d.g.position.z += Math.sin(d.drift.a + clock * 0.05) * d.drift.s * dt;
      d.g.position.y = water.position.y + 0.02 + Math.sin(clock * 1.3 + d.phase) * 0.006;
    }
    if (diyas.light) diyas.light.intensity = (3.2 + 0.5 * Math.sin(clock * 7.1) * Math.sin(clock * 3.3)) * lit;
    for (const f of flames) {
      const k = 0.88 + 0.12 * Math.sin(clock * 11 + f.phase) * Math.sin(clock * 4.7 + f.phase);
      f.light.intensity = LAMP_LIGHT * k * lit;
      for (const s of f.ring) {
        s.visible = flame > 0.02;
        s.scale.set(0.06 * k * flame, 0.1 * k * flame, 1);
      }
    }
    dressing.update(dt, clock, lit);
    props.update(dt);
    // glows fade, notes rise and fade
    for (const g of glows.values()) {
      if (g.level <= 0.001) continue;
      g.level *= Math.exp(-dt * 3.2);
      for (const m of g.mats) m.emissiveIntensity = g.level;
    }
    for (let k = floats.length - 1; k >= 0; k--) {
      const f = floats[k];
      f.age += dt;
      const u = f.age / f.life;
      f.s.position.y += (f.rise / f.life) * dt;
      f.s.material.opacity = u < 0.15 ? u / 0.15 : Math.max(0, 1 - (u - 0.15) / 0.85);
      if (u >= 1) {
        scene.remove(f.s);
        f.s.material.dispose();
        floats.splice(k, 1);
      }
    }
    stage.render(ms);
    outliving.note(stage.scene);
  };

  // build the shaders of what's there now, before the first frame
  house.follow({ adopt: true });
  await stage.precompile();

  return {
    // (for the QA scripts: the floor light, once the models are in)
    get ground() {
      return import.meta.env.DEV ? ground : null;
    },
    // (for the QA scripts: what is drawn, in all and of what was added to the courtyard)
    info() {
      if (!import.meta.env.DEV) return null;
      const count = (root) => {
        let draws = 0;
        let triangles = 0;
        root.traverse((o) => {
          if (!o.visible || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
          draws++;
          const g = o.geometry;
          triangles += ((g?.index ? g.index.count : (g?.attributes.position?.count ?? 6)) / 3) * (o.isInstancedMesh ? o.count : 1);
        });
        return { draws, triangles: Math.round(triangles) };
      };
      return { scene: count(scene), dressing: count(dressing.group), props: count(props.group), weather: count(weather.group) };
    },
    render,
    prepare: stage.prepare, // (everything sent to the graphics chip before it's seen: lib/stage3d)
    resize: fitTo,
    // behind ?debug: the stage's bloom and what the page adds (the walk's numbers)
    tune: (groups = []) => stage.tune(groups),
    dispose: () => {
      ground?.dispose();
      ghosts.dispose();
      weather.dispose();
      sky.dispose();
      dressing.dispose();
      props.dispose();
      for (const t of labelCache.values()) t.dispose();
      stage.dispose();
      outliving.release();
    },
    get lost() {
      return stage.lost;
    },
    get quality() {
      return stage.quality;
    },
    // the hour the courtyard keeps (./samay.js's times): the sky turns to it, or is there at once with `now`
    hour(next, opts) {
      sky.set(next, opts);
    },
    get time() {
      return sky.time;
    },
    // the jal tarang's set for the raga the room is tuned to (../jalTarangRules.js's bowls)
    bowls(list) {
      props.bowls(list);
    },
    // an instrument sounds: it glows, and `text` (a swara, a bol) floats up
    // from it; a bowl (`index` of the set) rings its water too
    sound(id, text, strength = 0.55, index = -1) {
      const g = glows.get(id);
      if (g) g.level = Math.min(1.2, g.level + strength);
      const from = id === 'jaltarang' && index >= 0 ? props.strike(index) : null;
      if (text) spawn(id, text, from);
    },
    loaded,
  };
}
