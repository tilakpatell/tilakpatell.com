// The moving part of sceneLanding. The map steers and draws the same
// ship on the brief dives and the longer descent into a prepared world.
// Each holds its last view until the scene gets word from the page.
import * as THREE from 'three';
import { DIVE, roughen } from '../entry';
import { headingTo } from '../ship';
import { entryView } from './entryCamera';

const AHEAD = 0.08; // seconds on along the way down: the way it's going
// The first EASE_IN.T seconds of a dive the ship comes round onto its way down from how it was
// flying, its lean and its bank let go, as a pilot rolls out into a dive: nothing jumps on the
// frame the air takes it. Its speed, which the chase camera stands back by, eases onto the
// way's over EASE_IN.speedTau seconds (to 1/e), so the camera doesn't lurch in or out. Its heading,
// with the way nearly straight up or down, is held, eased round as the way levels (EASE_IN.level:
// the share of the way along the level under which it's held): no spin about the vertical
export const EASE_IN = { T: 0.45, speedTau: 0.3, level: 0.25 };
// s at most the show is stepped in one frame: the way down is on the wall clock, and so is the show,
// its streaks shed and its clouds rushing by the time that passed (a frame's capped dt, under twenty
// frames a second, ran them slow against the ship); a stall's worth (a hidden tab, a hitch) is cut
// down to this, its streaks held to the pool as ever
export const SHOW_STEP = 0.25;
// how hard the air shakes the camera at the show's most (entry.js's fx.shake, 0 … 1), as the
// scene's shake: its trauma, so a shake of 0.4 moves it 0.16 of its most, a rumble, not a jolt
const RUMBLE = 0.4;
const smooth01 = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const turnTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

// The dive held for its ground (hold(), the one-shot way down): past the way's end the ship flies on
// round the planet at the height it came down to, slowly (`drift` rad/s; `bare` of it with no air, where
// it's seen standing off over the ground), eased in over `driftIn` s, and shows the chase and the
// engines a share of the speed it came in at (`cruise`), not the crawl it makes. `most`: s a hold
// lasts at most past its hand-off before it is given up as any dive is (a ground that never came)
// `stall`: s a hold is kept past the last word that its ground is still coming (sceneLanding.js's keep(), the
// page's, as the world made behind it tells its progress); `frame`: s of the hold's clock one frame may spend, so
// a frame the browser was held in (a driver compiling the ground's program) is no stall
export const HELD = { drift: 0.045, bare: 0.2, driftIn: 1.2, cruise: 0.55, most: 150, stall: 20, frame: 1 };

export function createEntryGlide({ way, ship, setShip, model, camera, map, show, holder, roar, rumble, keyWay, keyLight }) {
  const zero = new THREE.Vector3();
  const aligned = new THREE.Matrix4();
  const tangent = new THREE.Vector3();
  const step = new THREE.Vector3();
  const shipV = new THREE.Vector3();
  const upV = new THREE.Vector3();
  const sunV = new THREE.Vector3();
  const holdQ = new THREE.Quaternion();
  const keyC = new THREE.Color();
  const atV = new THREE.Vector3();
  const lookV = new THREE.Vector3();
  const mapQ = new THREE.Quaternion();
  const bodyQ = new THREE.Quaternion();
  const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) };
  const wantQ = new THREE.Quaternion();
  const shipQ = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const NO_TURN = new THREE.Quaternion();

  // Where the ship is t seconds into its dive, in the planet's frame: down its way, and, held for
  // its ground past the way's end, on round the planet from there the way it was heading, at the
  // height it came down to (HELD.drift, eased in: nothing jumps as the way ends)
  const driftAxis = new THREE.Vector3();
  const driftP = new THREE.Vector3();
  const driftN = new THREE.Vector3();
  const pathAt = (d, t) => {
    const T = d.path.T;
    const end = d.path.at(Math.min(t, T));
    if (!d.hold || !(t > T) || !d.spot) return end;
    const over = t - T;
    const rate = (d.frame ? 0.003 : HELD.drift) * (d.air?.airless ? HELD.bare : 1);
    // (the angle flown: the rate eased in over driftIn, a smooth step's integral)
    const k = Math.min(1, over / HELD.driftIn);
    const angle = rate * (over < HELD.driftIn ? HELD.driftIn * (k * k * k - (k * k * k * k) / 2) : over - HELD.driftIn / 2);
    driftAxis.set(...end.n).cross(driftP.set(...d.spot.f));
    if (driftAxis.lengthSq() < 1e-12) return end;
    driftAxis.normalize();
    driftP.set(...end.p).applyAxisAngle(driftAxis, angle);
    driftN.set(...end.n).applyAxisAngle(driftAxis, angle);
    return { ...end, p: [driftP.x, driftP.y, driftP.z], n: [driftN.x, driftN.y, driftN.z] };
  };

  // the ship down the way, its nose along it, at the speed the step makes; its model placed
  // there; the show round the planet's middle, seen from where the camera is
  const glide = (d, tau, t) => {
    // (the time the wall clock has moved since the last frame drawn: what the show and the speed shown step by)
    const dt = d.last ? Math.min(SHOW_STEP, Math.max(0, tau - d.last.tau)) : 0;
    const shot = d.frame;
    if (shot?.still) d.heldAt ??= tau;
    const at = shot ? shot.travel * d.path.T + (shot.still ? tau - d.heldAt : 0) : tau;
    const a = pathAt(d, at);
    const b = pathAt(d, shot && !shot.still ? Math.min(d.path.T, at + AHEAD) : at + AHEAD);
    step.set(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
    if (step.lengthSq() > 1e-14) way.copy(step).normalize();
    else if (shot) way.set(...d.spot.f);
    upV.set(...a.n);
    const x = d.at[0] + a.p[0];
    const y = d.at[1] + a.p[1];
    const z = d.at[2] + a.p[2];
    const gap = d.last ? tau - d.last.tau : 0;
    const speed = d.last && gap > 1e-6 ? Math.hypot(x - d.last.x, y - d.last.y, z - d.last.z) / gap : (d.last?.speed ?? d.speed);
    d.last = { x, y, z, tau, speed };
    // (held past the way's end, the chase and the engines are shown a flying speed, not the drift's crawl)
    const flown = d.hold && (shot ? shot.still : tau > d.path.T) ? Math.max(speed, HELD.cruise * d.speed) : speed;
    // (the speed shown, eased: a frame's step is the way's, and the way's pace changes as it bends)
    d.shown += (flown - d.shown) * (1 - Math.exp(-Math.max(0, dt) / EASE_IN.speedTau));
    const s = ship();
    // its nose along the way; its heading held where the way's nearly up or down
    const level = Math.hypot(way.x, way.z);
    if (level > 1e-6) d.heading = turnTo(d.heading, headingTo(way.x, way.z), Math.min(1, level / EASE_IN.level));
    const heading = d.heading;
    const pitch = Math.asin(Math.max(-1, Math.min(1, way.y)));
    // and come round onto it from how it was flying
    const k = d.skip ? 1 : smooth01(tau / EASE_IN.T);
    const m = model();
    if (shot) wantQ.setFromRotationMatrix(aligned.lookAt(zero, way, upV));
    else wantQ.setFromEuler(euler.set(pitch, heading, 0, 'YXZ'));
    let turn = { heading, pitch, bank: 0 };
    if (shot || (d.from.q && k < 1)) {
      if (d.from.q && k < 1) shipQ.slerpQuaternions(d.from.q, wantQ, k);
      else shipQ.copy(wantQ);
      euler.setFromQuaternion(shipQ, 'YXZ');
      // (its heading kept whole turns on from where it was, as the flight keeps it)
      const was = s?.heading ?? heading;
      turn = { heading: turnTo(was, euler.y, 1), pitch: euler.x, bank: -euler.z };
    } else shipQ.copy(wantQ);
    // (come in too fast: the air throws it about, a roll it fights and a nose it can’t hold still)
    if (d.why === 'hot') turn = { ...turn, bank: turn.bank + 0.3 * Math.sin(tau * 7.1) + 0.12 * Math.sin(tau * 13.3 + 1), pitch: turn.pitch + 0.06 * Math.sin(tau * 11.2 + 2) };
    const lean = d.from.lean * (1 - k);
    if (s) setShip({ ...s, x, y, z, ...turn, speed: d.shown, vy: way.y * d.shown, lift: 0, rate: 0, tipRate: 0, rollRate: 0, lean });
    if (m) {
      m.group.position.set(x, y, z);
      m.group.rotation.set(turn.pitch, turn.heading, -turn.bank, 'YXZ'); // (as the flight turns it)
      if (m.pivot) {
        if (d.from.pivot && k < 1) m.pivot.quaternion.slerpQuaternions(d.from.pivot, NO_TURN, k);
        else m.pivot.quaternion.identity();
      }
      m.update?.(t);
    }
    if (!show) return;
    atV.set(...d.at);
    holder.position.copy(atV);
    if (shot) {
      tangent.copy(way).addScaledVector(upV, -way.dot(upV)).normalize();
      const v = entryView(shot, { ship: shipV.set(x, y, z), up: upV, forward: tangent, size: d.size, aspect: camera?.aspect || 1, radius: d.r, altitude: a.h });
      d.view = v;
      cam.look.copy(v.target).sub(atV);
      cam.pos.set(0, 0, v.dist).applyQuaternion(v.quat).add(cam.look);
      cam.up.set(0, 1, 0).applyQuaternion(v.quat);
    } else if (camera && map) {
      // (the camera in the map's frame, which a drag turns, from the planet's middle)
      map.updateWorldMatrix(true, false);
      camera.getWorldPosition(cam.pos);
      lookV.copy(cam.pos).add(camera.getWorldDirection(step));
      map.worldToLocal(cam.pos).sub(atV);
      map.worldToLocal(cam.look.copy(lookV)).sub(atV);
      cam.up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(bodyQ)).applyQuaternion(map.getWorldQuaternion(mapQ).invert());
    }
    // (past the hand-off the show holds at its white-out, from the hand-off's own frame however late it
    // reads it: the page's fade comes up over it, and the cloud mustn't clear onto the ground under the
    // fade meanwhile: entry.js's diveHeldFx)
    const fx = shot ? entryLight(d, tau) : d.fx(tau);
    d.shownFx = fx;
    // (the light the planet and the ship are lit by, the scene's key, turned into the planet's frame: the
    // cloud's sun and its shadow past the terminator; the body's own star only where the scene gives none)
    let sun = keyWay ? keyWay(sunV) : null;
    if (sun) sun.applyQuaternion(holder.getWorldQuaternion(holdQ).invert());
    else if (d.sun) sun = sunV.set(...d.sun);
    show.update(dt, { ship: shipV.set(...a.p), dir: way, up: upV, size: d.size, cam, fx, t: tau, sun, light: keyLight ? keyLight(keyC) : null });
    roar(fx.burn + 0.45 * fx.cloud);
    rumble(fx.shake * RUMBLE); // (the air shaking the camera a little as it's heard)
  };

  // On the long way in the air and the camera follow the same clock.
  // The ship comes out under the deck for the view of the ground. With
  // no air only the final braking glare covers the change of scene.
  const entryLight = (d, tau) => {
    const e = d.frame.entry;
    const fade = d.release == null ? 0 : smooth01((tau - d.release) / DIVE.thicken);
    if (!e) return { burn: 0, cloud: 0, white: fade, shake: 0 };
    const burn = e.plasma * d.air.burn;
    const cloud = e.inCloud * d.air.deck;
    // (the murk is main's medium, the cloud thick round the ship (entryCloud.js): there only while the
    // ship is in its deck, so the wide shot and the held site are seen through clear air)
    const murk = 0.9 * cloud;
    const white = fade + (1 - fade) * 0.035 * cloud;
    const shake = Math.min(1, e.buffet * (0.7 + d.air.gust) * d.air.burn);
    const fx = { burn, cloud, murk, white, shake };
    return d.why === 'hot' ? roughen(fx, tau, d.air.burn) : fx;
  };

  return glide;
}
