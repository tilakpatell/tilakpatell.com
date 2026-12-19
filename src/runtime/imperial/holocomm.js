// The Emperor's holocomm chamber, off the command passage's starboard wall through its H1 hatch
// (./shipPlan.js's ROOMS.holocomm, ./shipWalk.js's 'holocomm-hatch'): the owner's Blender build
// (public/models/imperial/interior/holocomm-chamber.glb) drawn as it was made, lit by its own fittings, its
// vestibule's leaves sliding as the hatch opens, the walker's eye riding its stair down to the pit
// where the HoloNet dais stands. The call itself is an add-on (./tourAddons.js), drawn by
// ./palpatineHolo.js on this room's `holocomm.mount`. Numbers: ./holocommPlan.js.
//
//   holocomm(texture, { load?, base?, level? }) → Promise<room>
//     load(url) → Promise<GLTF | null> (lib/three/gltfCache's loadGLTF); base: the site's base url
//     room: the tour's room ({ scene, camera, spots, bounds, walkable, floorAt, air, doors, fixtures,
//       lamps, update, dispose }) and
//     holocomm: { mount, kneel, anchors, glow(share), dim(share) }
//       mount: an Object3D at the emitter's aperture (the export's `emitter_mount`), the hologram's foot;
//       kneel: { x, y, z, yaw } where Vader kneels (`kneel_mark`, facing the dais);
//       anchors: the export's named empties as read, in the chamber's frame (the plan's where missing);
//       glow(share): the dais's emitter ring and core lit by the beam (0 … 1, over their own glow);
//       dim(share): the chamber's lamps at that share while the Emperor's image is the light
//     floorAt(x, z) → the walked floor's height (./holocommPlan.js's floorY): the tour sets the eye by it
//   findAnchors(root) → the anchors as read from a loaded chamber, the plan's in place of any missing
//
// Its light is its own, nothing else: cool points off the wall slits, the stair's strips, the
// emitter's bounce and a rim in the alcove (HOLOCOMM_FIXTURES), the walls' own emissive slits and
// step strips, a dim reflection for its metal; no ambient and no hemisphere light. The Emperor's shadow-casting spot is the
// hologram's (./palpatineHolo.js). A chamber that will not load leaves a dark room with its lamps
// and its walked floor, never a throw.

import * as T from 'three';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';
import { createLamps, lampEnv } from './deckLamps';
import { DECK_EXPOSURE } from './rules';
import { ANCHORS, BOUNDS, DOOR, HOLOCOMM_FIXTURES, MODELS, floorY, walkable } from './holocommPlan';

export const HOLOCOMM_AIR = Object.freeze({
  beams: Object.freeze([]), haze: Object.freeze([0.0062, 0.0072, 0.0092]), sigma: 0.022, reach: 14, exposure: DECK_EXPOSURE,
});
// the walls' steel and their ribs' dark trim, on the room's own copy: rough enough that a lamp
// spreads down a rib as a sheen, never a pin of glare that reads as a lamp of its own
export const WALLS = Object.freeze([
  Object.freeze({ material: 'WallBrutalistSteel', rough: 1.7, coatRough: null }),
  Object.freeze({ material: 'BrushedDarkTrim', rough: 0.5, coatRough: 0.4 }),
]);
// the dais's emitter: its two lit materials in the export, and how far over their own glow the beam
// drives them
export const EMITTER = Object.freeze({ ring: 'HoloEmitterRing', core: 'HoloEmitterCore', boost: 3.2, bounce: 'emitter-bounce', swell: 1.2 });
const SLIT_TINT = Object.freeze([0.46, 0.62, 0.86]);
const env = new T.Vector3();

const pointOf = (o) => o.getWorldPosition(new T.Vector3()).toArray().map((v) => Math.round(v * 1000) / 1000);
// an exported empty's way: its local −y (a Blender camera's axis), in the chamber's frame
const lookOf = (o) => env.set(0, -1, 0).applyQuaternion(o.getWorldQuaternion(new T.Quaternion())).normalize().toArray();
// the way its local +z (a figure's front) faces, as the tour counts a yaw (forward (−sin, −cos))
const yawOf = (o) => {
  const f = env.set(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new T.Quaternion()));
  return Math.atan2(-f.x, -f.z);
};

export function findAnchors(root) {
  root?.updateMatrixWorld?.(true);
  const at = (name) => root?.getObjectByName?.(name) ?? null;
  const read = {};
  for (const name of ['door_in', 'emitter_mount']) read[name] = at(name) ? pointOf(at(name)) : [...ANCHORS[name]];
  const mark = at('kneel_mark');
  const yaw = mark ? yawOf(mark) : ANCHORS.kneel_mark.yaw;
  read.kneel_mark = { at: mark ? pointOf(mark) : [...ANCHORS.kneel_mark.at], yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) };
  for (const name of ['cam_wide', 'cam_kneel']) {
    const o = at(name);
    read[name] = o ? { at: pointOf(o), look: lookOf(o) } : { at: [...ANCHORS[name].at], look: [...ANCHORS[name].look] };
  }
  read.found = ['door_in', 'emitter_mount', 'kneel_mark', 'cam_wide', 'cam_kneel'].filter((n) => at(n));
  return read;
}

const materialsOf = (root, name) => {
  const out = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [o.material].flat()) if (m?.name === name) out.add(m);
  });
  return [...out];
};

export async function holocomm(_texture, { load = loadGLTF, base = import.meta.env?.BASE_URL ?? '/' } = {}) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x010203);
  const camera = new T.PerspectiveCamera(66, 1, 0.03, 40);
  scene.environment = lampEnv(SLIT_TINT);
  scene.environmentIntensity = 0.9;
  const gltf = await Promise.resolve().then(() => load(base + MODELS.room)).catch(() => null);
  const chamber = gltf?.scene ? cloneScene(gltf) : new T.Group();
  chamber.name = 'holocomm-chamber';
  scene.add(chamber);
  chamber.updateMatrixWorld(true);
  chamber.traverse((o) => {
    if (!o.isMesh) return;
    // (its light is drawn once by the room's lamps; the Emperor's spot throws Vader's shadow alone)
    o.receiveShadow = true;
    o.castShadow = false;
  });
  const anchors = findAnchors(chamber);
  for (const { material, rough, coatRough } of WALLS) {
    for (const m of materialsOf(chamber, material)) {
      m.roughness = rough;
      if (coatRough !== null) m.clearcoatRoughness = coatRough;
    }
  }

  // the vestibule's two leaves, each in a group at the chamber's origin, slid along z as the hatch opens
  const leaves = [];
  const panels = [];
  chamber.traverse((o) => { if (o.name?.startsWith(DOOR.leaves)) panels.push(o); });
  for (const panel of panels) {
    const z = new T.Box3().setFromObject(panel).getCenter(new T.Vector3()).z;
    const group = new T.Group();
    group.name = 'holocomm-door-leaf';
    scene.add(group);
    group.attach(panel);
    leaves.push({ group, dir: z < 0 ? -1 : 1, travel: DOOR.travel, axis: 'z' });
  }
  const doors = { 'holocomm-hatch': { leaves, half: DOOR.half, height: DOOR.height } };

  // the dais's emitter, lit by the beam: its own two materials (the copy's own, never the cache's)
  const emitters = [EMITTER.ring, EMITTER.core].flatMap((name) => materialsOf(chamber, name))
    .filter((m) => m.emissive)
    .map((m) => ({ m, rest: m.emissiveIntensity ?? 1 }));
  // the wall slits and stair strips dim with the room's lamps so bright bars never slice through the hologram
  const slits = ['ImperialWallSlit', 'StepEdgeStrip'].flatMap((name) => materialsOf(chamber, name))
    .filter((m) => m.emissive)
    .map((m) => ({ m, rest: m.emissiveIntensity ?? 1, color: m.color?.clone?.() ?? null }));
  // the hologram's foot: the aperture's centre
  const mount = new T.Object3D();
  mount.name = 'holocomm-mount';
  mount.position.fromArray(anchors.emitter_mount);
  scene.add(mount);
  const [kx, ky, kz] = anchors.kneel_mark.at;
  const kneel = { x: kx, y: ky, z: kz, yaw: anchors.kneel_mark.yaw };

  const lamps = createLamps(scene, HOLOCOMM_FIXTURES, { face: SLIT_TINT.map((c) => c * 2.2) });
  // the emitter's bounce off the dais swells with the beam, as its ring does
  const bounce = lamps.lights.find((l) => l.userData.fixture === EMITTER.bounce);
  let beam = 0;
  let rest = bounce.intensity;
  const swell = () => { bounce.intensity = rest * (1 + EMITTER.swell * beam); };
  const glow = (share) => {
    beam = Math.max(0, Math.min(1, Number.isFinite(share) ? share : 0));
    for (const e of emitters) e.m.emissiveIntensity = e.rest * (1 + EMITTER.boost * beam);
    swell();
  };
  const dim = (share) => {
    const s = Math.max(0, Math.min(1, Number.isFinite(share) ? share : 1));
    lamps.set({ white: s, red: 0 });
    const slitScale = s * s * s;
    const colorScale = 0.12 + 0.88 * s;
    for (const e of slits) {
      e.m.emissiveIntensity = e.rest * slitScale;
      if (e.color) e.m.color.copy(e.color).multiplyScalar(colorScale);
    }
    rest = bounce.intensity;
    swell();
  };

  const [dx, , dz] = anchors.door_in;
  const [ex, , ez] = anchors.emitter_mount;
  const spots = [
    // in from the vestibule, the stair and the dais ahead
    { name: 'Holocomm landing', position: [dx, 1.62, dz], target: [ex, 0.4, ez] },
    // the export's wide view from the landing's corner, over the pit
    { name: 'Holocomm chamber', position: [...anchors.cam_wide.at], target: anchors.cam_wide.at.map((v, i) => v + anchors.cam_wide.look[i] * 6) },
    // at the kneeling mark, facing the dais
    { name: 'HoloNet dais', position: [kx - 0.6, ky + 1.62, kz], target: [ex, ky + 1.5, ez] },
  ];
  camera.position.fromArray(spots[0].position);
  camera.lookAt(...spots[0].target);

  return {
    scene, camera, spots, bounds: [...BOUNDS], walkable, floorAt: floorY,
    air: HOLOCOMM_AIR, doors, fixtures: HOLOCOMM_FIXTURES, lamps,
    holocomm: { mount, kneel, anchors, glow, dim },
    update() {},
    dispose() {
      glow(0);
      lamps.dispose();
      // (its copy's materials and its reflection are freed with the scene, the cache's geometry kept)
    },
  };
}
