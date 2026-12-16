// The planet flight's landing, as rules: setting the ship down on a
// generated planet's flat ground, getting out and walking it with the
// universe's walk, getting back in, and lifting off, to fly on or to climb
// out to orbit of that planet. Pure: it reads the flight's keys
// (./keys.js), the ship's rules, the touchdown's (lib/land/flight/
// touchdown.js) and the universe's walk through its light face, and draws
// nothing (./walker.js draws the walker, module.js binds and steps by
// phase).
//
// The phases: 'fly' (the module flies the ship as ever; this only reads L
// and T), 'land' (landPath on the wall clock), 'down' (parked), 'walk' (out
// of the ship, on foot), 'lift' (liftPath, bound for 'fly' or 'leave') and
// 'leave' (it climbs on, touchdown.js's climbOn, while the page makes the map behind it and goes
// back to the universe: ./ascent.js).
// A pilot may also let the ship down by hand (touch): hovered slow and level
// onto dry flat ground (flightRules.js's settles, touchdown.js's flatUnder),
// it settles there (touchPath) through 'land' as L's does, and is parked.
// Parked, S (or the down arrow) rises straight up into a hover (risePath,
// bound for 'fly' at a standstill), R or Shift lifts off and climbs away as
// ever, and T leaves for orbit.
//
// 'arrive' comes first, when the page came in from the universe's dive with an
// arrival (./arrive/plan.js's: out of the cloud and level, a crash, a skim):
// the arrival's own path on the wall clock, no key acting, the HUD offering
// nothing; at its end it hands over to 'fly', or to 'down' parked at a
// crash's rest. A crash hands over the moment it is at rest, its camera's glide
// playing on behind the wreck's own buttons until anything is pressed; a skim
// from its `still` on any input. parkAt
// starts 'down' at a pose straight away (a crash with motion calmed).
//
// Every path runs on the wall clock (`now`, seconds), so it takes as long at
// a frame or two a second as at sixty. A key acts on its press
// (snap.pressed), once, never while held, and so does the touch throttle
// (`touch` going from nothing to on).
//
// Who lands: `walkable`, a generated planet with ground (a gas giant's deck
// is cloud); `canLeave`, a generated place, which has an orbit to go back
// to; the fifty named worlds have neither, and fly with exactly their keys.
// `climbOut`: a flight entered from the universe leaves it by climbing past
// LEAVE.alt; one reached by a link keeps an open sky and leaves by T or the
// Menu's Take off.
//
//   LEAVE_FADE → s: the cover's fade on the way out
//   BOARD → m from the ship's middle to get back in; STEP_OUT → { side, back } m: where you get out
//   flyKeys({ walkable, canLeave }), DOWN_KEYS, WALK_KEYS, WALK_AXES: the keys by phase
//   pressed(snap, codes) → whether one of them went down since the last frame
//   walkInput(snap, jump) → { move, turn, strafe, run, jump }: the walk's input, the stick added in
//   createFlightLanding({ spec, field, groundAt, footing, walkable, canLeave, climbOut, tell, who, solidsAt, now })
//   (solidsAt(x, z, y) → [{ x, z, r }]: what stands round a walker there, walked round as the parked ship is)
//     → { phase, keys() → { keys, axes }, step(ship, snap, dt, touch) → { ship, walker, place },
//         arrive(arrival) → boolean (begun: 'arrive'), arriving() → { t, beat, camera } | null, parkAt(ship),
//         land(ship?) → [x, z] | null, touch(ship) → boolean, out(), board(), takeoff(), rise() → boolean,
//         teleport(x, z), at() → [x, y, z] | null, walker, info() → { phase, can: { land, out, in, takeoff, leave, rise, take },
//         back: { dist } | null, ship } }
//   turn(yaw): out on foot, the walker turned by the pointer (radians, + right)
//   yaw() → radians: which way the walker faces, worked out with at() (footing.yaw's)
//   mate, mateAt() → [x, y, z] | null, mateYaw(): the other one of the crew, out with you, following by the
//   pair's rules (lib/pair.js); swapPair() → whether you now play him, the one left where you stood
//   `place` and at() are where the walker is ([x, y, z] in metres, footing.at's,
//   read-only), worked out once as it's put down or steps, for all that reads
//   it: the way back, the origin, the ground, the figure and the camera.
//   It tells 'landing' (info) when it changes (a new phase at once, the rest
//   at most four times a second), 'toast' { text } and 'leave' (once). Nowhere
//   flat under L is its line alone (LAND_WORDS.rough): the HUD keeps its L.

import { AXES, KEYS, SHARED_KEYS } from './keys';
import { SHIP, settles } from './flightRules';
import { CAPITAL, capitalLift } from './arrive/capital';
import { TOUCH_SLOPE, canLand, climbOn, flatSpot, flatUnder, landPath, leaving, liftPath, risePath, touchPath } from '../../../lib/land/flight/touchdown';
import { LAND_WORDS, createJump } from '../../universe/shared/foot';
import { turned } from '../../../lib/footCamera';
import { PAIR, behindOf, clearOfDoors, followPace, pairMode, steerTurn } from '../../../lib/pair';

export const LEAVE_FADE = 0.6;
const NONE = [];
export const BOARD = 14;
export const STEP_OUT = { side: 9, back: 2 };

const PARKED_R = 6; // m round the ship's middle the walker goes round
const CAN = { land: 1, out: 2, in: 4, takeoff: 8, leave: 16, rise: 32, take: 64 }; // the HUD's buttons, as bits (take: an arrival's stick may be had)
export const TOUCH_WORDS = { down: 'Touched down.', rise: 'Rise' };
const TELL_EVERY = 0.25; // s between the HUD's 'landing' events, a phase change aside
const ROUGH_EVERY = 4; // s between “too rough” as a pilot skims ground it won't set down on

export const flyKeys = ({ walkable, canLeave }) => ({ ...KEYS, ...SHARED_KEYS, ...(walkable ? { land: ['KeyL'] } : null), ...(canLeave ? { takeoff: ['KeyT'] } : null) });
export const DOWN_KEYS = { out: ['KeyG'], takeoff: ['KeyT'], faster: KEYS.faster, rise: ['KeyS', 'ArrowDown'] };
// (as the universe walks: universe/scene.js's FOOT_KEYS)
export const WALK_KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  stepL: ['KeyQ'],
  stepR: ['KeyE'],
  run: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  board: ['KeyG'],
  // (the other one of the crew, and the gun: ./module.js acts on them, ./walker.js's)
  swap: ['KeyX'],
  shoot: ['KeyF'],
};
export const WALK_AXES = { move: ['back', 'forward'], turn: ['left', 'right'], strafe: ['stepL', 'stepR'] };

export const pressed = (snap, codes) => codes.some((c) => snap?.pressed?.has?.(c) === true);

const clamp = (v) => Math.max(-1, Math.min(1, v));
// (the stick as it flies the ship: up, y < 0, is on; to the side turns)
export function walkInput(snap, jump) {
  const stick = snap?.stick ?? { x: 0, y: 0 };
  const pad = snap?.pad;
  jump.hold(snap?.action?.('jump') || pad?.a);
  return {
    move: clamp((snap?.axis?.('move') ?? 0) - stick.y - (pad?.ly ?? 0)),
    turn: clamp((snap?.axis?.('turn') ?? 0) + stick.x + (pad?.rx ?? 0)),
    strafe: clamp((snap?.axis?.('strafe') ?? 0) + (pad?.lx ?? 0)),
    run: Boolean(snap?.action?.('run') || pad?.l3),
    jump: jump.press,
  };
}

export function createFlightLanding({ spec, field, groundAt, footing, walkable = false, canLeave = false, climbOut = false, tell = () => {}, who = () => null, crew = () => null, solidsAt = () => NONE, now = () => performance.now() / 1000 }) {
  let phase = 'fly';
  let seen = null; // the ship as last stepped: what the buttons act on
  let path = null; // the landing's or the lift's, begun at `began`
  let began = 0;
  let after = 'fly'; // where a lift goes
  let rest = null; // the ship, parked
  let walker = null; // the universe's walker, out of the ship
  let place = null; // where it is, footing.at's: worked out once each time it's put or steps
  // the other one of the crew, out with you and carrying on by himself (lib/pair.js): set down once the
  // crew is known (the walker's figure loaded), stepped by the pair's rules, aboard when you are
  let mate = null;
  let matePlace = null;
  let pace = {};
  let left = false;
  let roughAt = -Infinity; // when “too rough” was last said
  let arrival = null; // the way in flown (./arrive/plan.js's), while 'arrive'
  let arriveT = 0; // its seconds, as the last step had them
  // a crash handed over at its rest: its camera's glide round onto the wreck plays on into 'down'
  // until it ends or anything is pressed ({ arrival, began })
  let tail = null;
  const jump = createJump();
  // what the HUD was last told, field by field (info's, the way back's metres to a tenth)
  const told = { phase: null, can: -1, back: null, ship: null };
  let since = Infinity;
  let touched = 0; // the touch throttle, as the last step had it
  const around = [{ x: 0, z: 0, r: PARKED_R }]; // what the walker goes round: the parked ship

  const go = (next) => {
    phase = next;
    if (next !== 'down') tail = null; // (the crash's camera lets go as the wreck is left)
    if (next === 'leave' && !left) {
      left = true;
      tell('toast', { text: LAND_WORDS.leaving(spec.name) });
      tell('leave', {});
    }
  };
  let facing = 0; // which way it faces, footing.yaw's, worked out with `place`
  let mateFacing = 0;
  const put = (w) => {
    walker = w;
    place = w ? footing.at(w) : null;
    facing = w ? footing.yaw(w) : 0;
  };
  const putMate = (w) => {
    mate = w;
    matePlace = w ? footing.at(w) : null;
    mateFacing = w ? footing.yaw(w) : 0;
    if (!w) pace = {};
  };
  // the way out of the ship, kept clear: he never stands where you would step out or back in
  const hatch = () => {
    const s = Math.sin(rest.yaw);
    const c = Math.cos(rest.yaw);
    const side = STEP_OUT.side + (rest.capital ? CAPITAL.beam / 2 : 0);
    return { x: rest.x - c * side + s * STEP_OUT.back, z: rest.z + s * side + c * STEP_OUT.back, r: 1 };
  };
  // his step: to his spot behind you (the other side, or further back, where that is the hatch), at the
  // pair's pace, turned toward it as he goes and toward the way you face once there
  const stepMate = (dt) => {
    if (!crew()?.mate) return putMate(null);
    const yaw = facing;
    const me = { x: place[0], z: place[2] };
    if (!mate) {
      const s = behindOf(me, yaw, 1);
      putMate(footing.stand(s.x, s.z, yaw));
    }
    const at = { x: matePlace[0], z: matePlace[2] };
    const spot = clearOfDoors([behindOf(me, yaw, -1), behindOf(me, yaw, 1), behindOf({ x: me.x + Math.sin(yaw) * PAIR.behind, z: me.z + Math.cos(yaw) * PAIR.behind }, yaw, -1)], [hatch()]);
    const gap = Math.hypot(spot.x - at.x, spot.z - at.z);
    const p = followPace(gap, pace);
    pace = p.st;
    // (no foe walks a generated planet: he follows or holds; footScene.js's pair fights and hides)
    const mode = pairMode({ lead: 'walk', gap });
    const moving = mode === 'follow' || p.move > 0;
    const myYaw = mateFacing;
    const turn = moving ? steerTurn(myYaw, spot.x - at.x, spot.z - at.z) : steerTurn(myYaw, -Math.sin(yaw), -Math.cos(yaw), 1.5);
    const move = moving ? (Math.abs(turn) >= 0.8 ? Math.min(p.move, 0.3) : p.move) : 0;
    // (round the ship and you, as you go round the ship)
    const by = [...around, { x: me.x, z: me.z, r: 0.45 }];
    putMate(footing.step(mate, { move, turn, strafe: 0, run: p.run, jump: false }, dt, by));
  };
  const dist = () => {
    const door = rest.capital ? hatch() : rest;
    return Math.hypot(place[0] - door.x, place[2] - door.z);
  };
  const near = () => Boolean(walker && rest) && dist() <= BOARD;

  const land = (ship = seen) => {
    if (phase !== 'fly' || !walkable || !ship || !canLand(ship, groundAt)) return null;
    const spot = flatSpot(field, [ship.x, ship.z], { water: spec.water ?? null });
    if (!spot) {
      tell('toast', { text: LAND_WORDS.rough });
      return null;
    }
    path = landPath(ship, spot, groundAt);
    began = now();
    go('land');
    return [ship.x, ship.z];
  };
  // out on the ship's left, a step back, facing as it does (its nose is −sin yaw, −cos yaw)
  const out = () => {
    if (phase !== 'down') return false;
    const door = hatch();
    put(footing.stand(door.x, door.z, rest.yaw));
    jump.reset();
    go('walk');
    return true;
  };
  const board = () => {
    if (phase !== 'walk' || !near()) return false;
    // (he goes aboard with you: the ship never leaves one of them behind)
    put(null);
    putMate(null);
    go('down');
    return true;
  };
  // by hand: slow and level onto dry flat ground under the ship, settled there and parked
  const touch = (ship) => {
    if (phase !== 'fly' || !walkable || !ship || !settles(ship)) return false;
    if (!flatUnder(groundAt, [ship.x, ship.z], { water: spec.water ?? null, slope: TOUCH_SLOPE })) {
      if (now() - roughAt >= ROUGH_EVERY) {
        roughAt = now();
        tell('toast', { text: LAND_WORDS.rough });
      }
      return false;
    }
    path = touchPath(ship, groundAt);
    began = now();
    tell('toast', { text: TOUCH_WORDS.down });
    go('land');
    return true;
  };
  // parked: straight up into a hover, stopped there, flying
  const rise = () => {
    if (phase !== 'down' || rest.capital) return false;
    path = risePath(rest, groundAt);
    began = now();
    after = 'fly';
    go('lift');
    return true;
  };
  const lift = (to) => {
    path = rest.capital ? capitalLift(rest) : liftPath(rest, groundAt, SHIP.speedMin);
    began = now();
    after = to;
    go('lift');
  };
  const takeoff = () => {
    if (phase === 'down') {
      lift('leave');
      return true;
    }
    if (phase === 'fly' && canLeave) {
      go('leave');
      return true;
    }
    return false;
  };

  // what the HUD's buttons can do, as CAN's bits (info's `can`, read without making it)
  const cans = () =>
    (phase === 'fly' && walkable && seen && canLand(seen, groundAt) ? CAN.land : 0) |
    (phase === 'down' ? CAN.out | CAN.takeoff | (rest.capital ? 0 : CAN.rise) : 0) |
    (phase === 'walk' && near() ? CAN.in : 0) |
    (phase === 'fly' && canLeave ? CAN.leave : 0) |
    (phase === 'arrive' && arrival?.still != null && arriveT >= arrival.still ? CAN.take : 0);
  const info = () => {
    const c = cans();
    return {
      phase,
      can: { land: Boolean(c & CAN.land), out: Boolean(c & CAN.out), in: Boolean(c & CAN.in), takeoff: Boolean(c & CAN.takeoff), leave: Boolean(c & CAN.leave), rise: Boolean(c & CAN.rise), take: Boolean(c & CAN.take) },
      back: phase === 'walk' && walker ? { dist: dist() } : null,
      ship: who(),
      // (on foot: who's played, who else came and whether there's a gun in their hand)
      crew: phase === 'walk' ? crew() : null,
    };
  };
  // what the HUD shows, when it changes: a new phase at once, the rest (the way back's metres)
  // four times a second at most; weighed field by field each step, and made only to be told
  const report = (dt) => {
    since += dt;
    const can = cans();
    const back = phase === 'walk' && walker ? Math.round(dist() * 10) : null;
    const ship = who();
    const c = phase === 'walk' ? crew() : null;
    const out = c ? `${c.who}|${c.mate}|${c.armed}` : null;
    const same = phase === told.phase && can === told.can && back === told.back && ship === told.ship && out === told.out;
    if (same || (phase === told.phase && since < TELL_EVERY)) return;
    told.phase = phase;
    told.can = can;
    told.back = back;
    told.ship = ship;
    told.out = out;
    since = 0;
    tell('landing', info());
  };

  // the arrival's: begun from 'fly' only, before anything has flown
  const arrive = (a) => {
    if (phase !== 'fly' || !a || typeof a.at !== 'function') return false;
    arrival = a;
    arriveT = 0;
    began = null; // (its clock starts with its first step: the first frame shown, not the readying under the cover)
    go('arrive');
    return true;
  };
  // parked at a pose straight away: a crash's rest with motion calmed
  const parkAt = (ship) => {
    if (phase !== 'fly' && phase !== 'arrive') return false;
    arrival = null;
    rest = { ...ship, pitch: 0, roll: 0, speed: 0, vy: 0 };
    seen = rest;
    go('down');
    return true;
  };
  // (anything pressed, tapped or pushed since the last frame: the stick handed over once still)
  const stirred = (snap, touch) =>
    (snap?.pressed?.size ?? 0) > 0 || Object.values(snap?.tapped ?? {}).some(Boolean) || Math.hypot(snap?.stick?.x ?? 0, snap?.stick?.y ?? 0) > 0.2 || (touch !== 0 && !(touched !== 0));

  const step = (ship, snap, dt, touch = 0) => {
    let s = ship;
    if (phase === 'arrive') {
      if (began == null) began = now();
      const t = now() - began;
      arriveT = t;
      s = arrival.at(t).ship;
      const done = t >= arrival.T;
      const still = arrival.still != null && t >= arrival.still;
      // (a crash is handed over the moment it is at rest, parked: the wreck's own buttons offered at
      // once, by touch too, and its camera's glide plays on behind them as its tail)
      const end = arrival.end;
      if (end.phase === 'down' && (done || still)) {
        tail = done ? null : { arrival, began };
        arrival = null;
        rest = end.ship;
        s = rest;
        go('down');
      } else if (done || (still && stirred(snap, touch))) {
        arrival = null;
        if (done) s = end.ship;
        go('fly');
      }
    } else if (phase === 'fly') {
      seen = s;
      if (walkable && (pressed(snap, ['KeyL']) || snap?.tapped?.x)) land(s);
      else if (canLeave && (pressed(snap, ['KeyT']) || snap?.tapped?.y)) takeoff();
      else if (canLeave && climbOut && leaving(s, groundAt)) go('leave');
    } else if (phase === 'land' || phase === 'lift') {
      const t = now() - began;
      s = path.at(t);
      if (t >= path.T) {
        if (phase === 'land') rest = s;
        go(phase === 'land' ? 'down' : after);
      }
    } else if (phase === 'down') {
      s = rest;
      // (anything pressed, or the glide's end, lets the crash's camera go)
      if (tail && (stirred(snap, touch) || now() - tail.began >= tail.arrival.T)) tail = null;
      if (pressed(snap, DOWN_KEYS.out) || snap?.tapped?.x) out();
      else if (pressed(snap, DOWN_KEYS.takeoff) || snap?.tapped?.y) lift('leave');
      else if (pressed(snap, DOWN_KEYS.rise) || snap?.tapped?.a) rise();
      else if (!rest.capital && (pressed(snap, DOWN_KEYS.faster) || (touch > 0 && !(touched > 0)))) lift('fly');
    } else if (phase === 'walk') {
      s = rest;
      around[0].x = rest.x;
      around[0].z = rest.z;
      around[0].r = rest.capital ? CAPITAL.beam / 2 : PARKED_R;
      // (and everything standing round the walker: trees, rocks, wonders; nothing is walked through)
      around.length = 1;
      if (place) for (const o of solidsAt(place[0], place[2], place[1])) around.push(o);
      put(footing.step(walker, walkInput(snap, jump), dt, mate ? [...around, { x: matePlace[0], z: matePlace[2], r: 0.45 }] : around));
      stepMate(dt);
      if (pressed(snap, WALK_KEYS.board) || snap?.tapped?.x) board();
    } else s = climbOn(seen ?? ship, dt, SHIP.speedMin); // ('leave': it climbs on, while the page makes the map behind it)
    seen = s;
    touched = touch;
    report(dt);
    return { ship: s, walker, place };
  };

  const keys = () => {
    // (arriving, every key the next phase may want is heard, so a press can hand the stick over; none acts)
    if (phase === 'arrive') return { keys: { ...flyKeys({ walkable, canLeave }), ...DOWN_KEYS }, axes: {} };
    if (phase === 'fly') return { keys: flyKeys({ walkable, canLeave }), axes: AXES };
    if (phase === 'down') return { keys: DOWN_KEYS, axes: {} };
    if (phase === 'walk') return { keys: WALK_KEYS, axes: WALK_AXES };
    return { keys: {}, axes: {} };
  };

  return {
    get phase() {
      return phase;
    },
    get walker() {
      return walker;
    },
    keys,
    step,
    arrive,
    parkAt,
    // (the arrival's moment, while it flies: its time, its beat and its camera, null for the chase)
    arriving: () => {
      if (phase === 'down' && tail) {
        const t = now() - tail.began;
        const at = tail.arrival.at(t);
        return { t, beat: at.beat, camera: at.camera, kind: tail.arrival.kind };
      }
      if (phase !== 'arrive' || !arrival) return null;
      const at = arrival.at(arriveT);
      return { t: arriveT, beat: at.beat, camera: at.camera, kind: arrival.kind };
    },
    land,
    touch,
    rise,
    out,
    board,
    takeoff,
    // the pointer's turn (radians, + to the right: lib/footCamera.js's turnCamera), out on foot
    turn(yaw) {
      if (phase === 'walk' && walker && yaw) put({ ...walker, f: turned(walker.f, walker.n, yaw) });
    },
    // (the checks': the walker put somewhere else, facing as it was; he comes with you)
    teleport(x, z) {
      if (!walker) return;
      put(footing.stand(x, z, facing));
      if (mate) {
        const s = behindOf({ x, z }, facing, -1);
        putMate(footing.stand(s.x, s.z, facing));
      }
    },
    // the pair's swap (X): you play the one who was following, from where he stood, and the one you
    // left carries on from there; ./walker.js swaps the figures, the camera eases across
    swapPair() {
      if (phase !== 'walk' || !walker || !mate) return false;
      const was = walker;
      put(mate);
      putMate(was);
      pace = {};
      return true;
    },
    at: () => place,
    yaw: () => facing,
    mateAt: () => matePlace,
    mateYaw: () => mateFacing,
    get mate() {
      return mate;
    },
    info,
  };
}
