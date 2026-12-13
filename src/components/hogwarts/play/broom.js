// The broom under you (the design’s §4.6): rules/flight.js flies it, this
// draws it and sits you on it. The play is from the rider’s eye, as the
// walk’s is (the picture is taken from behind you unless you ask for your
// eyes: play/you.js, which sits your figure on `seat`), so the camera is the rider’s eye just
// behind the handle: the shaft runs away ahead of you down the middle of the
// view, the world banks with the broom and the field of view opens with the
// speed, its nose and the view lifting as you climb and dipping as you sink.
// Getting on is a moment of its own (rules/ride.js): the broom comes up from
// where it lay to your right hand, you bring it under you and sit astride,
// crouch and push off, the eye rising with you, and the keys are yours once
// you are up. Getting off is the same backwards where you come down: feet to
// the floor, stand, the broom out from under you to your hand and laid at
// your feet for the next time (layOf: E by it, or B once it is yours). The
// wind in your ears rises with the pace, motes of the air stream past, and
// the view follows the broom a moment behind (its turn and its bank), so a
// bank is felt, not snapped.
// Given the air (play/air.js’s airspaceOf), it flies the whole of it: the
// castle and the landmarks to their heights, the crowns, the edge’s wind,
// a dive that gathers speed.
//
// The walk’s yaw looks along (−sin, −cos), the camera’s way; the flight’s
// faces (sin, cos). A broom’s yaw is the walk’s plus a half turn.
//
//   BROOM_KEYS → the codes the broom binds beside the walk’s (Space, C, B)
//   inputOf(snapshot, touch) → rules/flight.js’s input (and `catch`, E)
//   createBroom({ rt, scene, camera, house, floorAt, level, solids, bounds, space, feel, reduced })
//     → { mount(at, walkYaw, from), show(rider, dt), step(dt, snapshot, touch),
//         riding, rider, landedY (the height you last came down at), seat, dispose() }
//   mount: from where you stand; `from` the broom that lay there (an
//   Object3D: it comes from where that is), else it flies in to your hand.
//   step() flies the broom by the keys and says what happened: null, or
//   { landed: [x, z], yaw } once you are down and off it, stood on the floor
//   (the walk takes over there); show() draws a rider something else flies
//   (the match). The seat is the broom's group: play/you.js sits you in it by
//   its userData (ride: rules/ride.js's parts and the floor's depth under it;
//   broom: the broom in it; hips: told back, how tall you stand).
//   layOf([x, y, z], walkYaw) → { p, yaw }: where a broom you get off lies

import * as THREE from 'three';
import { BROOM, mount as mountRider, stepBroom } from '../rules/flight';
import { DISMOUNT_T, MOUNT_T, newRide, partsOf, stepRide } from '../rules/ride';
import { WALK } from '../rules/walk';
import { BROOM_FORM, makeProp } from './props';
import { HELD } from './ride';

export const BROOM_KEYS = { rise: ['Space'], sink: ['KeyC'], broom: ['KeyB'] }; // (B: your broom called, and down again: play/air.js)

const EYE = 0.78; // m over the seat: a first-year sitting up
const BACK = 0.12; // and this far behind it
const PITCH = 0.16; // radians the broom’s nose lifts climbing flat out (and dips sinking)
const LOOK_UP = 0.14; // and the view with it
const CROUCH = 0.08; // m the seat dips as you crouch to push off
const FAR = 8; // m: a broom further off than this comes from this far, the way it lay
const FOV_GAIN = 14; // degrees the view opens flat out
const LOOK = 0.0032; // radians a pixel of drag
const LOOK_BACK = 1.6; // how quickly a free look comes home (1/s)
const STICK_FAST = 0.92; // the stick pushed past this is flat out
const LAG = 7; // how quickly the view comes round to the broom’s heading and bank (1/s)

// at your right hand, its handle the way you face, lying on its brush (play/air.js lays the lawn's
// broom there too, so the one you got off and the one that lies are in the one place)
export const layOf = ([x, y, z], walkYaw) => ({ p: [x + Math.cos(walkYaw) * 0.6, y + 0.12, z - Math.sin(walkYaw) * 0.6], yaw: walkYaw + Math.PI });
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

export function inputOf(snap, touch = { x: 0, y: 0 }) {
  const on = (name) => Boolean(snap?.action?.(name));
  const sx = touch?.x ?? 0;
  const sy = touch?.y ?? 0;
  return {
    fwd: Math.max(-1, Math.min(1, (on('forward') ? 1 : 0) - (on('back') ? 1 : 0) - sy)),
    side: Math.max(-1, Math.min(1, (on('right') ? 1 : 0) - (on('left') ? 1 : 0) + sx)),
    // (on touch, the Up and Down buttons and Catch, held: `touch.rise`, `.sink`, `.catch`)
    up: on('rise') || touch?.rise ? 1 : 0,
    down: on('sink') || touch?.sink ? 1 : 0,
    boost: on('run') || Math.hypot(sx, sy) > STICK_FAST,
    catch: on('act') || Boolean(touch?.catch),
  };
}

// the wind in your ears: a band of noise, its loudness and its pitch the pace
function createWind(rt) {
  let src = null;
  let filter = null;
  let gain = null;
  const start = () => {
    const ac = rt?.audio?.context?.();
    const out = rt?.audio?.bus?.();
    if (!ac || !out || ac.state === 'closed' || src) return;
    const n = ac.sampleRate * 2;
    const buf = ac.createBuffer(1, n, ac.sampleRate);
    const d = buf.getChannelData(0);
    let s = 9001;
    let last = 0;
    for (let i = 0; i < n; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      // (a little brown in it: wind, not hiss)
      last = last * 0.96 + ((s / 0x7fffffff) * 2 - 1) * 0.2;
      d[i] = last * 3;
    }
    src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.7;
    filter.frequency.value = 300;
    gain = ac.createGain();
    gain.gain.value = 0.0001;
    src.connect(filter).connect(gain).connect(out);
    src.start();
  };
  return {
    start,
    set(k) {
      if (!src) return;
      const t = rt.audio.context().currentTime;
      gain.gain.setTargetAtTime(0.0001 + 0.11 * k * k, t, 0.12);
      filter.frequency.setTargetAtTime(260 + 1300 * k, t, 0.15);
    },
    stop() {
      if (!src) return;
      try {
        src.stop();
      } catch {
        // (already stopped)
      }
      src.disconnect();
      src = null;
    },
  };
}

export function createBroom({ rt, scene, camera, house, floorAt = () => 0, level = -Infinity, solids = [], bounds = null, space = null, feel = null, reduced = false, cards = null } = {}) {
  let rider = null;
  let driven = null; // a bot’s input, in place of the keys’ (drive())
  let ride = newRide('ride'); // getting on, riding, getting off (rules/ride.js)
  // where you got on or came down, the way you face, how high the seat was as you touched down,
  // and where the broom lay (or will lie)
  const stage = { at: [0, 0, 0], yaw: 0, gap: BROOM.clear, lay: new THREE.Vector3(), layQ: new THREE.Quaternion() };
  const fromEye = new THREE.Vector3(); // where the eye was as you got on, and which way it looked
  const fromView = new THREE.Quaternion();
  let lookYaw = 0;
  let lookPitch = 0;
  let lookRest = 0;
  const baseFov = camera.fov;
  const wind = createWind(rt);

  // the broom you sit on: the stand-in (or Lane B’s model, props.js), its
  // seat at the group’s origin, the handle forward
  const group = new THREE.Group();
  const broom = makeProp('broom', { house, rt });
  broom.position.z = -BROOM_FORM.seat;
  group.add(broom);
  group.visible = false;
  group.userData.broom = broom;
  scene.add(group);
  const stirrups = broom.userData.parts?.stirrups ?? [];
  // the broom in the seat’s frame: under you, or held at your right side
  const UNDER = new THREE.Vector3(0, 0, -BROOM_FORM.seat);
  const HELD_AT = new THREE.Vector3(...HELD.at);
  const HELD_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(HELD.tilt, 0, 0));
  const NONE = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _gq = new THREE.Quaternion();
  // (how high the shaft comes under you stood astride: just under the hips, as tall as you stand)
  const astrideAt = () => Math.max(0.3, (group.userData.hips ?? 0.66) * 0.86);
  const solidsOf = space ? space.solids : solids.map((s) => (s.at ? { x: s.at[0], z: s.at[1], r: s.r } : s));
  // the floor to the broom: the ground, or the water’s top (you skim a lake, you don’t land in it); the air’s, given one
  const floor = space ? space.floor : (x, z) => Math.max(floorAt(x, z), level + 0.2);
  const wet = space ? () => false : (x, z) => floorAt(x, z) < level - 0.25;
  const flying = space ? { floorAt: floor, solids: solidsOf, steep: space.steep, edge: space.edge, glide: true } : { floorAt: floor, solids: solidsOf };
  let landedY = null;
  const view = new THREE.Quaternion(); // (the view as it is, a moment behind the broom)
  const want = new THREE.Quaternion();
  let viewSet = false;

  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const eye = new THREE.Vector3();
  // the broom where getting on or off has it: from where it lay up to your hand, from your hand
  // under you, and back (the lying place is the world’s, the hand’s and the seat’s the seat’s own)
  function place(w) {
    if (w.held >= 1 || w.under > 0) {
      broom.position.lerpVectors(HELD_AT, UNDER, w.under);
      // (a little arc as it comes under you, so the shaft clears your leg)
      broom.position.y += Math.sin(Math.PI * w.under) * 0.1;
      broom.quaternion.slerpQuaternions(HELD_Q, NONE, w.under);
    } else {
      _p.copy(HELD_AT).applyMatrix4(group.matrixWorld);
      group.getWorldQuaternion(_gq);
      _q.copy(_gq).multiply(HELD_Q);
      _p.lerpVectors(stage.lay, _p, w.held);
      _p.y += Math.sin(Math.PI * w.held) * 0.35;
      broom.position.copy(group.worldToLocal(_p));
      broom.quaternion.slerpQuaternions(stage.layQ, _q, w.held).premultiply(_gq.invert());
    }
    // the stirrups folded along the shaft till you ride (play/ride.js puts them under your feet)
    for (const pivot of stirrups) {
      pivot.position.z = BROOM_FORM.bound + 0.1;
      pivot.rotation.x = BROOM_FORM.folded + (0.5 - BROOM_FORM.folded) * w.lift;
    }
  }

  function show(r, dt) {
    group.visible = true;
    ride = stepRide(ride, dt);
    const staged = ride.phase === 'mount' || ride.phase === 'dismount';
    const w = partsOf(ride);
    let ground = r.gap ?? Infinity;
    // (climbing, the nose up and the view with it; sinking, both down: where you’re going)
    const rise = reduced ? 0 : Math.max(-1, Math.min(1, (r.vy ?? 0) / 8));
    if (staged) {
      // stood where you got on or came down, level, the seat as high as getting on or off has it
      const a = astrideAt();
      ground = ride.phase === 'mount' ? a + (BROOM.hop - a) * w.lift - CROUCH * w.crouch : a + (stage.gap - a) * w.lift;
      e.set(0, stage.yaw, 0, 'YXZ');
      group.quaternion.setFromEuler(e);
      group.position.set(stage.at[0], stage.at[1] + ground, stage.at[2]);
    } else {
      // the broom: its yaw, the nose down as you lean, rolled into the bank
      // (the broom’s right is −x as it faces +z: a bank right is a roll up of +x)
      e.set(r.lean * 0.6 - rise * PITCH, r.yaw, r.bank * 0.7 + (r.roll ?? 0), 'YXZ');
      group.quaternion.setFromEuler(e);
      group.position.set(r.p[0], r.p[1], r.p[2]);
    }
    group.updateMatrixWorld(true);
    place(w);
    group.userData.ride = { phase: ride.phase, parts: w, ground };
    // the eye, over the seat and a little behind, rolled with the broom
    eye.set(0, EYE, -BACK).applyQuaternion(group.quaternion).add(group.position);
    // a free look, easing home once let go
    lookRest += dt;
    if (lookRest > 0.4) {
      const k = Math.exp(-LOOK_BACK * dt);
      lookYaw *= k;
      lookPitch *= k;
    }
    e.set(-0.1 - r.lean * 0.35 + rise * LOOK_UP + lookPitch, (staged ? stage.yaw : r.yaw) + Math.PI + lookYaw, reduced || staged ? 0 : -r.bank * 0.45 + (r.roll ?? 0), 'YXZ');
    want.setFromEuler(e);
    if (ride.phase === 'mount') {
      // up from where you stood to the seat, the look coming round to the broom’s
      const k = ease(ride.t / MOUNT_T);
      eye.lerpVectors(fromEye, eye, k);
      view.slerpQuaternions(fromView, want, k);
    } else if (ride.phase === 'dismount') {
      // and down to where you’ll stand, looking the walk’s way, level
      const k = ease(ride.t / DISMOUNT_T);
      eye.lerp(_p.set(stage.at[0], stage.at[1] + WALK.eye, stage.at[2]), k);
      e.set(0, stage.yaw - Math.PI, 0, 'YXZ');
      view.slerpQuaternions(want, _q.setFromEuler(e), k);
    } else if (!viewSet || reduced || r.roll) view.copy(want);
    // (a moment behind: none under reduced motion, nor in a tumble, which is the tumble’s own)
    else view.slerp(want, 1 - Math.exp(-LAG * dt));
    viewSet = true;
    camera.position.copy(eye);
    camera.quaternion.copy(view);
    // the view opens with the pace, the wind rises with it
    const k = Math.min(1, r.spd / BROOM.top);
    if (feel?.setBaseFov) feel.setBaseFov(baseFov + (reduced ? 0 : FOV_GAIN * k));
    else {
      camera.fov = baseFov + (reduced ? 0 : FOV_GAIN * k);
      camera.updateProjectionMatrix();
    }
    wind.set(k);
    // motes of the air ahead, still in the world, so they stream past
    if (cards && r.spd > 6 && !reduced) {
      const n = Math.random() < (r.spd / BROOM.top) * dt * 90 ? 2 : 0;
      for (let i = 0; i < n; i++) {
        const ahead = 8 + Math.random() * 14;
        const side = (Math.random() - 0.5) * 9;
        const up = (Math.random() - 0.5) * 5;
        const fx = Math.sin(r.yaw);
        const fz = Math.cos(r.yaw);
        cards.spawn({
          p: [r.p[0] + fx * ahead + fz * side, r.p[1] + 0.8 + up, r.p[2] + fz * ahead - fx * side],
          v: [0, 0, 0],
          life: 1.4,
          size: 0.035,
          colour: new THREE.Color(0.7, 0.75, 0.8).multiplyScalar(0.5),
          drag: 0,
        });
      }
    }
  }

  return {
    get riding() {
      return Boolean(rider);
    },
    // (the broom as it's drawn: its seat at the group's origin)
    seat: group,
    get rider() {
      return rider;
    },
    set rider(r) {
      rider = r;
    },
    get landedY() {
      return landedY;
    },
    // up you get: from where you stand, facing the walk’s way, the broom coming to your hand from
    // where it lay (from FAR off at most, the way it lay), or flying in from your right
    mount([x, z], walkYaw, from = null) {
      const y = floor(x, z);
      rider = { ...mountRider({ x, y, z, yaw: walkYaw + Math.PI }), ev: [] };
      ride = newRide('mount');
      stage.at = [x, y, z];
      stage.yaw = walkYaw + Math.PI;
      if (from?.isObject3D) {
        from.updateMatrixWorld(true);
        from.matrixWorld.decompose(stage.lay, stage.layQ, _p);
        _p.set(x, y, z);
        const far = stage.lay.distanceTo(_p);
        if (far > FAR) stage.lay.sub(_p).multiplyScalar(FAR / far).add(_p);
      } else {
        stage.lay.set(x + Math.cos(walkYaw) * 4, y + 2.5, z - Math.sin(walkYaw) * 4);
        stage.layQ.setFromEuler(e.set(0, stage.yaw, 0, 'YXZ'));
      }
      fromEye.copy(camera.position);
      fromView.copy(camera.quaternion);
      lookYaw = lookPitch = 0;
      viewSet = false;
      wind.start();
      show(rider, 0);
      return rider;
    },
    show,
    // a drag looks about without steering
    look(dx, dy) {
      lookYaw = Math.max(-1.3, Math.min(1.3, lookYaw - dx * LOOK));
      lookPitch = Math.max(-0.9, Math.min(0.7, lookPitch - dy * LOOK));
      lookRest = 0;
    },
    step(dt, snap, touch) {
      if (!rider) return null;
      const drag = snap?.pointer?.drag;
      if (drag && (drag.dx || drag.dy)) this.look(drag.dx, drag.dy);
      // (getting on, the keys wait till you are up; getting off, till you stand)
      if (ride.phase === 'mount') {
        show(rider, dt);
        return { ev: [] };
      }
      if (ride.phase === 'dismount') {
        show(rider, dt);
        if (ride.phase !== 'off') return { ev: [] };
        const out = { landed: [stage.at[0], stage.at[2]], yaw: stage.yaw - Math.PI, ev: [] };
        this.off();
        return out;
      }
      const gap = rider.gap ?? BROOM.clear;
      rider = stepBroom(rider, driven ?? inputOf(snap, touch), dt, flying);
      // inside the world’s edge (the air’s is its wind, in the rules)
      if (bounds && !space) {
        const p = rider.p;
        const x = Math.max(bounds.x0, Math.min(bounds.x1, p[0]));
        const z = Math.max(bounds.z0, Math.min(bounds.z1, p[2]));
        if (x !== p[0] || z !== p[2]) rider = { ...rider, p: [x, p[1], z], spd: rider.spd * 0.9 };
      }
      if (rider.mode === 'ground') {
        // down on the water: up again, you skim it
        if (wet(rider.p[0], rider.p[2]))
          rider = {
            ...rider,
            mode: 'air',
            p: [rider.p[0], floor(rider.p[0], rider.p[2]) + BROOM.clear, rider.p[2]],
          };
        else {
          // down: off you get, here, and the broom laid at your feet (step() says so once you stand)
          landedY = rider.p[1];
          ride = newRide('dismount');
          stage.at = [...rider.p];
          stage.yaw = rider.yaw;
          stage.gap = Math.max(0.2, Math.min(BROOM.hop, gap));
          const lay = layOf(stage.at, rider.yaw - Math.PI);
          stage.lay.fromArray(lay.p);
          stage.layQ.setFromEuler(e.set(0, lay.yaw, 0, 'YXZ'));
          show(rider, 0);
          return { ev: rider.ev };
        }
      }
      show(rider, dt);
      return { ev: rider.ev };
    },
    // off the broom: it is put away (the play lays one where you stand)
    // the check’s bot flies it: rules/flight.js’s input, or null for the keys again
    drive(input) {
      driven = input;
    },
    off() {
      rider = null;
      driven = null;
      ride = newRide('ride');
      group.visible = false;
      wind.stop();
      if (feel?.setBaseFov) feel.setBaseFov(baseFov);
      else {
        camera.fov = baseFov;
        camera.updateProjectionMatrix();
      }
    },
    group,
    dispose() {
      wind.stop();
      scene.remove(group);
      group.traverse((o) => o.geometry?.dispose?.());
    },
  };
}
