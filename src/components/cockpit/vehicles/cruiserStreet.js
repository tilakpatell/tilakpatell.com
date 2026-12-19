// The street under Rick’s cruiser at dusk, as the show paints one: the
// Smiths’ house beside you and their neighbours’ down both sides (Meshy’s,
// drawn for the show’s suburbs: public/models/c137/rm/suburb-*.glb), round
// full trees on the verges (./cruiserTrees.js) and lamps along the kerbs, under a sky fading from peach
// to indigo. The evening comes on: the windows lit warm, each lamp casting
// a soft pool of light on the pavement and road, and the low sun catching
// the houses’ ends. Everything in the show’s flat light and one step of
// shadow, a dark line round the houses. Each kind of house, tree and lamp is
// one instanced draw however many line the street (and one for its line,
// but the lamps’).
//
//   STREET_FILES: what it loads, for the cockpit’s prefetch
//   cruiserStreet({ outside, cel, ramp, ink, loadModel, glowSprite, rich,
//     coarse, r, disposers, hover, sky, lit, basic }) → { street, sky,
//     lights, show(on) }: `street` moves (the cruiser’s update sets its z
//     and y); `sky`, `lit` and `basic` are the renderer’s (duskSky(),
//     windowGlow, a MeshBasicMaterial; the node twin passes its own)
//   duskSky() → the sky’s dome
//   windowGlow(m): a house’s pale blue panes lit warm (shader patch)

import * as THREE from 'three';
import { seeded } from '../../../lib/seeded';
import { TREE_KINDS, streetTree } from './cruiserTrees';

const RM = '/models/c137/rm';
const HOUSES = ['suburb-colonial', 'suburb-ranch', 'suburb-split'].map((n) => `${RM}/${n}.glb`);
const SMITHS = '/models/c137/smith-house.glb';
const LAMP = '/games/models/street-lamp.glb';
export const STREET_FILES = [...HOUSES, SMITHS];

const LEN = 420;
const STREET_WIDTH = 400;
const STREET_BACK = 60;
const SPACING = 15;
const LOT = 6.6; // a house’s scale: its lawn about thirteen metres along the street
const SMITHS_AT = -10; // the Smiths’, on your left as you hover

// A painted dusk sky with warm horizon scatter, wisps and the first stars.
export function duskSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: { uNight: { value: 0 } }, // (the node twin's sky has the same, unwritten)
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 vDir;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main() {
        float h = vDir.y;
        // Apricot, coral, plum and indigo, blended in linear colour.
        vec3 c = vec3(0.84, 0.44, 0.24);
        c = mix(c, vec3(0.66, 0.24, 0.27), smoothstep(0.0, 0.19, h));
        c = mix(c, vec3(0.23, 0.083, 0.26), smoothstep(0.08, 0.41, h));
        c = mix(c, vec3(0.025, 0.025, 0.11), smoothstep(0.27, 0.93, h));
        // the glow where the sun went down, at the end of the road
        float sun = smoothstep(0.12, 1.0, -vDir.z);
        c += vec3(0.14, 0.063, 0.019) * sun * (1.0 - smoothstep(-0.025, 0.30, h));
        // Taper the cloud ribbons into gaps along the horizon.
        float bend = sin(vDir.x * 13.0 + vDir.z * 8.0) * 0.8 + sin(vDir.x * 31.0 - vDir.z * 16.0) * 0.18;
        float cloudCover = sin(vDir.x * 9.5 + vDir.z * 5.0) * 0.7 + sin(vDir.x * 23.0 - vDir.z * 11.0) * 0.3;
        float wisps = smoothstep(0.35, 0.95, sin(h * 96.0 + bend)) * smoothstep(0.05, 0.8, cloudCover);
        wisps *= smoothstep(0.015, 0.07, h) * (1.0 - smoothstep(0.22, 0.42, h));
        c += vec3(0.09, 0.037, 0.037) * wisps * (0.45 + 0.55 * sun);
        // The first stars emerge overhead, with varied brightness and soft edges.
        vec3 grid = vDir * 215.0;
        vec3 cell = fract(grid) - 0.5;
        float s = smoothstep(0.994, 1.0, hash(floor(grid))) * (1.0 - smoothstep(0.065, 0.21, dot(cell, cell)));
        c += vec3(0.58, 0.64, 0.8) * s * smoothstep(0.24, 0.56, h);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat);
  dome.renderOrder = -10;
  return dome;
}

// The houses’ panes are a pale blue in their paint (Meshy’s texture has no
// part of its own for them): those texels lit warm, as the evening comes on.
export function windowGlow(m) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        vec3 p = diffuseColor.rgb;
        float pane = step(0.5, p.b) * step(0.17, p.b - p.r) * step(p.g, p.b + 0.02);
        totalEmissiveRadiance += vec3(1.0, 0.67, 0.26) * pane * 1.06;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.83, 0.47), pane * 0.66);
      }`,
    );
  };
  m.customProgramCacheKey = () => 'cruiser-street-windows';
  return m;
}

// A model’s meshes, each baked into the model’s own frame in float (Meshy’s
// come quantised) with the model stood on y = 0, for instancing.
function parts(root) {
  root.updateMatrixWorld(true);
  const out = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const a = o.geometry.attributes[name];
      if (!a) continue;
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k);
      g.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
    }
    if (o.geometry.index) g.setIndex(o.geometry.index.clone());
    g.applyMatrix4(o.matrixWorld);
    out.push({ g, m: o.material });
  });
  const box = new THREE.Box3();
  for (const p of out) {
    p.g.computeBoundingBox();
    box.union(p.g.boundingBox);
  }
  for (const p of out) p.g.translate(0, -box.min.y, 0);
  return out;
}

// one instanced draw a part for every place given ({ x, z, turn, scale })
function row(group, ps, places, mat) {
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const p of ps) {
    const mesh = new THREE.InstancedMesh(p.g, mat(p.m), places.length);
    places.forEach((at, i) => mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(at.x, 0, at.z), q.setFromAxisAngle(up, at.turn), new THREE.Vector3().setScalar(at.scale))));
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
}

function paintTexture(w, h, paint, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
    t.anisotropy = 4;
  }
  return t;
}

// A lamp’s light on the ground, from the bulb’s warm centre to the verge.
function poolTexture() {
  return paintTexture(128, 128, (g) => {
    const glow = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, 'rgba(255,218,160,0.69)');
    glow.addColorStop(0.22, 'rgba(255,198,122,0.55)');
    glow.addColorStop(0.50, 'rgba(255,174,91,0.29)');
    glow.addColorStop(0.79, 'rgba(241,148,68,0.08)');
    glow.addColorStop(1, 'rgba(241,148,68,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 128, 128);
  });
}

function flecks(g, w, h, rand, count, size, colour) {
  g.fillStyle = colour;
  for (let i = 0; i < count; i++) {
    const d = 1 + rand() * size;
    g.fillRect(rand() * w, rand() * h, d, d * 0.7);
  }
}

function asphaltTexture() {
  return paintTexture(256, 512, (g, w, h) => {
    const rand = seeded(31);
    g.fillStyle = '#464a55';
    g.fillRect(0, 0, w, h);
    flecks(g, w, h, rand, 6800, 2, 'rgba(23,26,33,0.16)');
    flecks(g, w, h, rand, 5500, 1.4, 'rgba(139,145,154,0.21)');
    const lanes = g.createLinearGradient(0, 0, w, 0);
    const clear = 'rgba(167,174,184,0)';
    lanes.addColorStop(0, 'rgba(18,19,27,0.59)');
    lanes.addColorStop(0.022, 'rgba(18,19,27,0.15)');
    for (const x of [0.13, 0.36, 0.64, 0.87]) {
      lanes.addColorStop(x - 0.055, clear);
      lanes.addColorStop(x, 'rgba(167,174,184,0.12)');
      lanes.addColorStop(x + 0.055, clear);
    }
    lanes.addColorStop(0.978, 'rgba(18,19,27,0.15)');
    lanes.addColorStop(1, 'rgba(18,19,27,0.59)');
    g.fillStyle = lanes;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(24,27,35,0.32)';
    g.lineWidth = 1.15;
    g.beginPath();
    g.moveTo(2, h * 0.64);
    g.lineTo(w * 0.33, h * 0.64 - 2);
    g.lineTo(w * 0.58, h * 0.64 + 1);
    g.lineTo(w - 2, h * 0.64);
    g.stroke();
  }, [1, LEN / 20]);
}

function concreteTexture() {
  return paintTexture(128, 128, (g, w, h) => {
    const rand = seeded(47);
    g.fillStyle = '#b3a99e';
    g.fillRect(0, 0, w, h);
    flecks(g, w, h, rand, 460, 5, 'rgba(131,116,107,0.09)');
    flecks(g, w, h, rand, 520, 2, 'rgba(228,222,206,0.15)');
    g.fillStyle = '#746d69';
    g.fillRect(0, 0, w, 2);
    g.fillStyle = 'rgba(244,225,199,0.34)';
    g.fillRect(0, 2, w, 1);
  }, [1, LEN / 2.4]);
}

function lawnTexture() {
  return paintTexture(256, 256, (g, w, h) => {
    const rand = seeded(59);
    const stripes = g.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 16; i++) {
      stripes.addColorStop(i / 16, ['#57764a', '#57764a', '#506f46', '#506f46'][i % 4]);
    }
    g.fillStyle = stripes;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const d = 3 + rand() * 14;
      const mottle = g.createRadialGradient(x, y, 0, x, y, d);
      mottle.addColorStop(0, 'rgba(121,132,65,0.30)');
      mottle.addColorStop(1, 'rgba(121,132,65,0)');
      g.fillStyle = mottle;
      g.fillRect(x - d, y - d, d * 2, d * 2);
    }
    flecks(g, w, h, rand, 5800, 1.6, 'rgba(36,66,51,0.22)');
    flecks(g, w, h, rand, 4100, 1.4, 'rgba(130,150,83,0.30)');
  }, [STREET_WIDTH / 20, LEN / 20]);
}

function horizonStrip(basic, disposers) {
  const map = paintTexture(2048, 128, (g, w, h) => {
    const veil = g.createLinearGradient(0, 0, 0, h);
    veil.addColorStop(0, 'rgba(236,169,144,0)');
    veil.addColorStop(0.66, 'rgba(220,149,142,0.2)');
    veil.addColorStop(1, 'rgba(153,104,127,0.54)');
    g.fillStyle = veil;
    g.fillRect(0, 0, w, h);
    for (const [y, phase, crown, colour] of [[59, 2, 4, 'rgba(133,93,119,0.44)'], [78, 0, 7, 'rgba(68,65,84,0.64)']]) {
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x++) {
        const ridge = y + 7 * Math.sin(x * 0.016 + phase) + 4 * Math.sin(x * 0.044 + phase);
        const trees = Math.pow(0.5 + 0.5 * Math.sin(x * 0.34 + Math.sin(x * 0.08) * 2), 3);
        g.lineTo(x, ridge - trees * crown);
      }
      g.lineTo(w, h);
      g.fillStyle = colour;
      g.fill();
    }
  });
  const mat = basic({ map, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  const geo = new THREE.PlaneGeometry(1, 26, 3);
  // Fold the strip around the ground’s far end and verges, with the same scale along each edge.
  const half = STREET_WIDTH / 2;
  const far = STREET_BACK - LEN;
  const edge = [[-half, STREET_BACK], [-half, far], [half, far], [half, STREET_BACK]];
  const total = 2 * LEN + STREET_WIDTH;
  const distance = [0, LEN, LEN + STREET_WIDTH, total];
  const { position, uv } = geo.attributes;
  edge.forEach(([x, z], i) => {
    for (const j of [i, i + edge.length]) {
      position.setXYZ(j, x, position.getY(j), z);
      uv.setX(j, distance[i] / total);
    }
  });
  const strip = new THREE.Mesh(geo, mat);
  strip.position.y = 8;
  disposers.push(map, mat, geo);
  return strip;
}

export async function cruiserStreet({ outside, cel, ramp, ink, loadModel, glowSprite, rich, coarse, r, disposers, hover, sky = duskSky(), lit = windowGlow, basic = (o) => new THREE.MeshBasicMaterial(o) }) {
  const street = new THREE.Group();
  street.position.y = -hover;
  outside.add(street);
  outside.add(sky);
  disposers.push(sky.material, sky.geometry);
  const lawnMap = lawnTexture();
  const roadMap = asphaltTexture();
  const walkMap = concreteTexture();
  const grass = cel(0xffffff, { map: lawnMap });
  const tar = cel(0xffffff, { map: roadMap });
  const walk = cel(0xffffff, { map: walkMap });
  const line = cel(0xf2d14a);
  disposers.push(lawnMap, roadMap, walkMap, grass, tar, walk, line);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(STREET_WIDTH, LEN), grass);
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -LEN / 2 + STREET_BACK;
  street.add(ground);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(10, LEN), tar);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, ground.position.z);
  street.add(road);
  for (const sx of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(2.4, LEN), walk);
    sw.rotation.x = -Math.PI / 2;
    sw.position.set(sx * 6.4, 0.03, ground.position.z);
    street.add(sw);
  }
  const dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 2.4), line, 60);
  for (let i = 0; i < 60; i++) dashes.setMatrixAt(i, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.04, 40 - i * 7));
  street.add(dashes, horizonStrip(basic, disposers));

  const [houses, smiths, lamp] = await Promise.all([Promise.all(HOUSES.map(loadModel)), loadModel(SMITHS), loadModel(LAMP)]);
  // the paint: each part’s own texture, in the show’s flat light; the houses’ panes lit
  const made = new Map();
  const paint = (glow) => (m) => {
    const key = `${m.uuid}${glow}`;
    if (made.has(key)) return made.get(key);
    const map = m.map ?? null;
    if (map) map.anisotropy = 4;
    const t = cel(map ? 0xffffff : (m.color ?? new THREE.Color(0xffffff)), { map });
    t.gradientMap = ramp;
    if (glow) lit(t);
    made.set(key, t);
    disposers.push(t);
    return t;
  };

  // down both sides, their fronts to the road: a house a lot, the Smiths’
  // in the first on your left
  const ROWS = coarse ? 10 : 16;
  const kinds = houses.filter(Boolean).map(parts);
  const lots = kinds.map(() => []);
  const trees = [];
  const lamps = [];
  for (let i = 0; i < ROWS; i++) {
    for (const sx of [-1, 1]) {
      const z = 30 - i * SPACING + (sx > 0 ? 6 : 0);
      const turn = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      const smithsLot = smiths && sx < 0 && Math.abs(z - SMITHS_AT) < SPACING / 2;
      if (kinds.length && !smithsLot) lots[Math.floor(r() * kinds.length)].push({ x: sx * (16.5 + r() * 1.5), z, turn, scale: LOT * (0.95 + r() * 0.12) });
      else r();
      if (r() < 0.7) trees.push({ x: sx * (10 + r() * 2), z: z - 6 - r() * 3, turn: r() * Math.PI * 2, scale: 5.2 + r() * 2 });
      if (i % 2 === 0) lamps.push({ x: sx * 5.4, z: z + 3, turn: sx > 0 ? Math.PI : 0, scale: 1.6 });
    }
  }
  const homes = new THREE.Group();
  street.add(homes);
  kinds.forEach((k, i) => lots[i].length && row(homes, k, lots[i], paint(true)));
  if (smiths) {
    const s = new THREE.Group();
    row(s, parts(smiths), [{ x: -17.5, z: SMITHS_AT, turn: Math.PI / 2, scale: LOT * 1.15 }], paint(true));
    homes.add(s);
  }
  const verge = new THREE.Group();
  street.add(verge);
  // the trees, each shape one draw, in turn along the street; their two
  // greens and bark painted on them, in the same flat light
  const leaves = cel(0xffffff, { vertexColors: true });
  leaves.gradientMap = ramp;
  disposers.push(leaves);
  for (let k = 0; k < TREE_KINDS; k++) {
    const here = trees.filter((_, i) => i % TREE_KINDS === k);
    if (here.length) row(verge, [{ g: streetTree(k), m: null }], here, () => leaves);
  }
  // (the lamps unlined: a post that thin is mostly line, and nine thousand
  // triangles a lamp is enough to draw once)
  const posts = new THREE.Group();
  street.add(posts);
  if (lamp) row(posts, parts(lamp), lamps, paint(false));

  // the evening coming on: each lamp’s bulb aglow and a pool of its light on
  // the ground (one draw for every pool), warm against the blue of the dusk
  const poolMap = poolTexture();
  const poolMat = basic({ map: poolMap, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  disposers.push(poolMap, poolMat);
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), poolMat, lamps.length);
  const m4 = new THREE.Matrix4();
  lamps.forEach((l, i) => {
    const sx = Math.sign(l.x);
    pools.setMatrixAt(i, m4.makeRotationX(-Math.PI / 2).scale(new THREE.Vector3(7.5, 6.5, 1)).setPosition(l.x - sx * 1.3, 0.06, l.z));
    const g = glowSprite('#ffda98', 2.35, 0.67);
    g.position.set(l.x - sx * 0.4, 6.0, l.z);
    verge.add(g);
  });
  pools.renderOrder = 1;
  street.add(pools);

  // a line round the houses and trees, a little heavier for the distance
  if (rich) disposers.push(ink(homes, 0.02), ink(verge, 0.02));

  // dusk: a violet sky over, the ground in plum shadow, the low sun ahead
  // at the end of the road catching the houses’ ends
  const hemi = new THREE.HemisphereLight(0xc9b8ff, 0x3a2c48, 1.65);
  const sun = new THREE.DirectionalLight(0xffb27a, 2.03);
  sun.position.set(14, 18, -60);
  outside.add(hemi, sun);

  return {
    street,
    sky,
    lights: [hemi, sun],
    // (hidden in the flume: none of it is seen through the goo)
    show(on) {
      street.visible = sky.visible = on;
    },
  };
}
