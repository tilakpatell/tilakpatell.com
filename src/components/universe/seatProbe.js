// The pilot's seat reflecting the cabin as it's lit now (../cockpit/
// liveProbe.js, the intro's probe, taken in the flight seat by
// ../cockpit/flightCabin.js). What's out there is the map's own environment,
// turned into the ship's frame, as a background a cube's face is drawn over:
// the map isn't drawn again for it. A new cube is taken a face a frame when
// the light the cabin's lit by has moved (the key's way, in the ship's
// frame, by more than SEAT_PROBE.turn), the map's environment is a new one
// (a new star's), or SEAT_PROBE.every seconds have passed (the screens and
// lamps change as they will); flying on straight, none.
//
//   SEAT_PROBE: { turn (radians), every (seconds), minGap (seconds between turn retakes), size, aniso (by tier) }
//   seatProbeLevel(tier, renderer) → { size, aniso } | null: none on low, on
//     the node renderer (the probe's materials are GLSL's) or with no cube
//   retake(now, held, o = SEAT_PROBE) → whether a new cube's wanted. now and
//     held: { key: [x, y, z] (unit, toward the key, the ship's frame), env
//     (the map's environment), at (seconds) }; held null: yes. Pure.
//   createSeatSky() → { scene, set({ env, ship, intensity }) → scene,
//     swap(env) }: the scene a cube's faces see past the cabin: `env` as its
//     background, turned from the map's axes into the ship's (heading, pitch,
//     bank); swap, the background alone, as it was turned
//   createSeatProbe(live, { shadows }) → { step({ sky, cabin, eye, key, at,
//     env, ship, intensity }) → the new texture after a cube's sixth face,
//     else null }: `live` the seat's probe (flightCabin.js's), `shadows` the
//     renderer's shadowMap (held still while a face is drawn), `key` toward
//     the key in the ship's frame (any length), `at` and `env` as retake's,
//     `eye` where the seat is in the cabin's scene

import * as THREE from 'three';

export const SEAT_PROBE = Object.freeze({
  turn: 0.32,
  every: 6,
  minGap: 1.5,
  size: Object.freeze({ mid: 64, high: 128, ultra: 128 }),
  aniso: Object.freeze({ mid: 8, high: 16, ultra: 16 }),
});

export function seatProbeLevel(tier, renderer) {
  const size = SEAT_PROBE.size[tier];
  if (!size || !renderer || renderer.isWebGPURenderer) return null;
  const most = renderer.capabilities?.getMaxAnisotropy?.() ?? 1;
  return { size, aniso: Math.min(SEAT_PROBE.aniso[tier] ?? 1, most) };
}

export function retake(now, held, o = SEAT_PROBE) {
  if (!held) return true;
  if (now.env !== held.env || now.at - held.at >= o.every) return true;
  if (o.minGap > 0 && now.at - held.at < o.minGap) return false;
  const [a, b] = [now.key, held.key];
  const c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return c < Math.cos(o.turn);
}

const shipQ = new THREE.Quaternion();
const shipE = new THREE.Euler();

export function createSeatSky() {
  const scene = new THREE.Scene();
  return {
    scene,
    set({ env, ship, intensity = 1 }) {
      scene.background = env ?? null;
      // A way d in the ship's frame is shipQ·d in the map's axes, where the
      // map's environment is made (the map's own turn, its yaw, is on the
      // world's way to it, and comes off again: scene.js's environmentRotation).
      // three reads a background along the rotation's transpose, so the
      // rotation given is the inverse of the ship's.
      shipQ.setFromEuler(shipE.set(ship?.pitch || 0, ship?.heading || 0, -(ship?.bank || 0), 'YXZ')).invert();
      scene.backgroundRotation.setFromQuaternion(shipQ);
      scene.backgroundIntensity = intensity;
      return scene;
    },
    swap(env) {
      scene.background = env ?? null;
    },
  };
}

export function createSeatProbe(live, { shadows = null } = {}) {
  let held = null;
  // A face is the cabin drawn again, and three draws a scene's shadows with
  // it: the cabin's key would cast them again for each face, when the frame
  // has just cast them for the cabin as it is. Held only once every light
  // that casts has cast: the first cube can start before the seat's first
  // frame, and a shadow sampler with no map to read is an error on every draw.
  let cast = false;
  const face = (sky, cabin, eye) => {
    if (shadows && !cast) cast = castAll(cabin);
    if (!shadows || !cast) return live.face(sky, cabin, eye);
    const auto = shadows.autoUpdate;
    shadows.autoUpdate = false;
    try {
      return live.face(sky, cabin, eye);
    } finally {
      shadows.autoUpdate = auto;
    }
  };
  const now = { key: [0, 0, 1], env: null, at: 0 };
  return {
    step({ sky, cabin, eye, key, at, env, ship, intensity }) {
      if (!live.turning) {
        // (made a unit way: the galaxy hands its key light's place, not its way)
        const len = Math.hypot(key[0], key[1], key[2]) || 1;
        now.key = [key[0] / len, key[1] / len, key[2] / len];
        now.env = env;
        now.at = at;
        if (!retake(now, held)) return null;
        // (a cube's six faces see the sky as it was at its first)
        held = { key: now.key, env, at };
        sky.set({ env, ship, intensity });
      } else if (env !== held.env) {
        // The map's environment is freed as its next is made (skyReflect's
        // capture), so the faces still to take read the new one: the old
        // is gone, and a cube of two captures a few seconds apart can't be
        // told from one.
        held.env = env;
        sky.swap(env);
      }
      return face(sky.scene, cabin, eye);
    },
  };
}

// whether every light under `root` that casts shadows has a map of them yet
function castAll(root) {
  let all = true;
  root.traverse?.((o) => {
    if (o.isLight && o.castShadow && !o.shadow?.map) all = false;
  });
  return all;
}
