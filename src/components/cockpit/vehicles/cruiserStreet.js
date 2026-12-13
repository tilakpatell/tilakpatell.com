// The street under Rick’s cruiser at dusk, as the show paints one: the
// Smiths’ house beside you and their neighbours’ down both sides (Meshy’s,
// drawn for the show’s suburbs: public/models/c137/rm/suburb-*.glb), oaks
// on the verges and lamps along the kerbs, under a sky in flat bands from
// peach to indigo. The evening comes on: the windows lit warm, each lamp a
// pool of light on the pavement and the road in two flat steps (the show
// paints light as a shape, not a falloff), and the low sun ahead catching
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

const KENNEY = '/games/kenney';
const RM = '/models/c137/rm';
const HOUSES = ['suburb-colonial', 'suburb-ranch', 'suburb-split'].map((n) => `${RM}/${n}.glb`);
const SMITHS = '/models/c137/smith-house.glb';
const OAK = `${KENNEY}/oak.glb`;
const LAMP = '/games/models/street-lamp.glb';
export const STREET_FILES = [...HOUSES, SMITHS, OAK];

const LEN = 420;
const SPACING = 15;
const LOT = 6.6; // a house’s scale: its lawn about thirteen metres along the street
const SMITHS_AT = -10; // the Smiths’, on your left as you hover

// a dusk sky in a few flat bands, as the show paints one, with the first stars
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
        // horizon peach, rose, violet, deep indigo: stepped, not smooth
        vec3 c = vec3(0.98, 0.72, 0.52);
        c = mix(c, vec3(0.93, 0.52, 0.55), step(0.04, h));
        c = mix(c, vec3(0.62, 0.38, 0.62), step(0.12, h));
        c = mix(c, vec3(0.32, 0.24, 0.52), step(0.24, h));
        c = mix(c, vec3(0.14, 0.12, 0.33), step(0.42, h));
        // the glow where the sun went down, at the end of the road
        c += vec3(0.25, 0.12, 0.02) * smoothstep(0.6, 1.0, -vDir.z) * smoothstep(0.3, 0.0, h);
        // stars, up high
        vec3 g = floor(vDir * 260.0);
        float s = step(0.997, hash(g)) * smoothstep(0.18, 0.5, h);
        c += vec3(s);
        gl_FragColor = vec4(c, 1.0);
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
        totalEmissiveRadiance += vec3(1.0, 0.72, 0.34) * pane * 0.95;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.86, 0.55), pane * 0.6);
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

// a lamp’s light on the ground, in two flat steps
function poolTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.32)';
  g.beginPath();
  g.arc(64, 64, 62, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.beginPath();
  g.arc(64, 64, 34, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function cruiserStreet({ outside, cel, ramp, ink, loadModel, glowSprite, rich, coarse, r, disposers, hover, sky = duskSky(), lit = windowGlow, basic = (o) => new THREE.MeshBasicMaterial(o) }) {
  const street = new THREE.Group();
  street.position.y = -hover;
  outside.add(street);
  outside.add(sky);
  disposers.push(sky.material, sky.geometry);
  const grass = cel(0x5f9c55);
  const tar = cel(0x4f5260);
  const walk = cel(0xc2b9b0);
  const line = cel(0xf2d14a);
  disposers.push(grass, tar, walk, line);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, LEN), grass);
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -LEN / 2 + 60;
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
  street.add(dashes);

  const [houses, smiths, oak, lamp] = await Promise.all([Promise.all(HOUSES.map(loadModel)), loadModel(SMITHS), loadModel(OAK), loadModel(LAMP)]);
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
      if (r() < 0.7) trees.push({ x: sx * (10 + r() * 2), z: z - 6 - r() * 3, turn: r() * Math.PI * 2, scale: 6 + r() * 2.5 });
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
  if (oak) row(verge, parts(oak), trees, paint(false));
  // (the lamps unlined: a post that thin is mostly line, and nine thousand
  // triangles a lamp is enough to draw once)
  const posts = new THREE.Group();
  street.add(posts);
  if (lamp) row(posts, parts(lamp), lamps, paint(false));

  // the evening coming on: each lamp’s bulb aglow and a pool of its light on
  // the ground (one draw for every pool), warm against the blue of the dusk
  const poolMap = poolTexture();
  const poolMat = basic({ map: poolMap, color: 0xffd08a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  disposers.push(poolMap, poolMat);
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), poolMat, lamps.length);
  const m4 = new THREE.Matrix4();
  lamps.forEach((l, i) => {
    const sx = Math.sign(l.x);
    pools.setMatrixAt(i, m4.makeRotationX(-Math.PI / 2).scale(new THREE.Vector3(7.5, 6.5, 1)).setPosition(l.x - sx * 1.3, 0.06, l.z));
    const g = glowSprite('#ffe0a0', 2.6, 0.75);
    g.position.set(l.x - sx * 0.4, 6.0, l.z);
    verge.add(g);
  });
  pools.renderOrder = 1;
  street.add(pools);

  // a line round the houses and trees, a little heavier for the distance
  if (rich) disposers.push(ink(homes, 0.02), ink(verge, 0.02));

  // dusk: a violet sky over, the ground in plum shadow, the low sun ahead
  // at the end of the road catching the houses’ ends
  const hemi = new THREE.HemisphereLight(0xc9b8ff, 0x3a2c48, 1.75);
  const sun = new THREE.DirectionalLight(0xffb27a, 2.1);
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
