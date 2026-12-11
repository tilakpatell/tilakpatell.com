// The framing shot at the two great portals, in the scene: portalShot.js’s
// numbers turned into the camera’s view, and the ship’s engines drawn as a
// spark of a fixed size on screen, since from where the camera stands the
// ship itself is under a pixel. pull.js’s haul moves the ship; this only
// watches it.
//
// It starts as the Maelstrom’s pull locks on (no breaking free from there)
// or as the Curve Rift grabs the ship (it never lets go), blending in from
// the chase view over SHOT.blend seconds. At the gate the line out from the
// gate through the ship is where it locked (the gate’s gravity well’s axis,
// pull.js), and in the well the camera rides close behind the ship looking
// past it into the eye (portalShot.js’s wellEye), so you see your own ship
// swirled round and in, the gate and the sky turning round the eye; round
// the Rift it turns after the ship, no faster than
// SHOT.turn. Through the mouth (through(id)), the
// ship is gone into it and the camera waits where it is for the page’s
// jump; through to the far side (drop()), the chase view is back at once,
// under the jump’s flash. Let go any other way, or kept waiting past
// SHOT.hold, it blends back.
//
// Through the Curve Rift’s goo (through(id, { lip })), the camera dives
// on in after the ship (portalShot.js’s DIVE), from wherever it was, the
// shot’s or the chase view’s, turning to look at the middle as it comes, till
// the map’s own portal fills the view: the page’s crossing takes over from
// inside it (scene.js’s cross waits for `dived`). Not under reduced motion.
//
// createPortalShot({ parent, blend, reduced }) → { step, view, dove, through, drop, dispose, on, k, owns, hides, dived }
//   parent: the group the ship is drawn in (the map); blend(a, b, k): the scene’s blendView
//   step({ pull, ship, dt, aspect, fov, height }): each frame, after the pulls’ step (pull: its state;
//   height: the view’s, in CSS pixels)
//   view(base) → the view to draw: `base` (the chase or the cockpit) as it is, blended, or the shot
//   dove(held) → the view to draw while the ship's gone into the mouth: `held` (the view the frame before),
//   or the dive's, from the first it was handed
//   through(id, { lip }): the ship's gone into that portal's mouth; `lip`, its drawn lip's radius: dive in
//   dived: the dive's done (or there's none)
//   on: the shot has the camera; k: how far, 0 … 1; owns: the haul has the ship (no flight step, no bumps);
//   hides: the ship has gone into the mouth (not drawn)

import * as THREE from 'three';
import { PULLS } from './pull';
import { DIVE, SHOT, diveEye, diveStop, fitDistance, shotEye, turnToward, wellEye } from './portalShot';

const UP = new THREE.Vector3(0, 1, 0);
const smooth = (x) => x * x * (3 - 2 * x);
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const SPARK_PX = 16; // the spark’s size on screen, in CSS pixels
const SPARK_COLOUR = { starwars: '#cfe2ff', rmportal: '#d9ff9a' };

// a soft round glow, white at the middle (one small texture, made once)
function sparkTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// does the pull have the ship the shot is for?
const holds = (pull) => (pull.id === 'starwars' && pull.phase === 'locked') || (pull.id === 'rmportal' && pull.phase === 'grabbed');

export function createPortalShot({ parent, blend, reduced = false }) {
  let shot = null; // { p, out, bear, k, after, waited, leaving, view, d, dive }
  let spark = null;
  let lens = { aspect: 16 / 9, fov: 34 }; // (the view's, as the last step had it: the dive stops by it)
  const m = new THREE.Matrix4();
  const eyeV = new THREE.Vector3();
  const lookV = new THREE.Vector3();
  const fwd = new THREE.Vector3();

  const makeSpark = () => {
    spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTexture(), sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    spark.renderOrder = 5;
    spark.frustumCulled = false;
    spark.visible = false;
    parent.add(spark);
  };

  // the shot’s view, as the scene’s views are ({ target, quat, dist }, in the map’s own space)
  function frame(ship, aspect, fov, well) {
    if (shot.after && shot.view) return; // (through the mouth: it waits where it was, the well's gone with the ship)
    const p = shot.p;
    const fit = fitDistance(p.frame, fov, aspect);
    const at = [ship.x, ship.y, ship.z];
    const d = len(at, p.at);
    shot.d = d;
    if (!shot.after) {
      if (p.kind === 'beam') {
        // (the line out from the gate through the ship as gravity took it: the well’s axis)
        if (well) shot.out = well.o;
        else if (!shot.out && d > 1) shot.out = [(at[0] - p.at[0]) / d, (at[1] - p.at[1]) / d, (at[2] - p.at[2]) / d];
      } else if (Math.hypot(at[0] - p.at[0], at[2] - p.at[2]) > 1) {
        const a = Math.atan2(at[2] - p.at[2], at[0] - p.at[0]);
        shot.bear = shot.bear === null ? a : turnToward(shot.bear, a, shot.dt, SHOT.turn);
        shot.out = [Math.cos(shot.bear), 0, Math.sin(shot.bear)];
      }
    }
    if (!shot.out) return;
    // (in the gate’s gravity, riding behind the ship into the eye; else stood back to frame the portal)
    const { eye, look } = p.kind === 'beam' && well ? wellEye({ at: p.at, ship: at, o: well.o, stop: fit * SHOT.ride.stop }) : shotEye({ at: p.at, out: shot.out, d, fit, aspect });
    eyeV.set(...eye);
    lookV.set(...look);
    m.lookAt(eyeV, lookV, UP);
    const quat = new THREE.Quaternion().setFromRotationMatrix(m);
    // (looked at from as far off as the ship is, so a blend into it or out of it swings round the ship)
    const dist = Math.min(40, Math.max(1, len(eye, at)));
    fwd.set(0, 0, -1).applyQuaternion(quat);
    shot.view = { target: eyeV.clone().addScaledVector(fwd, dist), quat, dist };
  }

  function step({ pull, ship, dt, aspect = 16 / 9, fov = 34, height = 1080 }) {
    lens = { aspect, fov };
    if (shot?.dive) shot.dive.x = Math.min(1, shot.dive.x + dt / DIVE.secs);
    if (!shot && pull && ship && holds(pull)) {
      shot = { p: PULLS.find((q) => q.id === pull.id), out: null, bear: null, k: reduced ? 1 : 0, after: false, waited: 0, leaving: false, view: null, d: Infinity, dt };
      if (!spark) makeSpark();
    }
    if (!shot) return;
    shot.dt = dt;
    if (!shot.after && !shot.leaving && !(pull && holds(pull) && pull.id === shot.p.id)) shot.leaving = true; // (let go without going through)
    if (shot.after && (shot.waited += dt) > SHOT.hold) {
      shot.after = false;
      shot.leaving = true;
    }
    if (ship && !shot.leaving) frame(ship, aspect, fov, pull?.id === 'starwars' ? pull.well : null);
    shot.k = reduced ? (shot.leaving ? 0 : 1) : Math.min(1, Math.max(0, shot.k + (shot.leaving ? -dt : dt) / SHOT.blend));
    if (shot.leaving && shot.k <= 0) shot = null;
    // the spark: at the ship’s tail, a fixed size on screen, fading into the mouth
    if (!spark) return;
    const lit = shot && !shot.after && ship && shot.view ? smooth(shot.k) * Math.min(1, shot.d / (shot.p.gate * 0.6)) : 0;
    spark.visible = lit > 0.01;
    if (!spark.visible) return;
    const back = Math.cos(ship.pitch ?? 0);
    spark.position.set(ship.x + Math.sin(ship.heading) * back * 0.13, ship.y - Math.sin(ship.pitch ?? 0) * 0.13, ship.z + Math.cos(ship.heading) * back * 0.13);
    spark.scale.setScalar((2 * Math.tan((fov * Math.PI) / 360) * SPARK_PX) / Math.max(1, height)); // (unattenuated, a sprite’s scale is a share of the view’s height at depth 1)
    spark.material.color.set(SPARK_COLOUR[shot.p.id] ?? '#ffffff');
    spark.material.opacity = lit;
  }

  // the dive's view, x of the way in: the eye on the line from where it was to the middle, the look
  // turned onto the middle a little ahead of it (so the portal's centred before it's all there is)
  const diveQ = new THREE.Quaternion();
  function diving(held) {
    const d = shot.dive;
    if (!d.from) {
      fwd.set(0, 0, -1).applyQuaternion(held.quat);
      d.from = held.target.clone().addScaledVector(fwd, -held.dist).toArray();
      d.quat = held.quat.clone();
    }
    const at = shot.p.at;
    const eye = diveEye(d.from, at, diveStop(d.lip, lens.fov, lens.aspect), d.x);
    eyeV.set(...eye);
    lookV.set(...at);
    if (eyeV.distanceToSquared(lookV) > 1e-6) m.lookAt(eyeV, lookV, UP), diveQ.setFromRotationMatrix(m);
    else diveQ.copy(d.quat);
    const quat = d.quat.clone().slerp(diveQ, smooth(Math.min(1, d.x * 1.5)));
    const dist = Math.min(40, Math.max(1, len(eye, at)));
    fwd.set(0, 0, -1).applyQuaternion(quat);
    return { target: eyeV.clone().addScaledVector(fwd, dist), quat, dist };
  }

  return {
    step,
    dove(held) {
      if (!shot?.dive || !held) return held;
      return diving(held);
    },
    view(base) {
      if (!shot?.view || shot.k <= 0) return base;
      if (shot.k >= 1) return shot.view;
      return blend(base, shot.view, smooth(shot.k));
    },
    // through the mouth: the camera waits where it is, the ship gone into it (or dives on in after it,
    // given the lip: a shot made for it if the pull never had the ship, flown into the goo by hand)
    through(id, { lip = 0 } = {}) {
      const dive = lip > 0 && !reduced;
      const p = PULLS.find((q) => q.id === id);
      if (!shot && dive && p) shot = { p, out: null, bear: null, k: 0, after: true, waited: 0, leaving: false, view: null, d: Infinity, dt: 1 / 60 };
      if (!shot || shot.p.id !== id) return;
      shot.after = true;
      shot.waited = 0;
      if (dive && !shot.dive) shot.dive = { lip, x: 0, from: null, quat: null };
    },
    // out the far side (the Rift’s crossing): the chase view, at once
    drop() {
      shot = null;
      if (spark) spark.visible = false;
    },
    get on() {
      return Boolean(shot?.view);
    },
    // how far the shot has the camera, 0 … 1 (eased: the lens’s own extras go as it comes)
    get k() {
      return shot?.view ? smooth(shot.k) : 0;
    },
    get owns() {
      return Boolean(shot && (shot.after || !shot.leaving));
    },
    get hides() {
      return Boolean(shot?.after);
    },
    get dived() {
      return !shot?.dive || shot.dive.x >= 1;
    },
    dispose() {
      if (!spark) return;
      spark.removeFromParent();
      spark.material.map?.dispose();
      spark.material.dispose();
      spark = null;
    },
  };
}
