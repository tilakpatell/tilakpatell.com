// The boats across the Black Lake (the design’s §4.2, beat two): Hagrid
// alone in the lead, his lantern the brightest thing on the water, and the
// first-years four to a boat behind him in a loose double file, each boat
// with a lantern on a pole at its bow and its light lying on the water as a
// long broken streak toward whoever is looking. Clinker boats: the strakes
// lapped, a stem post, three thwarts, the oars shipped (nobody rows: the
// boats know the way). They glide on the arrival’s spline (shots.js’s
// route), each on its own slow rock and heave.
//
//   hullGeometry({ len, beam, depth, strakes }) → { outer, inner } geometries, the bow to −z, the keel at y 0
//   createFlotilla({ rt, kit, tier, route, water }) → { group, crowd, hagrid, lights,
//     place(lead, t, camera), set({ visible }), dispose() }
//     place(lead, t): the lead boat `lead` metres along the route at `t` seconds; the rest follow

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, cameraPosition, diffuseColor, distance, dot, float, fract, length, materialEmissive, mix, normalView, positionViewDirection, positionWorld, smoothstep, uniform, uv, vec3 } from 'three/tsl';
import { BOAT_COUNT, BOW_THWART_Z, LAUNCH, boatPosition } from './formation';
import { arrivalSurface } from './woodAndStone';
import { createCrowd } from '../../cast/crowd';
import { CROWD, figure } from '../../cast/figures';

// a clinker hull by its rings, stern (+z) to bow (−z): its half-width, its
// sheer rising to the bow, the strakes each lapped a little over the next
export function hullGeometry({ len = 4.3, beam = 1.4, depth = 0.6, strakes = 5, U = 30, inset = 0 } = {}) {
  const V = strakes * 4;
  const pos = [];
  const idx = [];
  const lerp = (a, b, k) => a + (b - a) * k;
  for (let i = 0; i <= U; i++) {
    const u = i / U; // 0 the stern, 1 the bow
    const z = (0.5 - u) * len;
    // (clamped: at the bow the cosine comes out a hair under nothing, and a power of that is NaN)
    const shape = u < 0.42 ? lerp(0.66, 1, Math.sin((u / 0.42) * (Math.PI / 2))) : Math.max(0, Math.cos(Math.min(1, (u - 0.42) / 0.58) * (Math.PI / 2))) ** 0.85;
    const w = Math.max(0.004, (beam / 2) * shape - inset);
    const sheer = depth + 0.16 * Math.max(0, (u - 0.55) / 0.45) ** 2 + 0.05 * Math.max(0, (0.25 - u) / 0.25) ** 2;
    const rocker = 0.1 * Math.max(0, (u - 0.6) / 0.4) ** 2 + 0.04 * Math.max(0, (0.2 - u) / 0.2) ** 2;
    const bottom = rocker + inset * 0.8;
    const top = sheer - inset * 0.2;
    for (let j = 0; j <= V; j++) {
      const v = j / V;
      const a = (v - 0.5) * Math.PI; // −π/2 one gunwale, 0 the keel, π/2 the other
      const side = Math.abs(v - 0.5) * 2; // 0 at the keel, 1 at the gunwale
      // (each strake stands a little proud at its lower edge: the lap)
      const lap = inset ? 0 : 0.018 * (1 - ((side * strakes) % 1)) * Math.min(1, side * 4);
      const x = Math.sin(a) * (w + lap * shape);
      const y = bottom + (top - bottom) * (1 - Math.cos(a)) ** 0.75 / 1;
      pos.push(x, Math.min(y, top), z);
    }
  }
  for (let i = 0; i < U; i++)
    for (let j = 0; j < V; j++) {
      const a = i * (V + 1) + j;
      const b = a + V + 1;
      if (inset) idx.push(a, a + 1, b, b, a + 1, b + 1);
      else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// the stern’s flat transom: the hull’s last ring closed
function transomGeometry(len, beam, depth) {
  const w = (beam / 2) * 0.66;
  const s = new THREE.Shape();
  const N = 12;
  for (let j = 0; j <= N; j++) {
    const a = (j / N - 0.5) * Math.PI;
    const y = 0.04 + (depth + 0.05 - 0.04) * (1 - Math.cos(a)) ** 0.75;
    if (j === 0) s.moveTo(Math.sin(a) * w, Math.min(y, depth + 0.05));
    else s.lineTo(Math.sin(a) * w, Math.min(y, depth + 0.05));
  }
  s.closePath();
  return new THREE.ShapeGeometry(s).translate(0, 0, len / 2);
}

const HANG = 0.24; // m: the lantern hangs this far out ahead of its pole, off the arm
// the jetty's light on Hagrid's back at the push off: metres astern of the lead boat, metres up, its power
const ASTERN = [3.0, 2.6, 11];
// (on mid there is no second light to lend: his coat takes a warm lift of its own over the same stretch, as
// much as that light gives a surface facing it, a little more at his edges, where the jetty’s light would catch)
const LIFT = 0.32;
const CREW = [
  [-0.32, 0.85],
  [0.32, 0.85],
  [-0.3, -0.05],
  [0.3, -0.05],
];

export function createFlotilla({ rt = null, kit, tier = 'high', route, water = 0, lampCrest = null }) {
  const group = new THREE.Group();
  group.name = 'arrival:flotilla';
  const LEN = 4.3;
  const BEAM = 1.4;
  const DEPTH = 0.6;
  // one boat’s static parts, merged into the kit in the boat’s own frame and
  // then instanced: the hull, the inside, the thwarts, the stem, the pole
  const surfaceMaps = new Map();
  const parts = createParts(kit, { LEN, BEAM, DEPTH }, surfaceMaps);
  const n = BOAT_COUNT;
  const hulls = parts.map(({ geometry, material }) => {
    const m = new THREE.InstancedMesh(geometry, material, n);
    m.castShadow = false;
    m.receiveShadow = true;
    m.frustumCulled = false;
    group.add(m);
    return m;
  });
  // the lanterns: a warm glass box on each pole (instanced) and its flame as a soft card
  // (the glass: six panes widening upward, inside the cage the boat’s own parts hang off the pole’s arm)
  const glassGeo = new THREE.CylinderGeometry(0.1, 0.07, 0.22, 6, 1, true);
  const glass = new MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide });
  glass.userData.noHouse = true;
  // (bright enough at a boat's length off to bloom as a light on the water; within arm's reach, where the
  // passenger's eye sits a metre behind its own boat's lantern, it is toned down to a warm glass the tone
  // mapper keeps its colour in: at its full brightness there it was a white patch a fifth of the frame)
  // (and seen that close it reads as glass round a flame: brightest at the flame's height in the middle of
  // each pane, darker toward the leading between the six, where a flat colour read as a card)
  const glassNear = smoothstep(1.2, 4, distance(positionWorld, cameraPosition));
  const gu = uv();
  const flameAt = smoothstep(0.45, 0.0, abs(gu.y.sub(0.42)));
  const leading = smoothstep(1.0, 0.72, abs(fract(gu.x.mul(6)).sub(0.5)).mul(2));
  const inPane = mix(float(0.14), float(0.8), flameAt).mul(mix(float(0.35), float(1), leading));
  glass.colorNode = vec3(1.0, 0.62, 0.3).mul(mix(inPane, float(3.2), glassNear));
  const lamps = new THREE.InstancedMesh(glassGeo, glass, n);
  lamps.frustumCulled = false;
  group.add(lamps);
  // (the halo is the lantern's glare, not its light: half a metre, a little more than the glass, and
  // the bloom does the rest; at 1.6 m it was a yellow disc on the dark lake)
  const haloSize = 0.5;
  const haloGeo = new THREE.PlaneGeometry(haloSize, haloSize);
  const uFlick = uniform(1);
  const halo = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  halo.userData.noHouse = true;
  const r = length(uv().sub(0.5)).mul(2);
  halo.colorNode = vec3(1.0, 0.58, 0.25).mul(smoothstep(1, 0, r).pow(2.6)).mul(0.55).mul(uFlick);
  // the streak each lantern lays on the water toward the eye: long, broken by the ripples
  const streakGeo = new THREE.PlaneGeometry(0.9, 14).rotateX(-Math.PI / 2).translate(0, 0, -7);
  const streak = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  streak.userData.noHouse = true;
  const p = uv();
  const across = abs(p.x.sub(0.5)).mul(2);
  // The quad shapes the light path toward the viewer. Its bright fragments
  // follow the crests of the lake at this world position.
  const broken = lampCrest ?? float(0.5);
  streak.colorNode = vec3(1.0, 0.55, 0.22).mul(smoothstep(1, 0.1, across).mul(smoothstep(0.0, 0.25, p.y)).mul(smoothstep(1.0, 0.75, p.y))).mul(mix(float(0.045), float(0.95), broken)).mul(0.7);
  const halos = [];
  const streaks = [];
  for (let i = 0; i < n; i++) {
    const h = new THREE.Mesh(haloGeo, halo);
    h.renderOrder = 7;
    const s = new THREE.Mesh(streakGeo, streak);
    s.renderOrder = 6;
    group.add(h, s);
    halos.push(h);
    streaks.push(s);
  }
  // three real lights: Hagrid’s, and two among the first-years’ boats (one on mid, none on low)
  const lights = [];
  const count = { low: 0, mid: 1, high: 3, ultra: 3 }[tier] ?? 2;
  for (let i = 0; i < count; i++) {
    const l = new THREE.PointLight(0xffa860, i === 0 ? 26 : 9, i === 0 ? 22 : 12, 1.8);
    l.userData.boat = [0, 2, 5][i];
    l.userData.power = l.intensity;
    lights.push(l);
    group.add(l);
  }

  // the first-years, four to a boat, sat on the thwarts and carried with them
  const spots = [];
  for (let b = 1; b < n; b++) for (const [x, z] of CREW) spots.push({ at: [0, 0, 0], yaw: 0, boat: b, seat: [x, z], tag: 'crew' });
  // (the school’s own bodies: the bakes are the hall’s too)
  const crowd = createCrowd({ rt, spots, bodies: CROWD, clips: { idle: 'sit.idle', cheer: 'sit.cheer' }, tier });
  group.add(crowd.group);
  // Hagrid, alone in the lead boat (it sits low under him)
  const hagrid = figure('hagrid', { rt, seed: 7 });
  hagrid.set({ base: 'sit.idle' });
  group.add(hagrid.group);
  const uBack = uniform(0);
  const rim = float(1).sub(abs(dot(normalView, positionViewDirection)));
  const lift = diffuseColor.rgb.mul(vec3(1.0, 0.64, 0.36)).mul(rim.mul(0.6).add(0.4)).mul(uBack);
  let lifted = count !== 1;
  // (his own lit materials, each his alone: the figure clones them, and the house look swaps each for its node
  // twin once he has come in, so the lift goes on the twins, the first time the boats are placed with them;
  // that is behind the black before the lake, where the shader it makes is made out of sight)
  const liftOn = () => {
    let waiting = false;
    hagrid.group.traverse((o) => {
      const m = o.isMesh ? o.material : null;
      if (!m || m.isMeshBasicNodeMaterial || m.userData.lift) return;
      if (!m.isNodeMaterial) {
        waiting = true;
        return;
      }
      m.emissiveNode = materialEmissive.add(lift);
      m.userData.lift = true;
      m.needsUpdate = true;
    });
    lifted = !waiting && hagrid.group.children.length > 0;
  };

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const viewDirection = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const big = new THREE.Vector3(1.25, 1.12, 1.18);
  const boats = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }));
  const hullMatrices = boats.map(() => new THREE.Matrix4());
  const lampsAt = boats.map(() => new THREE.Vector3());
  const crewAt = spots.map(() => ({ at: [0, 0, 0], yaw: 0 }));
  return {
    group,
    crowd,
    hagrid,
    lights,
    ready: Promise.all([crowd.ready, hagrid.ready]),
    place(lead, t, camera = null, dt = 0) {
      if (!lifted) liftOn();
      // At the passenger seat a lantern is within arm’s reach. Limit its
      // billboard to 18% of the short viewport edge, leaving the glass its real size.
      const projection = camera?.projectionMatrix.elements;
      const haloPerMetre = projection ? 0.36 / (haloSize * Math.max(projection[0], projection[5])) : 0;
      if (camera) camera.getWorldDirection(viewDirection);
      for (let b = 0; b < n; b++) {
        const { x, z, yaw } = boatPosition(route, lead, b);
        const ph = b * 1.37;
        const bo = boats[b];
        bo.x = x;
        bo.z = z;
        bo.y = water - 0.24 + Math.sin(t * 0.9 + ph) * 0.03;
        bo.yaw = yaw;
        bo.pitch = Math.sin(t * 0.63 + ph) * 0.018;
        bo.roll = Math.sin(t * 0.81 + ph + 1) * 0.035;
        e.set(bo.pitch, bo.yaw, bo.roll, 'YXZ');
        q.setFromEuler(e);
        v.set(x, bo.y, z);
        m4.compose(v, q, b === 0 ? big : one);
        for (const h of hulls) h.setMatrixAt(b, m4);
        hullMatrices[b].copy(m4);
        const lamp = lampsAt[b].set(0, DEPTH + 0.72, -(LEN * 0.42 + HANG)).applyMatrix4(m4);
        const { x: lx, y: ly, z: lz } = lamp;
        m4.compose(lamp, q, b === 0 ? big : one);
        lamps.setMatrixAt(b, m4);
        halos[b].position.set(lx, ly, lz);
        if (camera) {
          halos[b].quaternion.copy(camera.quaternion);
          const depth = v.copy(lamp).sub(camera.position).dot(viewDirection);
          halos[b].scale.setScalar(Math.min(1, Math.max(0, depth) * haloPerMetre));
        }
        // (the streak from under the lantern toward the eye, on the water)
        streaks[b].position.set(lx, water + 0.02, lz);
        if (camera) streaks[b].rotation.set(0, Math.atan2(lx - camera.position.x, lz - camera.position.z), 0);
      }
      for (const h of hulls) h.instanceMatrix.needsUpdate = true;
      lamps.instanceMatrix.needsUpdate = true;
      for (const l of lights) {
        const { x: lx, y: ly, z: lz } = lampsAt[l.userData.boat];
        l.position.set(lx, ly + 0.05, lz);
        l.intensity = l.userData.power * (0.86 + 0.1 * Math.sin(t * 8.3 + l.userData.boat) + 0.04 * Math.sin(t * 19 + l.userData.boat * 2));
      }
      // (at the push off the eye is on the jetty astern of Hagrid with his lantern beyond him, and his back
      // went black: the second boat's light, not yet wanted out on the water, stands in for the jetty's
      // lanterns behind him, up and astern, low and warm, and goes back to its boat as they gather way: it dims
      // where it stands, is moved while it is out, and comes up again at its boat, so its warmth never slides
      // off his back across the water)
      const stretch = 1 - Math.min(1, Math.max(0, (lead - LAUNCH - 8) / 10));
      const astern = lights[1] ? stretch : 0;
      uBack.value = lights.length === 1 ? LIFT * stretch * stretch * (3 - 2 * stretch) : 0;
      if (astern > 0) {
        const l = lights[1];
        if (astern > 0.5) {
          const h = boats[0];
          l.position.set(h.x + Math.sin(h.yaw) * ASTERN[0], h.y + ASTERN[1], h.z + Math.cos(h.yaw) * ASTERN[0]);
          l.intensity = ASTERN[2] * Math.min(1, (astern - 0.5) * 2.5);
        } else l.intensity *= Math.max(0, 1 - astern * 2) ** 2;
      }
      uFlick.value = 0.9 + 0.1 * Math.sin(t * 9.1);
      // Hagrid in the lead, a little aft of the middle, facing the bow
      const h = boats[0];
      hagrid.group.position.set(0, 0.3, 0.85).applyMatrix4(hullMatrices[0]);
      hagrid.group.rotation.set(h.pitch, h.yaw, h.roll, 'YXZ');
      hagrid.group.rotateY(Math.PI);
      hagrid.tick(dt);
      // Keep the hips on the same thwart through heave, pitch, roll and shot changes.
      for (let i = 0; i < spots.length; i++) {
        const { boat, seat } = spots[i];
        v.set(seat[0], DEPTH * 0.62 + 0.025, seat[1]).applyMatrix4(hullMatrices[boat]).toArray(crewAt[i].at);
        crewAt[i].yaw = boats[boat].yaw + Math.PI;
      }
      crowd.move(crewAt);
      crowd.step(dt, { camera });
    },
    set({ visible } = {}) {
      if (visible != null) group.visible = Boolean(visible);
    },
    dispose() {
      crowd.dispose();
      hagrid.dispose();
      for (const h of hulls) h.dispose?.();
      lamps.dispose?.();
      for (const g of [glassGeo, haloGeo, streakGeo]) g.dispose();
      for (const m of [glass, halo, streak]) m.dispose();
      for (const map of surfaceMaps.values()) map.dispose();
      for (const pt of parts) pt.geometry.dispose();
      group.removeFromParent();
    },
  };
}

// the boat’s parts, one geometry a material, in the boat’s own frame
function createParts(kit, { LEN, BEAM, DEPTH }, surfaceMaps) {
  const out = [];
  const outer = hullGeometry({ len: LEN, beam: BEAM, depth: DEPTH });
  const inner = hullGeometry({ len: LEN, beam: BEAM, depth: DEPTH, inset: 0.035 });
  const transom = transomGeometry(LEN, BEAM, DEPTH);
  const bits = [];
  // the thwarts, the stem post, the gunwale’s rubbing strake, the bow pole and its arm
  const box = (w, h, d, x, y, z, rx = 0) => bits.push(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z));
  for (const [z, w] of [
    [0.85, 1.12],
    [-0.05, 1.3],
    [BOW_THWART_Z, 1.0],
  ])
    box(w, 0.05, 0.24, 0, DEPTH * 0.62, z);
  box(0.07, 0.42, 0.09, 0, DEPTH + 0.12, -LEN / 2 + 0.02, -0.25);
  bits.push(new THREE.CylinderGeometry(0.025, 0.03, 1.1, 6).translate(0, DEPTH + 0.45, -LEN * 0.42));
  box(0.04, 0.04, 0.34, 0, DEPTH + 0.98, -LEN * 0.42 - 0.14);
  // the lantern’s cage hung off the arm’s end: a hook, a cap, six bars round the glass, a dish under it
  const lz = -LEN * 0.42 - HANG;
  bits.push(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 4).translate(0, DEPTH + 0.92, lz));
  bits.push(new THREE.ConeGeometry(0.14, 0.1, 6).translate(0, DEPTH + 0.88, lz));
  bits.push(new THREE.CylinderGeometry(0.085, 0.05, 0.035, 6).translate(0, DEPTH + 0.595, lz));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    bits.push(new THREE.CylinderGeometry(0.007, 0.007, 0.24, 4).translate(Math.cos(a) * 0.092, DEPTH + 0.72, lz + Math.sin(a) * 0.092));
  }
  // a painter coiled in the bows, and the rowlocks
  bits.push(new THREE.TorusGeometry(0.16, 0.025, 5, 12).rotateX(Math.PI / 2).translate(0, DEPTH * 0.5, -LEN * 0.3));
  bits.push(new THREE.TorusGeometry(0.11, 0.025, 5, 12).rotateX(Math.PI / 2).translate(0.02, DEPTH * 0.5 + 0.04, -LEN * 0.3));
  for (const x of [-1, 1]) bits.push(new THREE.TorusGeometry(0.05, 0.012, 4, 8, Math.PI).translate(x * (BEAM / 2 - 0.09), DEPTH + 0.02, 0.1).rotateY(0));
  // two oars shipped along the thwarts
  for (const x of [-0.42, 0.42]) bits.push(new THREE.CylinderGeometry(0.022, 0.022, 2.6, 5).rotateX(Math.PI / 2).translate(x, DEPTH * 0.66, 0.1));
  const clean = (g) => {
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    return g.index ? g.toNonIndexed() : g;
  };
  const merge = (geos) => {
    const list = geos.map(clean);
    const total = list.reduce((a, g) => a + g.attributes.position.count, 0);
    const posA = new Float32Array(total * 3);
    const nrmA = new Float32Array(total * 3);
    let o = 0;
    for (const g of list) {
      posA.set(g.attributes.position.array, o * 3);
      nrmA.set(g.attributes.normal.array, o * 3);
      o += g.attributes.position.count;
      g.dispose();
    }
    const m = new THREE.BufferGeometry();
    m.setAttribute('position', new THREE.BufferAttribute(posA, 3));
    m.setAttribute('normal', new THREE.BufferAttribute(nrmA, 3));
    return m;
  };
  out.push({ geometry: merge([outer, transom]), material: arrivalSurface(kit, surfaceMaps, 'wood', '#855e45', 1.7, 0.48, true) });
  out.push({ geometry: merge([inner, ...bits]), material: arrivalSurface(kit, surfaceMaps, 'wood', '#a1805c', 1.7, 0.72, true) });
  return out;
}
