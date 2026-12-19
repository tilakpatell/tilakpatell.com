// Two to a ship, in the scene (the design's B3 to B9,
// docs/superpowers/specs/2026-12-09-ship-interiors-and-crewed-ships-design.md):
// what scene.js calls, so its own hooks are a line each. The crew pack
// (online/expansions/crew/) agrees the seat; this rides it.
//
// The gunner's client flies no ship of its own: its ship is the pilot's,
// drawn from the pilot's poses smoothly (lib/flight/ride.js), and its camera
// sits in the ship's gun station (cockpit/stations/), turned where the guns
// point (lib/flight/turret.js): the mouse aims them (the pointer locked), a
// drag on a tablet, a pad's right stick; the left button, F, a touch's Fire
// or the right trigger fires; the right button, Z or the left trigger holds a
// closer sight; T takes the target nearest the sight; C asks for the
// controls; Esc leaves. The pilot's client turns a turret on its own ship
// where the gunner aims, and brackets the gunner's target on its screen; C
// there offers the gunner the controls. A swap agreed, the one who took the
// controls flies on from where the ship was (their own ship, in the pair's
// seat), and the one who gave them up rides it on its guns.
//
// createRide({ renderer, tier, reduced, coarse, canvas, fire, note, act, env })
//   fire(at, dir, weaponId, speed, kind): a turret's bolt from `at` along `dir`
//     (the map's space) from ship `kind`'s turret, as the scene's own guns
//     fire one (and say it to the room)
//   note(text): a line over the flight
//   act(name, ...args): the crew pack's action (the client's x.act('crew', …))
//   env() → the map's environment now (scene.environment): what the station's
//     metal and glass reflect past it, from mid up (../seatProbe.js, as the
//     pilot's seat does), in a cube of the station taken again as the light turns
// → {
//   tick(now, client, kit, ship): each frame first: the pack told the kit (flying,
//     kind, jump, who: whoever you played on foot in it) as it changes and once a second, its seat read five times a
//     second; the station built or let go as the seat comes and goes
//   gunner() → whether this client rides as a gunner now (and has the pilot's poses)
//   pilotId() → the pilot ridden with, or null
//   gunnerId() → the gunner aboard (to a pilot), or null
//   gunnerWho() → who the gunner aboard is in a cruiser ('rick' or 'morty', as
//     the crew link says it), or null (to a pilot: cabs.js's cabCrew seats them)
//   drive(ship, dt, now, client) → the ship set to the pilot's, ridden (true)
//   view(ship) → the camera's view in the map's space, as scene.js's views are: { target, quat, dist }
//   fov(base) → the lens, closer while the sight's held
//   step(dt, now, ship, targets) → true: the guns aimed, cooled and fired, the
//     pack told the target, and what's closing from behind found (rideRules.js's
//     behindOf: never the pilot's own ship)
//   frame(dt, t, camera, light) → the station drawn over the flight: { scene, cam } or null
//     light: { key, keyColour, keyIntensity, fill, fillColour, fillIntensity (the
//     map's lights, toward each in the world's axes), yaw (the map's turn), shield, hit, jump }
//   place(root, { project, hit, kill, ship, own, targets }): the gunner's HUD
//     written; to a pilot, their gunner's line and the bracket on their target
//     (`own`: the pilot's own hunters, hunters.js's targets; `targets`: pilots.js's)
//   pilotFrame(model, dt): the pilot's ship's turret turned to the gunner's aim
//   key(e, down) → true when the gunner's seat took the key
//   pointer(e, type) → true when it took the pointer
//   dispose()
// }

import * as THREE from 'three';
import { emptyFollow, emptyRide, follow, pushPose, rideAt, stepRide } from '../../../lib/flight/ride';
import { COLD, blocked, dirOf, mountOf, stepAim, stepHeat, turnWant } from '../../../lib/flight/turret';
import { cabinEnvironment, stationProbeLook } from '../../cockpit/cabin';
import { createLiveProbe, seatAniso, sharpen } from '../../cockpit/liveProbe';
import { buildStation } from '../../cockpit/stations';
import { shipLight } from '../../cockpit/rigLights';
import { AIM } from '../targeting';
import { WEAPONS } from '../../../lib/arms/ship';
import { crewOf, pairFor } from './pairs';
import { letGo } from '../../../runtime/look';
import { createGunnerPilot, stepGunnerPilot } from './gunnerPilot';
import { seeded } from '../../../lib/seeded';
import { createSeatProbe, createSeatSky, seatProbeLevel } from '../seatProbe';
import { createInteriorPathTracer } from '../../../lib/three/interiorPathTrace';
import { bindingsOf } from '../../../lib/input/remap';
import { pressOf } from '../../../lib/input/press';
import { loadHands } from '../../../lib/input/store';
import { createGunnerHands, gunnerPad } from './gunnerHands';
import { createHoldToggle } from '../../../lib/input/toggle';
import { BACK, BEHIND, KITS_MS, STEER, TURRET_WEAPON, behindLine, behindOf, gunnerLine, kitChanged, leadOf, mountAt, pickTarget, pilotLine, roleOf, seatOf, shipFrom, takenLine, targetOf, toWorld, zoomed } from './rideRules';

const POLL_MS = 200;
// the keys a gunner's seat keeps from the flight (the flight's own, and its own)
const KEPT = new Set(['w', 'a', 's', 'd', 'q', 'e', 'r', 'g', 'v', 'x', 'b', 'f', 'z', 't', 'c', 'escape', ' ', 'shift', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', '1', '2', '3']);
// the keys that lay the guns (gunnerHands.js's layKeys), by the names press.js gives them
const LAYING = new Set(['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown']);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

// (what's drawn over the sky in a station's first cube: nothing, its shaders not made yet)
const SKY_ALONE = new THREE.Scene();

export function createRide({ renderer, tier = 'mid', reduced = false, coarse = false, canvas = null, fire = () => {}, note = () => {}, act: actOut = () => false, env = () => null }) {
  // (what the seat asked of the crew pack, the aim left out: debug().asked, for the checks offline)
  const asked = [];
  const act = (name, ...args) => (name !== 'aim' && asked.push(name) > 8 && asked.shift(), actOut(name, ...args));
  let seat = null;
  let role = null;
  let polled = -Infinity;
  let told = null;
  let toldAt = -Infinity;
  let buf = emptyRide();
  let lastAt = -Infinity;
  let ridden = null;
  let cam = emptyFollow();
  const camAt = new THREE.Vector3();
  let aim = { y: 0, p: 0.1 };
  let want = { y: 0, p: 0.1 };
  let heat = COLD;
  let trigger = { mouse: false, key: false, touch: false, pad: false };
  let zoom = { held: false, k: 0 };
  // (the gunner's hands: the keys by their place through the visitor's bindings, the laying keys held, the pad's last frame)
  const hands = bindingsOf('gunner', loadHands(globalThis.localStorage));
  const seatHands = createGunnerHands();
  const laying = new Set();
  let leaveKey = false;
  let padWas = null;
  // (the sight, held or a toggle as the visitor's bindings say: each hand its own, lib/input/toggle.js deciding)
  const zoomHand = { key: false, mouse: false, touch: false };
  const sightHold = createHoldToggle();
  let lastShot = -Infinity;
  let firing = 0;
  let target = null;
  let lead = null;
  let behind = null; // (closing from behind: rideRules.js's behindOf, kept BEHIND.hold seconds)
  let behindAt = -Infinity;
  let locked = false; // (the pointer)
  let drag = null;
  let station = null;
  let building = null;
  let stationScene = null;
  let interiorPT = null;
  // the station's live reflections: its probe (liveProbe.js's), the steps
  // that take it again (seatProbe.js's) and the generator it filters through
  let stationLive = null;
  const stationSky = createSeatSky();
  const stationTier = coarse && tier === 'high' ? 'mid' : tier;
  // (development: window.__tpNoLive keeps the painted sphere, as the seat's does, for a before and after)
  const liveLevel = import.meta.env.DEV && typeof window !== 'undefined' && window.__tpNoLive ? null : seatProbeLevel(stationTier, renderer);
  let shot = 0;
  let preview = null;
  let previewTail = false; // (the preview's: a foe on the tail, for the warning)
  const previewSnaps = [];
  // (a seat with no human pilot: the pair's pilot flies it, gunnerPilot.js, on a pose of his own the ride follows)
  let solo = null;
  const stationCam = new THREE.PerspectiveCamera(60, 1, 0.02, 60);
  stationCam.rotation.order = 'YXZ';
  const shipQ = new THREE.Quaternion();
  const aimQ = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const v = new THREE.Vector3();
  let hudRoot = null; // (place()'s: the HUD's parts by their data-g)
  const hudEls = new Map();
  const hudProps = new Map(); // (and its style's variables, as last written)
  // the pilot's side: a turret on the ship's model
  let mesh = null;
  let pilotAim = { y: 0, p: 0.1 };

  const firingNow = () => trigger.mouse || trigger.key || trigger.touch || trigger.pad;
  const mount = () => mountOf(seat?.kind) ?? null;
  // (the pilot's own ship, as pilots.js names it: never the gunner's target, nor behind)
  const pilotShip = () => (seat?.pilot?.id ? `p:${seat.pilot.id}` : null);

  const dropStation = () => {
    building = null;
    interiorPT?.dispose();
    interiorPT = null;
    if (!station) return;
    station.dispose();
    if (stationLive) {
      stationLive.probe.dispose();
      stationLive.pmrem.dispose();
      stationLive = null;
    } else stationScene?.environment?.dispose?.();
    stationScene = null;
    station = null;
  };
  const makeStation = async (kind) => {
    if (building === kind || station?.kind === kind) return;
    dropStation();
    building = kind;
    const s = await buildStation(kind, { tier: stationTier, reduced });
    if (building !== kind || !s) {
      s?.dispose();
      return;
    }
    const sc = new THREE.Scene();
    sc.add(s.inside);
    // (its pictures sharp at a slant: the Falcon's well, its turret's and hull's maps, at the card's most)
    if (renderer) sharpen(s.inside, seatAniso(kind, renderer, liveLevel?.aniso));
    if (renderer && liveLevel) {
      // as the pilot's seat (cockpit/flightCabin.js): the first cube the sky
      // alone, the station fitted to it, and the station itself in the next,
      // a face a frame once seated
      const pmrem = new THREE.PMREMGenerator(renderer);
      const probe = createLiveProbe({ renderer, pmrem, size: liveLevel.size });
      probe.box(s.inside, s.eye);
      sc.environment = probe.take(stationSky.set({ env: env(), ship: ridden }), SKY_ALONE, new THREE.Vector3(...s.eye));
      sc.environmentIntensity = 0.45;
      probe.fit(s.inside);
      stationLive = { probe, pmrem, step: createSeatProbe(probe, { shadows: renderer.shadowMap }) };
    } else if (renderer) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      sc.environment = cabinEnvironment(pmrem, stationProbeLook(s));
      sc.environmentIntensity = 0.45;
      pmrem.dispose();
    }
    station = s;
    stationScene = sc;
    building = null;
  };
  const letGoPointer = () => {
    if (locked && typeof document !== 'undefined' && document.pointerLockElement === canvas) letGo(document); // (asked: no menu opens for it)
    trigger = { mouse: false, key: false, touch: false, pad: false };
    zoom.held = false;
    zoomHand.key = zoomHand.mouse = zoomHand.touch = false;
    sightHold.off();
    drag = null;
    laying.clear();
    leaveKey = false;
  };
  const sit = (next, ship = null) => {
    const was = role;
    const r = roleOf(next);
    // (the controls handed over: from the guns straight to the controls, the ship flown on from where it is)
    const swapped = was === 'gunner' && r === 'pilot';
    seat = next;
    role = r;
    if (r === 'gunner' && was !== 'gunner') {
      buf = emptyRide();
      lastAt = -Infinity;
      ridden = null;
      cam = emptyFollow();
      aim = { y: 0, p: 0.1 };
      want = { ...aim };
      heat = COLD;
      target = null;
      behind = null;
      makeStation(next.kind);
      note(gunnerLine(next));
    }
    if (r === 'gunner' && station && station.kind !== next.kind) makeStation(next.kind);
    if (was === 'gunner' && r !== 'gunner') {
      letGoPointer();
      dropStation();
      // (out of the pilot's hold, beside their ship, at its speed)
      if (ridden && ship && !swapped) api.stepOut(ship);
      ridden = null;
      behind = null;
      note(swapped ? takenLine(next) : BACK);
    }
    if (r === 'pilot' && was !== 'pilot' && !swapped) note(pilotLine(next));
  };

  const api = {
    tick(now, client, kit, ship = null) {
      const k = { flying: Boolean(kit.flying), kind: kit.kind ?? null, jump: Boolean(kit.jump), who: kit.who ?? null };
      if (client?.x && (kitChanged(told, k) || now - toldAt >= KITS_MS)) {
        told = k;
        toldAt = now;
        act('kit', k);
      }
      if (now - polled < POLL_MS) return;
      polled = now;
      sit(preview ?? (client?.x ? seatOf(client.x.snapshot()) : null), ship);
    },
    gunner: () => role === 'gunner' && ridden !== null,
    seated: () => role,
    pilotId: () => (role === 'gunner' ? (seat?.pilot?.id ?? null) : null),
    gunnerId: () => (role === 'pilot' ? (seat?.gunner?.id ?? null) : null),
    gunnerWho: () => (role === 'pilot' ? (seat?.gw ?? null) : null),
    // (a gunner's seat no human flies: its pair's pilot does, gunnerPilot.js, and the hunters are after it)
    solo: () => role === 'gunner' && Boolean(preview),
    drive(ship, dt, now, client, fight = null) {
      // (a seat with no human pilot rides the pose its AI pilot flies, a pose a tenth of a second)
      if (preview && ship) {
        solo ??= { st: createGunnerPilot(), pose: { ...ship, speed: Math.max(ship.speed || 0, 0) }, rand: seeded(preview.n * 7919 + 17), shield: fight?.shield ?? 100 };
        const shield = fight?.shield ?? 100;
        const foes = fight?.foes ?? [];
        // (on the fight's clock, feel.step's, so a kill's pause holds him too; his roll from the seat's arc)
        stepGunnerPilot(solo.st, solo.pose, { foes, threat: behindOf(foes, solo.pose, null), shield, hit: shield < solo.shield, rand: solo.rand, arc: mountOf(preview.kind)?.arc, reduced }, Math.min(fight?.dt ?? dt, 0.1));
        solo.shield = shield;
      }
      if (preview && ship && now - lastAt >= 100) previewSnaps.push({ ...(solo?.pose ?? ship), shield: 100, hidden: false, at: now });
      if (previewSnaps.length > 12) previewSnaps.shift();
      const p = preview ? { snaps: previewSnaps } : client?.peers?.get(seat?.pilot?.id);
      for (const snap of p?.snaps ?? []) {
        if (!(snap.at > lastAt)) continue;
        lastAt = snap.at;
        buf = pushPose(buf, snap, snap.at);
      }
      buf = stepRide(buf, dt);
      const r = rideAt(buf, now);
      if (!r) return Boolean(solo); // (his first pose not yet ridden: the frame is still his, not the flight's)
      // (a jump or a respawn the camera cuts to: the ride's snap, and the follow takes it whole)
      ridden = r;
      shipFrom(r, ship);
      const o = follow(cam, r, dt);
      cam = o.f;
      camAt.set(o.at[0], o.at[1], o.at[2]);
      return true;
    },
    view(ship) {
      const m = mount();
      const at = m ? toWorld(m.at, ship) : [0, 0, 0];
      shipQ.setFromEuler(euler.set(ship.pitch || 0, ship.heading, -(ship.bank || 0), 'YXZ'));
      aimQ.setFromEuler(euler.set(aim.p, aim.y, 0, 'YXZ'));
      const quat = shipQ.clone().multiply(aimQ);
      const eye = new THREE.Vector3(camAt.x + at[0], camAt.y + at[1], camAt.z + at[2]);
      // (scene.js's applyView's shape: the camera `dist` back from `target` along the view)
      return { target: eye.addScaledVector(v.set(0, 0, -1).applyQuaternion(quat), 1), quat, dist: 1 };
    },
    fov: (base) => zoomed(base, zoom.k),
    step(dt, now, ship, targets = []) {
      const m = mount();
      if (!m || role !== 'gunner') return false;
      if (api.wantPick) {
        api.wantPick = false;
        api.pick(targets, ship);
      }
      // a pad (gunnerHands.js): the right stick aims, RT fires, LT holds the sight, RB picks, Y swaps, Start backs out, X held leaves
      const pad = typeof navigator !== 'undefined' ? [...(navigator.getGamepads?.() ?? [])].find(Boolean) : null;
      const p = gunnerPad(pad, padWas);
      padWas = pad ? { axes: [...pad.axes], buttons: pad.buttons.map((b) => ({ pressed: b.pressed, value: b.value })) } : null;
      const slow = 1 - zoom.k * STEER.zoom;
      if (p.aim.x || p.aim.y) want = turnWant(want, p.aim.x * STEER.pad * dt * slow, p.aim.y * STEER.pad * dt * slow, m.arc);
      trigger.pad = p.fire;
      zoom.held = sightHold.step(zoomHand.key || zoomHand.mouse || zoomHand.touch || p.zoom, hands.zoom.toggle);
      if (p.pick) api.wantPick = true;
      if (p.swap) act('swap');
      if (p.out) act('leave');
      // the arrows and W A S D lay the guns, eased in (up on the keys is up); E or X held leaves
      const lay = seatHands.lay(laying, dt);
      if (lay.turn || lay.climb) want = turnWant(want, lay.turn * STEER.keys * dt * slow, -lay.climb * STEER.keys * dt * slow, m.arc);
      if (seatHands.leaving(leaveKey || p.leave, dt)) act('leave');
      aim = stepAim(aim, want, m.arc, m.slew, dt);
      zoom.k += ((zoom.held ? 1 : 0) - zoom.k) * (reduced ? 1 : 1 - Math.exp(-dt * 10));
      const dirShip = dirOf(aim);
      const dir = toWorld(dirShip, ship);
      const from = mountAt(ship, m, dirShip, 0.12);
      const w = WEAPONS[TURRET_WEAPON[seat.kind] ?? 'blaster'];
      const boltSpeed = AIM.bolt * w.speed;
      // the target: kept while it's still there, else none (T picks one)
      if (target && !targets.includes(target)) target = targets.find((t) => t.id === target.id) ?? null;
      // what's closing from behind, held a moment so the warning doesn't flicker
      const b = behindOf(previewTail ? [...targets, tailFoe(ship)] : targets, ship, pilotShip());
      if (b) {
        behind = b;
        behindAt = now;
      } else if (behind && now - behindAt > BEHIND.hold * 1000) behind = null;
      // (a bolt flies at its own speed and the ship's, along its way: scene.js's fire)
      lead = leadOf(from, boltSpeed + Math.max(0, ship.speed), target) ?? null;
      // the guns: at their cadence while the trigger's held, not locked, not against the hull
      let shots = 0;
      const wantFire = firingNow() && !heat.locked && !blocked(want, m.arc) && !blocked(aim, m.arc);
      if (firingNow() || p.aim.x || p.aim.y || lay.turn || lay.climb || zoom.held) interiorPT?.notifyInput(firingNow() ? 'fire' : 'aim');
      if (wantFire && now - lastShot >= m.cadence * 1000) {
        lastShot = now;
        shots = 1;
        shot += 1;
        // (bent onto the lead within the assist's cone, as the pilot's guns are)
        let d = dir;
        if (lead) {
          const to = [lead.x - from[0], lead.y - from[1], lead.z - from[2]];
          const l = Math.hypot(...to) || 1;
          const want2 = to.map((x) => x / l);
          const cos = d[0] * want2[0] + d[1] * want2[1] + d[2] * want2[2];
          if (Math.acos(Math.max(-1, Math.min(1, cos))) < AIM.assist) d = want2;
        }
        fire(from, d, TURRET_WEAPON[seat.kind] ?? 'blaster', boltSpeed + Math.max(0, ship.speed), seat.kind);
      }
      heat = stepHeat(heat, shots, dt, m.gun);
      firing += ((wantFire ? 1 : 0) - firing) * (1 - Math.exp(-dt * 18));
      act('aim', { y: aim.y, p: aim.p, f: firingNow(), x: target?.id ?? null });
      return true;
    },
    pick(targets, ship) {
      const m = mount();
      if (!m) return;
      const dirShip = dirOf(aim);
      target = pickTarget(targets, mountAt(ship, m, dirShip, 0), toWorld(dirShip, ship), AIM.cone, pilotShip()) ?? null;
    },
    frame(dt, t, camera, light) {
      if (role !== 'gunner' || !station || !stationScene) return null;
      // the camera: the world's lens; in the station, the eye turned with the guns, the head with the pitch
      stationCam.projectionMatrix.copy(camera.projectionMatrix);
      stationCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      v.set(...station.eye).applyAxisAngle(Y_AXIS, aim.y);
      stationCam.position.copy(v);
      stationCam.rotation.set(aim.p, aim.y, 0);
      stationCam.updateMatrixWorld();
      // the light: the map's key and fill brought into the ship's frame
      if (light && ridden) {
        const lit = shipLight(light, ridden);
        station.rig.apply({
          ...lit,
          shield: ridden.shield ?? 100,
          boost: ridden.boost ? 1 : 0,
          hit: light.hit ?? null,
          jump: seat?.jump ? 1 : 0,
          t,
          dt,
        });
        // and what its metal and glass reflect, taken again a face a frame when the light's moved
        const got = stationLive?.step.step({ sky: stationSky, cabin: stationScene, eye: stationCam.position, key: lit.key.dir, at: t, env: env(), ship: ridden });
        if (got) stationScene.environment = got;
      }
      const m = mount();
      station.update(dt, t, {
        aim,
        heat: heat.v,
        locked: heat.locked,
        firing,
        read: { heat: heat.v, locked: heat.locked, yaw: aim.y, pitch: aim.p, blocked: m ? blocked(want, m.arc) : false, target: target ? { name: target.name ?? target.kind ?? 'Target', range: target.range ?? 0 } : null },
      });
      if (interiorPT?.active) {
        interiorPT.setCamera(stationCam);
        interiorPT.tick({ nowMs: t * 1000 });
      }
      return { scene: stationScene, cam: stationCam };
    },
    place(root, { project, hit = 0, kill = 0, ship = null, own = null, targets = null } = {}) {
      if (!root) return;
      const on = role === 'gunner' && Boolean(ridden);
      const pilotOn = role === 'pilot';
      if (root.dataset.on !== String(on)) root.dataset.on = String(on);
      if (root.dataset.pilot !== String(pilotOn)) root.dataset.pilot = String(pilotOn);
      if (!on && !pilotOn) return;
      const q = (g) => {
        // (the HUD's parts, looked up once: GunnerHud.jsx draws them once)
        if (root !== hudRoot) {
          hudRoot = root;
          hudEls.clear();
          hudProps.clear();
        }
        if (!hudEls.has(g)) hudEls.set(g, root.querySelector(`[data-g="${g}"]`));
        return hudEls.get(g);
      };
      const text = (g, t) => {
        const el = q(g);
        if (el && el.textContent !== t) el.textContent = t;
      };
      const flag = (name, v) => {
        if (root.dataset[name] !== v) root.dataset[name] = v;
      };
      // (each written only when it changes: an unchanged write still costs the page a restyle)
      const prop = (name, v) => {
        if (hudProps.get(name) === v) return;
        hudProps.set(name, v);
        root.style.setProperty(name, v);
      };
      const show = (el, shown) => {
        if (el.hidden === shown) el.hidden = !shown;
      };
      // (the face in each place: the one in that seat, Rick or Morty in either of a cruiser's)
      const face = (g, id) => {
        const el = q(g);
        if (el && el.dataset.face !== (id ?? '')) el.dataset.face = id ?? '';
      };
      flag('kind', seat.kind);
      face('face', seat.pair?.face);
      face('pilotFace', seat.pair?.pilotFace);
      flag('swap', seat.swap ?? 'none');
      const spot = { x: 0, y: 0, z: 0 };
      if (pilotOn) {
        text('crew', `${pilotLine(seat)} · ${seat?.gunner?.name ?? ''}`);
        flag('firing', String(Boolean(seat.aim?.f)));
        // the gunner's target, bracketed in their colour
        const mark = q('mark');
        if (!mark) return;
        const t = targetOf(seat.aim?.x ?? null, seat.pilot?.id ?? null, own, targets);
        if (t && project) project(t.at.x, t.at.y, t.at.z, spot);
        const shown = Boolean(t && spot.z > 0);
        show(mark, shown);
        if (!shown) return;
        mark.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`;
        text('markName', `${seat.pair?.gunner ?? 'Gunner'}’s target`);
        return;
      }
      const m = mount();
      flag('zoom', String(zoom.k > 0.5));
      flag('locked', String(locked || coarse));
      flag('jump', String(Boolean(seat.jump)));
      text('who', gunnerLine(seat));
      text('pilot', seat.pilot?.ai ? (seat.pair?.pilot ?? 'Pilot') : `${seat.pair?.pilot ?? 'Pilot'} · ${seat.pilot?.name ?? ''}`); // (the pair's own pilot flying: his name alone)
      prop('--heat', heat.v.toFixed(3));
      prop('--yaw', `${((-aim.y * 180) / Math.PI).toFixed(2)}deg`);
      prop('--shield', String(Math.max(0, Math.min(1, (ridden.shield ?? 100) / 100))));
      const state = heat.locked ? 'locked' : m && blocked(want, m.arc) ? 'blocked' : target ? 'target' : 'ready';
      flag('state', state);
      flag('hit', String(hit > 0));
      flag('kill', String(kill > 0));
      // closing from behind: the line, and its blip on the arc's dial (the clock, round from the nose)
      flag('behind', String(Boolean(behind)));
      if (behind) {
        text('behind', behindLine(behind));
        prop('--behind', `${behind.clock * 30}deg`);
      }
      const set = (g, fn) => {
        const el = q(g);
        if (el) fn(el);
      };
      // the lead pip and the lock's bracket, on the target
      set('lead', (el) => {
        if (lead && project) project(lead.x, lead.y, lead.z, spot);
        const shown = Boolean(lead && spot.z > 0);
        show(el, shown);
        if (shown) el.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`;
      });
      set('lock', (el) => {
        if (target && project) project(target.at.x, target.at.y, target.at.z, spot);
        const shown = Boolean(target && spot.z > 0);
        show(el, shown);
        if (!shown) return;
        el.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`;
        const d = ship ? Math.hypot(target.at.x - ship.x, target.at.y - ship.y, target.at.z - ship.z) : 0;
        target.range = d;
        const label = el.querySelector('b');
        const words = `${target.name ?? target.kind ?? ''} ${Math.round(d)}`;
        if (label && label.textContent !== words) label.textContent = words;
      });
    },
    pilotFrame(model, dt) {
      const want2 = role === 'pilot' && seat?.aim ? seat.aim : null;
      const m = mountOf(seat?.kind ?? model?.kind);
      if (!want2 || !m || !model?.pivot) {
        if (mesh) mesh.visible = false;
        return;
      }
      if (!mesh || mesh.parent !== model.pivot) {
        mesh?.removeFromParent();
        mesh = turretMesh();
        model.pivot.add(mesh);
      }
      mesh.visible = true;
      mesh.position.set(...m.at);
      pilotAim = stepAim(pilotAim, want2, m.arc, m.slew, dt);
      mesh.rotation.y = pilotAim.y;
      mesh.children[1].rotation.x = pilotAim.p;
    },
    key(e, down) {
      // (by its place, through the visitor's hands: lib/input/press.js)
      const key = pressOf('gunner', hands, e.code, e.key) ?? '';
      // (C: a pilot offers the controls, as a gunner asks for them)
      if (role === 'pilot' && key === 'c') {
        if (down && !e.repeat) act('swap');
        return true;
      }
      if (role !== 'gunner') return false;
      if (!KEPT.has(key)) return false;
      if (down && e.repeat && key !== 'f') return true;
      interiorPT?.notifyInput('key');
      e.preventDefault?.();
      if (key === 'f') trigger.key = down;
      if (key === 'z') zoomHand.key = down;
      if (key === 't' && down) api.wantPick = true;
      if ((key === 'r' || key === 'c') && down) act('swap');
      if (key === 'escape' && down) act('leave');
      if (key === 'e') leaveKey = down;
      if (LAYING.has(key)) {
        if (down) laying.add(key);
        else laying.delete(key);
      }
      return true;
    },
    pointer(e, type) {
      if (role !== 'gunner') return false;
      if (type === 'down' || type === 'move') interiorPT?.notifyInput(type);
      const m = mount();
      if (e.pointerType === 'mouse') {
        if (type === 'down') {
          if (!locked && canvas?.requestPointerLock) {
            try {
              const p = canvas.requestPointerLock();
              p?.catch?.(() => {});
            } catch {
              // (refused: the drag still aims)
            }
          }
          if (e.button === 0) trigger.mouse = locked;
          if (e.button === 2) zoomHand.mouse = true;
          if (!locked) drag = { x: e.clientX, y: e.clientY };
        }
        if (type === 'move' && m) {
          const k = STEER.mouse * (1 - zoom.k * STEER.zoom);
          if (locked) want = turnWant(want, (e.movementX || 0) * k, (e.movementY || 0) * k, m.arc);
          else if (drag) {
            want = turnWant(want, (e.clientX - drag.x) * k, (e.clientY - drag.y) * k, m.arc);
            drag = { x: e.clientX, y: e.clientY };
          }
        }
        if (type === 'up') {
          if (e.button === 0) trigger.mouse = false;
          if (e.button === 2) zoomHand.mouse = false;
          drag = null;
        }
        return true;
      }
      // a touch: a drag aims (the Fire button fires: GunnerHud.jsx)
      if (type === 'down') drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (type === 'move' && drag && drag.id === e.pointerId && m) {
        want = turnWant(want, (e.clientX - drag.x) * STEER.touch * (1 - zoom.k * STEER.zoom), (e.clientY - drag.y) * STEER.touch * (1 - zoom.k * STEER.zoom), m.arc);
        drag = { ...drag, x: e.clientX, y: e.clientY };
      }
      if (type === 'up' && drag?.id === e.pointerId) drag = null;
      return true;
    },
    // (the HUD's buttons: GunnerHud.jsx's tp:gunner events)
    hud(what, on) {
      if (what === 'swap') {
        if (on && role) act('swap');
        return;
      }
      if (role !== 'gunner') return;
      if (what === 'fire') trigger.touch = on;
      if (what === 'zoom') zoomHand.touch = on;
      if (what === 'pick' && on) api.wantPick = true;
      if (what === 'leave' && on) act('leave');
    },
    wantPick: false,
    // the gunner's ship, out of the pilot's hold beside it as the seat ends
    stepOut(ship) {
      const r = 0.8;
      ship.x += Math.cos(ship.heading) * r;
      ship.z -= Math.sin(ship.heading) * r;
    },
    // (DEV: a gun station from your own ship, its pair as the kind's, without a second player:
    // __universeDebug.gunner(kind, aim, { tail, pw, gw }); null leaves it; tail: a foe closing
    // from behind; pw and gw: who flies a cruiser and who's at its gun, 'rick' or 'morty')
    preview(kind, at = null, opts = null) {
      // (the same ship again with an aim and nothing else: only the aim wanted, the turret slewing to it and the pilot flying on)
      if (kind && preview?.kind === kind && at && !opts) {
        want = { y: at.y ?? 0, p: at.p ?? 0 };
        return;
      }
      previewTail = Boolean(kind && opts?.tail);
      const pw = opts?.pw ?? null;
      const gw = opts?.gw ?? null;
      preview = kind && mountOf(kind) ? { role: 'gunner', n: 0, pilot: { id: '__pilot', name: pairFor(kind, crewOf(kind, { pilot: pw, gunner: gw }))?.pilot ?? 'Pilot', ai: true }, gunner: { id: '__me', name: 'You' }, kind, jump: false, pw, gw, aim: null, pair: pairFor(kind, crewOf(kind, { pilot: pw, gunner: gw })) } : null;
      previewSnaps.length = 0;
      solo = null;
      polled = -Infinity;
      if (at) want = aim = { y: at.y ?? 0, p: at.p ?? 0 };
    },
    async enablePathTracer(opts = {}) {
      if (!stationScene) return { available: false, reason: 'No active gunner station' };
      interiorPT ??= createInteriorPathTracer(renderer, stationScene, stationCam, opts);
      return interiorPT.enable({ ...opts, scene: stationScene, camera: stationCam });
    },
    disablePathTracer() {
      interiorPT?.dispose();
      interiorPT = null;
    },
    pathTracerStatus() {
      return interiorPT?.status() ?? null;
    },
    debug: () => ({ role, seat, aim, want, heat, zoom: zoom.k, target: target?.id ?? null, behind: behind ? { id: behind.target.id, clock: behind.clock, high: behind.high } : null, built: station?.kind ?? null, ridden: Boolean(ridden), shots: shot, pathTracer: interiorPT?.status() ?? null, pilot: solo ? { mode: solo.st.mode, x: solo.pose.x, y: solo.pose.y, z: solo.pose.z, heading: solo.pose.heading, pitch: solo.pose.pitch, bank: solo.pose.bank, speed: solo.pose.speed } : null, asked: [...asked] }),
    dispose() {
      letGoPointer();
      dropStation();
      mesh?.removeFromParent();
      mesh?.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose?.();
      });
      if (typeof document !== 'undefined') document.removeEventListener('pointerlockchange', onLock);
      if (typeof window !== 'undefined') window.removeEventListener('tp:gunner', onHud);
    },
  };
  const onLock = () => {
    locked = typeof document !== 'undefined' && document.pointerLockElement === canvas && Boolean(canvas);
    if (!locked) trigger.mouse = false;
  };
  const onHud = (e) => api.hud(e.detail?.what, e.detail?.on !== false);
  if (typeof document !== 'undefined') document.addEventListener('pointerlockchange', onLock);
  if (typeof window !== 'undefined') window.addEventListener('tp:gunner', onHud);
  return api;
}

// (the preview's foe on the tail: astern, a little high and to the right, coming on)
function tailFoe(ship) {
  const n = toWorld([0, 0, -1], ship);
  const r = toWorld([1, 0, 0], ship);
  const k = Math.max(0, ship.speed || 0) + 30;
  return { id: 'preview:tail', name: 'Tail', at: { x: ship.x - n[0] * 18 + r[0] * 5, y: ship.y - n[1] * 18 + 5, z: ship.z - n[2] * 18 + r[2] * 5 }, vel: { x: n[0] * k, y: n[1] * k, z: n[2] * k } };
}

// a small turret for the pilot's ship to wear: a ring, a pair of barrels on a pin
function turretMesh() {
  const g = new THREE.Group();
  g.name = 'crew-turret';
  const mat = new THREE.MeshStandardMaterial({ color: 0x5a5a58, roughness: 0.45, metalness: 0.8 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.012, 16), mat);
  g.add(base);
  const yoke = new THREE.Group();
  yoke.position.y = 0.012;
  for (const side of [-1, 1]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.003, 0.05, 8), mat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(side * 0.007, 0, -0.025);
    yoke.add(barrel);
  }
  g.add(yoke);
  return g;
}
