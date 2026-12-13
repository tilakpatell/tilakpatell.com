// The incursion, in 3D: two Earths meeting in the night over the Doomsday
// page's title. Each is the Earth world's own maps (the Blue Marble's day,
// the Black Marble's lights, the land's relief, the seas and the clouds:
// lib/three/earthMaps.js), drawn through ./nodes.js's materials. The shot
// is the research's (docs/research/2026-12-13-the-incursion-seen.md): one
// Earth near and daylit, the other behind it in its shadow, night-side and
// navy with its cities lit, its face toward the near one burning
// (./plume.js); between them a debris field, the universe map's asteroid
// instanced hundreds of times, and its dust; at middle distances the two
// fire on each other (./trails.js). ./rules.js says how much of each for a gap.
//
// createIncursion(renderer, { post, tier, small }) → { ready, render(state, dt),
//   resize(w, h), dispose() }. `state` is { gap, burst, veil, t, drift,
//   pointer: { x, y } }: the scene decides nothing, it draws what the module
//   hands it.

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { dot, instancedBufferAttribute, normalWorld, normalize, positionWorld, vec3 } from 'three/tsl';
import { disposeTree } from '../../../lib/three/renderer';
import { gltfLoader } from '../../../lib/three/gltf';
import { loadTexture, warm } from '../../../lib/three/textures';
import { earthMap } from '../../../lib/three/earthMaps';
import { AIR, CLOUDS_UP, airMaterial, cloudMaterial, earthUniforms, globeMaterial, contactMaterial, ringMaterial, skyMaterial } from './nodes';
import { ROCKS, centresApart, effects, tierPlan } from './rules';
import { LOOK } from './look';
import { pullInSpikes } from './rock';
import { createPlume } from './plume';
import { createTrails } from './trails';

// The line between the two, in the world, from the near Earth to the far:
// the near one low on the right and toward the camera, the far one high on the
// left and back, so the one is bigger than the other and the meeting has depth.
const AXIS = new THREE.Vector3(-1, 0.6, -1.05).normalize();
// the sun beyond the near Earth, a little high: the near one daylit toward the
// camera, the far one in its shadow, only a thin lit edge where the sun gets past
// (nearly on the line: the far one stays in the shadow at every distance the clock sets)
const SUN = AXIS.clone().negate().add(new THREE.Vector3(0.0, 0.035, 0.03)).normalize();
const FOV = 30;
const ORIGIN = new THREE.Vector3(); // the midpoint between the two: the contact ring's centre
// the comics' maroon-magenta on the far Earth's disc, as the mood comes
const FAR_TINT = new THREE.Color(1.0, 0.42, 0.62);

// Each Earth's own turn: its tilt, the longitude it shows, its spin a second,
// its weather (the far one's clouds read mirrored, north for south, so the
// two are never one picture twice)
const EARTHS = [
  { tilt: [0.41, 0, 0.12], lon: 2.4, spin: 0.004, weather: 0, cloud: 0, seed: 0 },
  { tilt: [-0.3, 0, -0.38], lon: -0.4, spin: -0.003, weather: 1, cloud: 0.37, seed: 17.3 },
];

const v = new THREE.Vector3();
const q = new THREE.Quaternion();
const m4 = new THREE.Matrix4();
const s3 = new THREE.Vector3();

// a fixed random, so every visit throws the same rocks
const rand = (i, k) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function makeEarth(scene, blank, flat, plan, look) {
  const u = earthUniforms(blank, flat);
  u.uWeather.value = look.weather;
  u.uCloud.value = look.cloud;
  u.uSeed.value = look.seed;
  // the frame that turns: its tilt, then its spin about its own pole
  const frame = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.rotation.set(...look.tilt);
  frame.add(tilt);
  const spin = new THREE.Group();
  spin.rotation.y = look.lon;
  tilt.add(spin);
  // a planet is round: a sphere dense enough that no facet shows on its rim at 4K
  const globe = new THREE.Mesh(new THREE.SphereGeometry(1, plan.seg[0], plan.seg[1]), globeMaterial(u));
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(1 + CLOUDS_UP, plan.cloudSeg[0], plan.cloudSeg[1]), cloudMaterial(u));
  clouds.renderOrder = 2;
  // effect: the air, a shell's inside drawn over the ground
  const air = new THREE.Mesh(new THREE.SphereGeometry(AIR, plan.airSeg[0], plan.airSeg[1]), airMaterial(u));
  air.renderOrder = 3;
  for (const m of [globe, clouds, air]) {
    m.frustumCulled = false; // (the tide moves the shape past its bounds)
    spin.add(m);
  }
  scene.add(frame);
  return { u, frame, spin, globe, clouds, air, look };
}

// the rock's one mesh, centred and a unit across its longest side
async function rockOf(url) {
  const gltf = await gltfLoader().loadAsync(url);
  let found = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!found && o.isMesh) found = o;
  });
  if (!found) return null;
  const geometry = found.geometry.clone().applyMatrix4(found.matrixWorld);
  pullInSpikes(geometry);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  box.getCenter(v);
  geometry.translate(-v.x, -v.y, -v.z);
  box.getSize(v);
  const k = 1 / Math.max(v.x, v.y, v.z, 1e-6);
  geometry.scale(k, k, k);
  return { geometry, source: found.material };
}

export function createIncursion(renderer, { post, tier = 'low', small } = {}) {
  const plan = tierPlan(tier);
  const useSmall = small ?? plan.small;
  // filmic: the contact's white-hot core clips to white while the planets keep their colour (./look.js)
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.05, 200);
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const flat = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  flat.needsUpdate = true;

  const earths = EARTHS.map((look) => makeEarth(scene, blank, flat, plan, look));
  const owned = [];
  let gone = false;
  const tex = (name, colour) =>
    loadTexture(earthMap(name, useSmall), { renderer, color: colour }).then((t) => {
      t.wrapS = THREE.RepeatWrapping;
      owned.push(t);
      return t;
    });
  const each = (fn) => (t) => {
    if (!gone) for (const e of earths) fn(e.u, t);
    return t;
  };
  // the day map first (the world waits for it), the rest warmed in idle slices as they come
  const later = (p, fn) =>
    p
      .then(async (t) => {
        await warm(renderer, [t], { idle: true });
        return each(fn)(t);
      })
      .catch(() => null);
  const day = tex('day', true).then(each((u, t) => (u.tDay.value = t)));
  later(tex('water', false), (u, t) => (u.tWater.value = t));
  later(tex('relief', false), (u, t) => (u.tRelief.value = t));
  later(tex('clouds', false), (u, t) => {
    u.tClouds.value = t;
    u.uHasClouds.value = 1;
  });
  later(loadTexture(earthMap('night', true), { renderer, color: true }).then((t) => (owned.push(t), t)), (u, t) => {
    u.tNight.value = t;
    u.uHasNight.value = 1;
  });

  // the stars, a sphere kept round the camera
  const sky = skyMaterial(blank);
  // effect: the sky's dome
  const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 64, 32), sky.material);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);
  loadTexture(`/textures/universe/sky${useSmall ? '-sm' : ''}.webp`, { renderer, color: true })
    .then((t) => {
      owned.push(t);
      if (!gone) sky.u.tSky.value = t;
    })
    .catch(() => {});

  // the debris disc's dust, in the plane between the two
  const ring = ringMaterial();
  // effect: a volume of light, the dust thrown into the plane between them
  // (inner edge 0.3 of the outer: the scene scales it so the inner edge is the contact ring)
  const disc = new THREE.Mesh(new THREE.RingGeometry(0.3, 1, 256, 8), ring.material);
  ring.u.uInner.value = 0.3;
  disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), AXIS);
  disc.renderOrder = 4;
  scene.add(disc);

  // the contact ring, rebuilt to the circle the two spheres meet on as it widens
  const contact = contactMaterial();
  // effect: a volume of light, the white-hot line where the two meet
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(1, 0.02, 16, 256), contact.material);
  hoop.quaternion.copy(disc.quaternion);
  hoop.renderOrder = 7;
  hoop.visible = false;
  scene.add(hoop);
  let hoopAt = { r: -1, tube: -1 };
  const shapeHoop = (r, tube) => {
    if (Math.abs(r - hoopAt.r) < 0.004 && Math.abs(tube - hoopAt.tube) < 0.002) return;
    hoopAt = { r, tube };
    hoop.geometry.dispose();
    hoop.geometry = new THREE.TorusGeometry(r, tube, 16, 256);
  };

  const plume = createPlume(plan.puffs);
  const trails = createTrails(plan.shots);
  scene.add(plume.mesh, trails.group);

  // the light the rock takes: the sun, the dark's little, and the melt's glow from the contact
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
  sun.position.copy(SUN).multiplyScalar(10);
  const melt = new THREE.PointLight(0xff6a1a, 0, 6, 1.4);
  scene.add(sun, sun.target, melt, new THREE.AmbientLight(0x2a3550, 0.25));

  // ── the debris: the asteroid, instanced, each rock with its own orbit and heat ──
  const basisA = new THREE.Vector3(0, 1, 0).cross(AXIS).normalize();
  const basisB = AXIS.clone().cross(basisA).normalize();
  const n = plan.rocks;
  const rocks = Array.from({ length: n }, (_, i) => {
    const big = rand(i, 9) < 0.15;
    return {
      big,
      at: rand(i, 1), // when it shows: under the ejecta's share
      th: rand(i, 2) * Math.PI * 2,
      rho: 0.04 + rand(i, 3) ** 1.4 * 1.8, // out from the contact ring, most of them near it
      off: (rand(i, 4) - 0.5) * 0.12,
      size: big ? 0.05 + rand(i, 5) ** 1.6 * 0.2 : 0.012 + rand(i, 5) ** 2.5 * 0.07,
      axis: new THREE.Vector3(rand(i, 6) - 0.5, rand(i, 7) - 0.5, rand(i, 8) - 0.5).normalize(),
      turn: (rand(i, 10) - 0.5) * 1.6,
      fly: 0.6 + rand(i, 11) * 2.6,
      lift: (rand(i, 12) - 0.5) * 1.6,
    };
  });
  // two cuts: the few big rocks near the camera are the full model, the many small ones its light cut
  const fields = [rocks.filter((r) => r.big), rocks.filter((r) => !r.big)].map((list, i) => {
    const heat = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, list.length)), 1);
    heat.setUsage(THREE.DynamicDrawUsage);
    const field = { list, heat, mesh: null };
    field.ready = rockOf(ROCKS[i === 0 ? plan.rock : 'asteroidlo'])
      .then((r) => {
        if (!r || gone) return;
        const src = r.source;
        // the model's own maps; its albedo lifted three times, as the universe map lifts it (its
        // map came near black), and the heat of the melt glowing out of each rock as it is thrown
        const mat = new MeshStandardNodeMaterial();
        mat.copy(src);
        // (dark basalt, lifted from the map's near black but not to pale)
        mat.color = new THREE.Color(1.5, 1.35, 1.25);
        mat.metalness = 0;
        // hot on the side that faces the contact, dark on the side away from it
        const facing = dot(normalWorld, normalize(positionWorld.negate())).max(0);
        mat.emissiveNode = vec3(1.7, 0.45, 0.07).mul(instancedBufferAttribute(heat).pow(2)).mul(facing.mul(facing).mul(2.4).add(0.08));
        const mesh = new THREE.InstancedMesh(r.geometry, mat, Math.max(1, list.length));
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.count = 0;
        scene.add(mesh);
        field.mesh = mesh;
        owned.push(src.map, src.normalMap, src.roughnessMap);
      })
      .catch(() => null);
    return field;
  });
  const rockReady = Promise.all(fields.map((f) => f.ready));

  const centre = [new THREE.Vector3(), new THREE.Vector3()];
  const inv = new THREE.Matrix4();
  const toLocal = (e, w, out, dir = false) => {
    inv.copy(e.spin.matrixWorld).invert();
    out.copy(w);
    if (dir) out.transformDirection(inv);
    else out.applyMatrix4(inv);
    return out;
  };

  let aspect = 16 / 9;
  const look = new THREE.Vector3();

  const render = (state) => {
    const { gap, burst = 0, t = 0, drift = 0, pointer = { x: 0, y: 0 }, veil = 0 } = state;
    const white = veil;
    const fx = effects(gap, burst);
    const half = centresApart(gap) / 2;
    centre[0].copy(AXIS).multiplyScalar(-half);
    centre[1].copy(AXIS).multiplyScalar(half);

    // the camera: one distance for every reading, so parting is seen as parting, not a zoom;
    // further back on a tall screen; a little in as the showing grinds; a slow drift and the pointer's lean
    const dist = 7.4 * Math.max(1, 1.5 / aspect) ** 0.52 * (1 - 0.1 * Math.min(1, Math.max(0, -gap)));
    const yaw = 0.1 + Math.sin(drift * 0.05) * 0.06 + pointer.x * 0.035;
    const pitch = 0.05 + Math.sin(drift * 0.037) * 0.025 - pointer.y * 0.025;
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
    look.set(0, 0, 0);
    if (burst > 0 && burst < 1) {
      const shake = Math.sin(t * 61) * Math.sin(t * 13.7) * 0.03 * (1 - burst);
      camera.position.x += shake;
      camera.position.y += shake * 0.6;
    }
    camera.lookAt(look);
    camera.updateMatrixWorld();
    dome.position.copy(camera.position);

    earths.forEach((e, i) => {
      e.frame.position.copy(centre[i]);
      e.spin.rotation.y = e.look.lon + t * e.look.spin;
      e.frame.updateMatrixWorld(true);
      const u = e.u;
      toLocal(e, i === 0 ? AXIS : v.copy(AXIS).negate(), u.uAxis.value, true);
      toLocal(e, SUN, u.uSun.value, true);
      toLocal(e, camera.position, u.uCam.value);
      u.uHalf.value = half;
      u.uTide.value = fx.tide;
      u.uDrag.value = fx.drag;
      u.uDark.value = fx.dark;
      // (the near one's damage creeps over its limb to the face the camera sees, from the first touch)
      const pressedNow = Math.min(1, Math.max(0, -gap / 0.04));
      u.uCrack.value = i ? fx.crack : Math.max(fx.crack, pressedNow * 0.92);
      u.uMolten.value = i ? fx.molten : Math.max(fx.molten, pressedNow * 0.7);
      u.uBurst.value = burst;
      u.uAir.value = fx.air;
      u.uTime.value = t;
      u.uCloud.value = e.look.cloud + t * 0.0012 * (i ? -1.3 : 1);
      u.uMood.value = i ? fx.mood : 0;
      u.uFire.value = fx.fire * (i ? 1 : 0.35);
      u.uTint.value.copy(FAR_TINT);
    });

    // the far Earth's face burning, and the shots across the gap
    plume.update({ centre: centre[1], axis: v.copy(AXIS).negate(), fire: fx.fire, t, camera, meet: gap < 0 ? Math.sqrt(Math.max(0, 1 - half * half)) : 0, mid: ORIGIN });
    trails.update({ near: centre[0], far: centre[1], axis: AXIS, on: fx.trails, t });
    sky.u.uMood.value = fx.mood;
    sky.u.uMid.value.copy(camera.position).negate().normalize();

    // the dust, the melt's light
    // the circle the two meet on, and the heat it gives
    const meet = Math.sqrt(Math.max(0, 1 - half * half));
    const pressed = Math.min(1, Math.max(0, -gap / 0.04));
    hoop.visible = pressed > 0.01 && white < 0.99;
    if (hoop.visible) shapeHoop(Math.max(0.05, meet * 1.02), 0.012 + 0.03 * Math.min(1, meet));
    contact.u.uOn.value = pressed * (1 + burst);
    contact.u.uTime.value = t;
    for (const e of earths) e.u.uRing.value = pressed;
    sky.u.uHot.value = pressed + burst;
    // (only once the ring has width to throw it from: at the first touch it would be a flat band)
    ring.u.uOn.value = fx.ejecta * THREE.MathUtils.smoothstep(meet, 0.3, 0.6) * (1 - 0.5 * burst) * (1 - 0.6 * white);
    ring.u.uTime.value = t;
    ring.u.uBurst.value = burst;
    disc.visible = fx.ejecta > 0.001;
    disc.scale.setScalar((Math.max(0.12, meet) / 0.3) * (1 + burst * 0.25));
    melt.intensity = (fx.molten * 6 + burst * 18) * (1 - white);

    // the rock: shown as the ejecta rises, wound round the line between them, thrown out at the break-up
    for (const { list, heat, mesh } of fields) {
      if (!mesh) continue;
      let k = 0;
      for (const r of list) {
        const grow = Math.min(1, Math.max(0, (fx.ejecta - r.at) * 6));
        if (grow <= 0) continue;
        const out = (Math.max(0.12, meet) + r.rho * (0.35 + 0.65 * fx.ejecta) * grow) * (1 + burst * r.fly * 0.6);
        const th = r.th + (t * 0.16) / out ** 1.5;
        const along = r.off * out + burst * r.lift;
        v.copy(basisA).multiplyScalar(Math.cos(th) * out).addScaledVector(basisB, Math.sin(th) * out).addScaledVector(AXIS, along);
        q.setFromAxisAngle(r.axis, r.th + t * r.turn);
        const s = r.size * grow;
        s3.set(s, s * (0.6 + 0.4 * r.axis.x * r.axis.x), s * (0.75 + 0.25 * r.axis.y * r.axis.y));
        m4.compose(v, q, s3);
        mesh.setMatrixAt(k, m4);
        heat.array[k] = Math.min(0.85, Math.exp(-(out - meet) * 3) * (0.35 + 0.65 * pressed) + burst * 0.25);
        k += 1;
      }
      mesh.count = k;
      mesh.instanceMatrix.needsUpdate = true;
      heat.needsUpdate = true;
    }

    chain.render();
  };

  const chain = post([{ kind: 'render', scene, camera }, ...(tier === 'low' ? [] : [{ kind: 'bloom', ...LOOK.bloom }]), { kind: 'output' }]);

  return {
    scene,
    camera,
    ready: Promise.all([day, rockReady, chain.ready]).then(() => true),
    render,
    resize(w, h) {
      aspect = Math.max(0.1, w / Math.max(1, h));
      camera.aspect = aspect;
      // the meeting right of the middle and high on a wide screen, high on a tall one, so the
      // title and the clock below and to the left stand on the dark
      const [mx, my] = aspect > 1 ? [0.58, 0.4] : [0.5, 0.3];
      camera.setViewOffset(w, h, -(mx - 0.5) * w, (0.5 - my) * h, w, h);
      camera.updateProjectionMatrix();
      chain.setSize?.(w, h);
    },
    dispose() {
      gone = true;
      chain.dispose?.();
      plume.dispose();
      trails.dispose();
      disposeTree(scene);
      for (const t of owned) t?.dispose?.();
      blank.dispose();
      flat.dispose();
    },
  };
}
