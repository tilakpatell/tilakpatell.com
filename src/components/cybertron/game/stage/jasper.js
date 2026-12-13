// The desert outside Jasper, Nevada, drawn the way Transformers: Prime has
// it: red-rock mesas and buttes standing out of the sand, cut by gullies
// and stepping back in ledges (stage/desert.js), more of them beyond where
// you can go, out to the haze; rocks fallen at their feet and sagebrush in
// drifts across the flats; the road running east to west through it with
// its lines, a line of poles beside it, its signs and a hoarding; the edge
// of town to the east, its roofs with what roofs have; the Decepticons'
// energon mine dug into a canyon, their rig over the pit and the crystals
// glowing blue out of the rock; the ground bridge's green vortex by the
// road; Soundwave on the rocks over the mine, his head following you; and
// Predaking (his wings beating, then gliding) and Dreadwing going over now
// and then.
//
// buildStage(area, { renderer, tier }) → Promise<{ group, lamps, update(t, dt, camera, sim), dispose }>
//   (lamps: the mine's point light as numbers, out of the scene; ../scene.js's
//   fixed set takes it up each frame)

import * as THREE from 'three';
import { createLibrary } from '../../../../lib/cc0';
import { makeFigure, makeThing } from '../bots';
import { collapse, flyer, watcher } from './living';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { drum, hash, makeSky, makeStrips, merged, platedMaterial, slab, tube } from './common';
import { bushGeometry, mesa, poleLine, rockGeometry, scatter, wash } from './desert';
import { makePools } from './dress';
import { sharpen } from '../../../../lib/three/textures';

const VORTEX = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vec2 q = vUv * 2.0 - 1.0;
    float r = length(q);
    float a = atan(q.y, q.x);
    float spiral = sin(a * 3.0 + log(r + 0.02) * 9.0 - uTime * 5.0);
    vec3 col = vec3(0.36, 1.0, 0.6) * (0.6 + 0.4 * spiral) * (1.2 + 2.4 * smoothstep(0.9, 0.0, r)) + vec3(1.0) * pow(smoothstep(0.5, 0.0, r), 3.0) * 2.0;
    float alpha = smoothstep(1.0, 0.92, r);
    gl_FragColor = vec4(col * alpha, alpha);
  }`;

// The road's signs and the hoarding, painted once on a canvas. → the
// texture, and the rectangle (in uv) each is in
function signs() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const out = {};
  const plate = (name, x, y, w, h, fill, edge, draw) => {
    g.fillStyle = fill;
    g.fillRect(x, y, w, h);
    g.strokeStyle = edge;
    g.lineWidth = 6;
    g.strokeRect(x + 7, y + 7, w - 14, h - 14);
    g.fillStyle = edge;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    draw(x + w / 2, y + h / 2);
    out[name] = { u0: x / 512, u1: (x + w) / 512, v0: 1 - (y + h) / 512, v1: 1 - y / 512, aspect: w / h };
  };
  plate('town', 0, 0, 512, 160, '#1f6b46', '#f2f0e6', (x, y) => {
    g.font = '700 84px "Helvetica Neue", Arial, sans-serif';
    g.fillText('JASPER   5', x, y + 4);
  });
  plate('limit', 0, 160, 160, 200, '#f2f0e6', '#16140f', (x, y) => {
    g.font = '700 30px "Helvetica Neue", Arial, sans-serif';
    g.fillText('SPEED', x, y - 62);
    g.fillText('LIMIT', x, y - 30);
    g.font = '700 92px "Helvetica Neue", Arial, sans-serif';
    g.fillText('55', x, y + 38);
  });
  plate('hoarding', 160, 160, 352, 200, '#e9dcb8', '#8a2f1c', (x, y) => {
    g.font = '700 54px Georgia, serif';
    g.fillText('GAS · FOOD', x, y - 34);
    g.font = '400 34px Georgia, serif';
    g.fillText('Jasper, next right', x, y + 36);
  });
  const tex = new THREE.CanvasTexture(c);
  sharpen(tex);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, rect: (name) => out[name] };
}

// a painted board w wide at (x, y, z), facing along -x (toward who drives east)
function board(rect, x, y, z, w) {
  const g = new THREE.PlaneGeometry(w, w / rect.aspect);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, rect.u0 + uv.getX(i) * (rect.u1 - rect.u0), rect.v0 + uv.getY(i) * (rect.v1 - rect.v0));
  g.rotateY(-Math.PI / 2);
  g.translate(x, y, z);
  return g;
}

// every mesh of a model drawn `places.length` times in one draw each
// (places: Matrix4 from the model's own space to where each copy stands)
function instanced(model, places, tune) {
  const group = new THREE.Group();
  model.updateMatrixWorld(true);
  const root = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const m = new THREE.Matrix4();
  model.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const mat = tune ? tune(o.material) : o.material;
    const inst = new THREE.InstancedMesh(o.geometry, mat, places.length);
    const local = new THREE.Matrix4().multiplyMatrices(root, o.matrixWorld);
    places.forEach((p, k) => inst.setMatrixAt(k, m.multiplyMatrices(p, local)));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  });
  return group;
}

export async function buildStage(area, { renderer, tier = 'high' } = {}) {
  const S = area.stage;
  const B = area.bounds;
  const look = area.look;
  const group = new THREE.Group();
  const own = [];
  const keep = (x) => (own.push(x), x);
  const small = tier === 'low';

  // the sky and the sun
  const sky = makeSky('desert', { sun: look.sun.dir });
  group.add(sky);
  group.add(new THREE.HemisphereLight('#bcd4ff', '#a07850', 1.1));
  const sun = new THREE.DirectionalLight(look.sun.color, look.sun.intensity);
  sun.position.set(...look.sun.dir.map((v) => v * 600));
  sun.target.position.set(0, 0, 0);
  group.add(sun, sun.target);
  if (tier === 'high') {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -160;
    sc.right = sc.top = 160;
    sc.far = 1600;
    sun.shadow.normalBias = 0.6;
  }

  // the ground, the rock and the road, from the CC0 scans where they load
  const lib = createLibrary(renderer);
  const [sand, rock, asphalt] = await Promise.all([lib.load('desert-ground'), lib.load('mesa-rock'), lib.load('asphalt-desert')]);
  // the sand, washed darker and paler in slow patches so the scan's tiles
  // don't march to the horizon
  const groundMat = keep(sand ? lib.material(sand, { repeat: [160, 160], vertexColors: true }) : platedMaterial({ base: '#b27c4e', alt: '#bd885a', windows: 0, panel: [30, 30], metalness: 0, roughness: 0.95 }));
  const groundGeo = new THREE.PlaneGeometry(B.maxX * 2 + 2800, B.maxZ * 2 + 2800, small ? 24 : 48, small ? 24 : 48);
  groundGeo.rotateX(-Math.PI / 2);
  {
    const p = groundGeo.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const w = wash(x, z);
      // (one plain number where the plated fallback reads the red as its seed)
      const k = sand ? 0.84 + 0.22 * w : 0.3;
      col.set(sand ? [k, k * (0.96 + 0.04 * w), k * (0.9 + 0.08 * w)] : [k, k, k], i * 3);
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const ground = new THREE.Mesh(keep(groundGeo), groundMat);
  ground.receiveShadow = true;
  group.add(ground);
  // the rock: the mesas you can walk round, the mine's horseshoe, and more
  // beyond the edge of the map, out to the haze
  const rockMat = keep(rock ? lib.material(rock, { repeat: [1, 1], vertexColors: true }) : platedMaterial({ base: '#9a5a36', alt: '#ad6a40', windows: 0, panel: [14, 6], metalness: 0, roughness: 0.95 }));
  const segs = small ? 18 : 28;
  const stones = area.solids.filter((s) => s.kind === 'circle');
  const beyond = [];
  for (let k = 0; beyond.length < (small ? 9 : 16) && k < 80; k++) {
    const a = hash(k * 3.3 + 0.7) * Math.PI * 2;
    const d = 780 + hash(k * 5.1) * 520;
    const m = { x: Math.cos(a) * d, z: Math.sin(a) * d, r: 60 + hash(k * 7.7) * 110, top: 70 + hash(k * 2.9) * 150 };
    // (none standing in the road's way to the horizon, none in another)
    if (Math.abs(m.z) < m.r + 70 || beyond.some((o) => Math.hypot(o.x - m.x, o.z - m.z) < o.r + m.r + 20)) continue;
    beyond.push(m);
  }
  const rocks = new THREE.Mesh(keep(merged([...stones, ...beyond].map((s, i) => mesa(s, (i * 0.137) % 1, { segs })))), rockMat);
  rocks.castShadow = tier === 'high';
  rocks.receiveShadow = true;
  group.add(rocks);
  // what lies about: rocks at the mesas' feet, sagebrush on the flats
  const lying = scatter(area, { rocks: small ? 90 : 240, bushes: small ? 120 : 340, keep: [[S.portal.x, S.portal.z, 16], [S.pod.x, S.pod.z, 18], [S.mine.x, S.mine.z, 46]] });
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  const strew = (list, geo, mat, shade) => {
    const mesh = new THREE.InstancedMesh(keep(geo), keep(mat), list.length);
    list.forEach(([x, z, size, turn], k) => {
      mesh.setMatrixAt(k, m4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, turn), new THREE.Vector3(size * (0.8 + 0.5 * hash(k * 1.7)), size * (0.6 + 0.6 * hash(k * 2.3)), size)));
      mesh.setColorAt(k, shade(tint, hash(k * 4.1)));
    });
    mesh.frustumCulled = false; // (they lie all over the map: one box would be the whole of it)
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  strew(lying.rocks, rockGeometry(), rock ? lib.material(rock, { repeat: [0.05, 0.05] }) : new THREE.MeshStandardMaterial({ color: '#9a5a36', roughness: 0.95 }), (c, h) => c.setScalar(0.72 + 0.4 * h));
  strew(lying.bushes, bushGeometry(), new THREE.MeshStandardMaterial({ color: '#7d8262', roughness: 1, vertexColors: true }), (c, h) => c.setRGB(0.7 + 0.35 * h, 0.72 + 0.3 * h, 0.62 + 0.3 * h));
  // the town's buildings, and what their roofs have: a parapet, a unit or
  // two, a tank on the tallest
  const townMat = keep(platedMaterial({ lights: 'panes', base: '#c9b49a', alt: '#b8a288', trim: '#8a7862', windows: 0.7, cool: '#6d8aa6', panel: [3, 3], metalness: 0, roughness: 0.85 }));
  const boxes = area.solids.filter((s) => s.kind === 'box');
  const townParts = boxes.map((s, i) => slab(s.x, s.z, s.hw, s.hd, 0, s.top, s.yaw ?? 0, i / 5));
  const tallest = boxes.reduce((a, b2) => (b2.top > (a?.top ?? 0) ? b2 : a), null);
  for (const [i, s] of boxes.entries()) {
    for (const [dx, dz, hw, hd] of [[0, -s.hd + 0.2, s.hw, 0.2], [0, s.hd - 0.2, s.hw, 0.2], [-s.hw + 0.2, 0, 0.2, s.hd], [s.hw - 0.2, 0, 0.2, s.hd]]) townParts.push(slab(s.x + dx, s.z + dz, hw, hd, s.top, s.top + 0.7, 0, i / 5 + 0.05));
    townParts.push(slab(s.x - s.hw * 0.4, s.z + s.hd * 0.3, 1.1, 0.8, s.top, s.top + 1.3, 0.3, 0.9));
    if (s === tallest) townParts.push(drum(s.x + 1, s.z - 1, 2.6, 2.6, s.top + 2.2, s.top + 6.4, 14, 0.7), ...[[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]].map(([dx, dz]) => tube([s.x + 1 + dx, s.top, s.z - 1 + dz], [s.x + 1 + dx, s.top + 2.2, s.z - 1 + dz], 0.14, 5, 0.3)));
  }
  const town = new THREE.Mesh(keep(merged(townParts)), townMat);
  group.add(town);
  // the road, with its lines
  const roadMat = keep(asphalt ? lib.material(asphalt, { repeat: [120, 2] }) : new THREE.MeshStandardMaterial({ color: '#3a3836', roughness: 0.9 }));
  const road = new THREE.Mesh(keep(new THREE.PlaneGeometry(B.maxX * 2 + 2800, S.road.half * 2)), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.04;
  road.receiveShadow = true;
  group.add(road);
  const dashes = [];
  for (let x = B.minX - 600; x < B.maxX + 600; x += 14) dashes.push([x, -0.3, x + 7, -0.3, 0.06, 0.35, 0.01]);
  const lines = makeStrips(dashes, '#e8c43a', 0.9);
  group.add(lines);
  keep(lines.geometry);
  keep(lines.material);
  const edges = makeStrips(
    [-1, 1].map((sz) => [B.minX - 1400, sz * (S.road.half - 1.2), B.maxX + 1400, sz * (S.road.half - 1.2), 0.06, 0.3, 0.01]),
    '#e6e2d6',
    0.85,
  );
  group.add(edges);
  keep(edges.geometry);
  keep(edges.material);
  // beside the road: a line of poles on its north side, the signs' posts,
  // the hoarding's legs, all one draw; the boards themselves another
  const SZ = S.road.half + 7;
  const steel = poleLine({ z: -SZ, x0: B.minX - 240, x1: B.maxX + 240, step: 60, wires: !small });
  const P = signs();
  const boards = [];
  const signAt = (name, x, z, w, y) => {
    const r = P.rect(name);
    boards.push(board(r, x, y, z, w));
    const h = w / r.aspect;
    steel.push(slab(x + 0.06, z, 0.04, w / 2 + 0.05, y - h / 2 - 0.05, y + h / 2 + 0.05, 0, 0.2));
    for (const dz of w > 5 ? [-w * 0.32, w * 0.32] : [0]) steel.push(tube([x + 0.14, 0, z + dz], [x + 0.14, y - h / 2, z + dz], w > 5 ? 0.2 : 0.09, 5, 0.16));
  };
  signAt('town', -330, SZ - 1, 5.2, 4.4);
  signAt('limit', -250, SZ - 2.5, 1.5, 3.2);
  signAt('limit', 120, SZ - 2.5, 1.5, 3.2);
  signAt('hoarding', 60, -SZ - 16, 15, 9.5);
  const steelMat = keep(platedMaterial({ base: '#4a4640', alt: '#55504a', trim: '#6a645c', windows: 0, panel: [2, 2], metalness: 0.3, roughness: 0.8 }));
  group.add(new THREE.Mesh(keep(merged(steel)), steelMat));
  const boardMesh = new THREE.Mesh(keep(mergeGeometries(boards)), keep(new THREE.MeshStandardMaterial({ map: keep(P.tex), roughness: 0.8, metalness: 0 })));
  boards.forEach((g) => g.dispose());
  group.add(boardMesh);

  // the mine: energon crystals glowing out of the canyon's floor, every
  // one of the fourteen in the same few draws
  const crystals = new THREE.Group();
  group.add(crystals);
  makeThing('energon').then((e) => {
    const places = Array.from({ length: 14 }, (_, k) => {
      const a = (k / 14) * Math.PI * 2;
      const r = 20 + (k % 3) * 14;
      return new THREE.Matrix4().compose(new THREE.Vector3(S.mine.x + Math.cos(a) * r, 0, S.mine.z + Math.sin(a) * r), new THREE.Quaternion().setFromAxisAngle(up, a * 3), new THREE.Vector3().setScalar(1.4 + (k % 4) * 0.5));
    });
    const glow = new Map();
    crystals.add(
      instanced(e, places, (mat) => {
        if (!glow.has(mat)) {
          const c = mat.clone();
          c.emissive = new THREE.Color('#3fd2ff');
          c.emissiveIntensity = 1.2;
          own.push(c);
          glow.set(mat, c);
        }
        return glow.get(mat);
      }),
    );
  });
  // (decay 2, as light falls off: as bright 12 m off as the 3000 at 1.5 it
  // was, × 12^0.5)
  const MINE_LIGHT = 10400;
  const mineGlow = new THREE.PointLight('#3fd2ff', MINE_LIGHT, 120, 2);
  mineGlow.position.set(S.mine.x, 12, S.mine.z);
  // the Decepticons' rig over the pit: a tower on four legs, the boom
  // across it, the drill down its middle, lit violet
  const M = S.mine;
  const rigParts = [slab(M.x, M.z, 3, 3, 9, 26, 0, 0.2), slab(M.x, M.z, 12, 2, 24, 27, 0.5, 0.2), drum(M.x, M.z, 1.1, 0.25, 0, 9, 8, 0.24), slab(M.x, M.z, 4.2, 4.2, 8.2, 9.2, 0, 0.26)];
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) rigParts.push(tube([M.x + dx * 7, 0, M.z + dz * 7], [M.x + dx * 2.6, 12, M.z + dz * 2.6], 0.5, 6, 0.22));
  const rig = new THREE.Mesh(keep(merged(rigParts)), keep(platedMaterial({ base: '#2a2630', alt: '#3a3046', trim: '#7b2fb0', windows: 0.2, warm: '#b06bff', cool: '#b06bff', panel: [3, 3] })));
  group.add(rig);
  const rigLights = makeStrips(
    [
      ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dz]) => [M.x + dx * 3.05, M.z + dz * 3.05, M.x + dx * 3.05 + 0.01, M.z + dz * 3.05, 10, 0.3, 15]),
      [M.x - Math.sin(0.5) * 12, M.z - Math.cos(0.5) * 12, M.x + Math.sin(0.5) * 12, M.z + Math.cos(0.5) * 12, 23.6, 0.5, 0.3],
    ],
    '#b06bff',
    1.8,
  );
  group.add(rigLights);
  keep(rigLights.geometry);
  keep(rigLights.material);
  // light on the sand: the crystals', the bridge's, and the scorch where the pod came down
  const light = makePools([
    [M.x, M.z, 46, '#3fd2ff', 0.22],
    [S.portal.x - 8, S.portal.z, 22, '#5dff9a', 0.2],
  ]);
  const burnt = makePools([[S.pod.x, S.pod.z, 22, '#1c120c', 0.7]], { dark: true });
  group.add(burnt.mesh, light.mesh);

  // the ground bridge by the road
  const vu = { uTime: { value: 0 } };
  const portal = new THREE.Mesh(keep(new THREE.CircleGeometry(11, 64)), keep(new THREE.ShaderMaterial({ uniforms: vu, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: VORTEX, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
  portal.position.set(S.portal.x - 8, 11, S.portal.z);
  portal.rotation.y = Math.PI / 2;
  group.add(portal);

  // where the pod came down: a scorched crater
  const crater = new THREE.Mesh(keep(new THREE.RingGeometry(4, 16, 32)), keep(new THREE.MeshStandardMaterial({ color: '#3a2a20', roughness: 1, transparent: true, opacity: 0.8 })));
  crater.rotation.x = -Math.PI / 2;
  crater.position.set(S.pod.x, 0.05, S.pod.z);
  group.add(crater);

  // Soundwave, on top of the rocks over the mine, watching whoever comes
  let soundwave = null;
  let watch = null;
  const perch = S.watcher && area.solids.filter((s) => s.tag === 'rock').sort((a, b) => Math.hypot(a.x - S.watcher.near.x, a.z - S.watcher.near.z) - Math.hypot(b.x - S.watcher.near.x, b.z - S.watcher.near.z))[0];
  if (perch)
    makeFigure(S.watcher.kind, { seed: 11 }).then((f) => {
      soundwave = f;
      f.group.position.set(perch.x, perch.top, perch.z);
      f.group.rotation.y = Math.atan2(0 - perch.x, 0 - perch.z);
      f.play('idle');
      group.add(f.group);
      watch = watcher(f, { seed: 2 });
    });

  // what flies over: Predaking, and Dreadwing
  const flyers = [];
  const joined = [];
  for (const [i, kind] of S.flyovers.entries())
    makeThing(kind).then((m) => {
      // (a rigged one, Predaking, flies on its bones; a jet as it is. Each
      // came in pieces, a draw apiece: drawn here in a few)
      joined.push(collapse(m));
      flyers.push({ m, i, fly: flyer(m, { seed: i + 1 }) });
      group.add(m);
    });

  return {
    group,
    lamps: [mineGlow],
    floor: [ground, road], // what the area's light is baked on (lib/three/groundwork)
    update(t, dt = 1 / 60, camera, sim = null) {
      sky.userData.uniforms.uTime.value = t;
      vu.uTime.value = t;
      for (const { m, i, fly } of flyers) {
        const a = t * (0.05 + i * 0.03) + i * 2;
        m.position.set(Math.cos(a) * (500 - i * 120), 160 + i * 60, Math.sin(a) * (500 - i * 120));
        m.rotation.set(0, -a, -0.3);
        m.position.y += fly(t).lift;
      }
      mineGlow.intensity = MINE_LIGHT * (0.87 + 0.17 * Math.sin(t * 2.3));
      watch?.(t, dt, sim);
    },
    dispose() {
      for (const x of own) x.dispose?.();
      light.dispose();
      burnt.dispose();
      for (const c of joined) c.dispose();
      soundwave?.dispose();
      lib.dispose();
    },
  };
}
