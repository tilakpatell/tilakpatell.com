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
// closer sight; T takes the target nearest the sight; Esc leaves. The pilot's
// client turns a turret on its own ship where the gunner aims.
//
// createRide({ renderer, tier, reduced, coarse, canvas, fire, note, act })
//   fire(at, dir, weaponId, speed, kind): a turret's bolt from `at` along `dir`
//     (the map's space) from ship `kind`'s turret, as the scene's own guns
//     fire one (and say it to the room)
//   note(text): a line over the flight
//   act(name, ...args): the crew pack's action (the client's x.act('crew', …))
// → {
//   tick(now, client, kit, ship): each frame first: the pack told the kit (flying,
//     kind, jump) as it changes and once a second, its seat read five times a
//     second; the station built or let go as the seat comes and goes
//   gunner() → whether this client rides as a gunner now (and has the pilot's poses)
//   pilotId() → the pilot ridden with, or null
//   drive(ship, dt, now, client) → the ship set to the pilot's, ridden (true)
//   view(ship) → the camera's view in the map's space, as scene.js's views are: { target, quat, dist }
//   fov(base) → the lens, closer while the sight's held
//   step(dt, now, ship, targets) → true: the guns aimed, cooled and fired
//   frame(dt, t, camera, light) → the station drawn over the flight: { scene, cam } or null
//     light: { key, keyColour, keyIntensity, fill, fillColour, fillIntensity (the
//     map's lights, toward each in the world's axes), yaw (the map's turn), shield, hit, jump }
//   place(root, { project, hit, kill }): the gunner's HUD written
//   pilotFrame(model, dt): the pilot's ship's turret turned to the gunner's aim
//   key(e, down) → true when the gunner's seat took the key
//   pointer(e, type) → true when it took the pointer
//   dispose()
// }

import * as THREE from 'three';
import { emptyFollow, emptyRide, follow, pushPose, rideAt, stepRide } from '../../../lib/flight/ride';
import { COLD, blocked, dirOf, mountOf, stepAim, stepHeat, turnWant } from '../../../lib/flight/turret';
import { CABIN, cabinEnvironment } from '../../cockpit/cabin';
import { buildStation } from '../../cockpit/stations';
import { AIM } from '../targeting';
import { WEAPONS } from '../../../lib/arms/ship';
import { pairOf } from './pairs';
import { BACK, KITS_MS, STEER, TURRET_WEAPON, gunnerLine, kitChanged, leadOf, mountAt, pickTarget, pilotLine, roleOf, seatOf, shipFrom, toWorld, zoomed } from './rideRules';

const POLL_MS = 200;
// the keys a gunner's seat keeps from the flight (the flight's own, and its own)
const KEPT = new Set(['w', 'a', 's', 'd', 'q', 'e', 'r', 'g', 'v', 'x', 'b', 'f', 'z', 't', 'escape', ' ', 'shift', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', '1', '2', '3']);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

export function createRide({ renderer, tier = 'mid', reduced = false, coarse = false, canvas = null, fire = () => {}, note = () => {}, act = () => false }) {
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
  let lastShot = -Infinity;
  let firing = 0;
  let target = null;
  let lead = null;
  let locked = false; // (the pointer)
  let drag = null;
  let station = null;
  let building = null;
  let stationScene = null;
  let shot = 0;
  let preview = null;
  const previewSnaps = [];
  const stationCam = new THREE.PerspectiveCamera(60, 1, 0.02, 60);
  stationCam.rotation.order = 'YXZ';
  const shipQ = new THREE.Quaternion();
  const aimQ = new THREE.Quaternion();
  const yawQ = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const v = new THREE.Vector3();
  const lightTmp = new THREE.Vector3();
  // the pilot's side: a turret on the ship's model
  let mesh = null;
  let pilotAim = { y: 0, p: 0.1 };

  const firingNow = () => trigger.mouse || trigger.key || trigger.touch || trigger.pad;
  const mount = () => mountOf(seat?.kind) ?? null;

  const dropStation = () => {
    building = null;
    if (!station) return;
    station.dispose();
    stationScene?.environment?.dispose?.();
    stationScene = null;
    station = null;
  };
  const makeStation = async (kind) => {
    if (building === kind || station?.kind === kind) return;
    dropStation();
    building = kind;
    const s = await buildStation(kind, { tier: coarse && tier === 'high' ? 'mid' : tier, reduced });
    if (building !== kind || !s) {
      s?.dispose();
      return;
    }
    const sc = new THREE.Scene();
    sc.add(s.inside);
    if (renderer) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      sc.environment = cabinEnvironment(pmrem, { ...CABIN, ...s.envLook });
      sc.environmentIntensity = 0.45;
      pmrem.dispose();
    }
    station = s;
    stationScene = sc;
    building = null;
  };
  const letGoPointer = () => {
    if (locked && typeof document !== 'undefined' && document.pointerLockElement === canvas) document.exitPointerLock?.();
    trigger = { mouse: false, key: false, touch: false, pad: false };
    zoom.held = false;
    drag = null;
  };
  const sit = (next, ship = null) => {
    const was = role;
    const r = roleOf(next);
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
      makeStation(next.kind);
      note(gunnerLine(next));
    }
    if (r === 'gunner' && station && station.kind !== next.kind) makeStation(next.kind);
    if (was === 'gunner' && r !== 'gunner') {
      letGoPointer();
      dropStation();
      // (out of the pilot's hold, beside their ship, at its speed)
      if (ridden && ship) api.stepOut(ship);
      ridden = null;
      note(BACK);
    }
    if (r === 'pilot' && was !== 'pilot') note(pilotLine(next));
  };

  const api = {
    tick(now, client, kit, ship = null) {
      const k = { flying: Boolean(kit.flying), kind: kit.kind ?? null, jump: Boolean(kit.jump) };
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
    drive(ship, dt, now, client) {
      // (a preview rides your own ship as it is, a pose a tenth of a second)
      if (preview && ship && now - lastAt >= 100) previewSnaps.push({ ...ship, shield: 100, hidden: false, at: now });
      if (previewSnaps.length > 12) previewSnaps.shift();
      const p = preview ? { snaps: previewSnaps } : client?.peers?.get(seat?.pilot?.id);
      for (const snap of p?.snaps ?? []) {
        if (!(snap.at > lastAt)) continue;
        lastAt = snap.at;
        buf = pushPose(buf, snap, snap.at);
      }
      buf = stepRide(buf, dt);
      const r = rideAt(buf, now);
      if (!r) return false;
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
      // a pad: the right stick aims, the right trigger fires, the left holds the sight, B leaves
      const pad = typeof navigator !== 'undefined' ? [...(navigator.getGamepads?.() ?? [])].find(Boolean) : null;
      if (pad) {
        const sx = Math.abs(pad.axes[2] ?? 0) > 0.12 ? pad.axes[2] : 0;
        const sy = Math.abs(pad.axes[3] ?? 0) > 0.12 ? pad.axes[3] : 0;
        if (sx || sy) want = turnWant(want, sx * STEER.pad * dt * (1 - zoom.k * STEER.zoom), sy * STEER.pad * dt * (1 - zoom.k * STEER.zoom), m.arc);
        trigger.pad = (pad.buttons[7]?.value ?? 0) > 0.4;
        zoom.held = zoom.held || (pad.buttons[6]?.value ?? 0) > 0.4;
        if (pad.buttons[1]?.pressed) act('leave');
      }
      aim = stepAim(aim, want, m.arc, m.slew, dt);
      zoom.k += ((zoom.held ? 1 : 0) - zoom.k) * (reduced ? 1 : 1 - Math.exp(-dt * 10));
      const dirShip = dirOf(aim);
      const dir = toWorld(dirShip, ship);
      const from = mountAt(ship, m, dirShip, 0.12);
      const w = WEAPONS[TURRET_WEAPON[seat.kind] ?? 'blaster'];
      const boltSpeed = AIM.bolt * w.speed;
      // the target: kept while it's still there, else none (T picks one)
      if (target && !targets.includes(target)) target = targets.find((t) => t.id === target.id) ?? null;
      // (a bolt flies at its own speed and the ship's, along its way: scene.js's fire)
      lead = leadOf(from, boltSpeed + Math.max(0, ship.speed), target) ?? null;
      // the guns: at their cadence while the trigger's held, not locked, not against the hull
      let shots = 0;
      const wantFire = firingNow() && !heat.locked && !blocked(want, m.arc) && !blocked(aim, m.arc);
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
      act('aim', { y: aim.y, p: aim.p, f: firingNow() });
      return true;
    },
    pick(targets, ship) {
      const m = mount();
      if (!m) return;
      const dirShip = dirOf(aim);
      target = pickTarget(targets, mountAt(ship, m, dirShip, 0), toWorld(dirShip, ship), AIM.cone) ?? null;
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
        shipQ.setFromEuler(euler.set(ridden.pitch || 0, ridden.heading, -(ridden.bank || 0), 'YXZ'));
        yawQ.setFromAxisAngle(Y_AXIS, light.yaw ?? 0).multiply(shipQ).invert();
        const key = lightTmp.copy(light.key).applyQuaternion(yawQ).toArray();
        const fill = lightTmp.copy(light.fill).applyQuaternion(yawQ).toArray();
        station.rig.apply({
          key: { dir: key, colour: [light.keyColour.r, light.keyColour.g, light.keyColour.b], intensity: light.keyIntensity },
          fill: { dir: fill, colour: [light.fillColour.r, light.fillColour.g, light.fillColour.b], intensity: light.fillIntensity },
          shield: ridden.shield ?? 100,
          boost: ridden.boost ? 1 : 0,
          hit: light.hit ?? null,
          jump: seat?.jump ? 1 : 0,
          t,
          dt,
        });
      }
      const m = mount();
      station.update(dt, t, {
        aim,
        heat: heat.v,
        locked: heat.locked,
        firing,
        read: { heat: heat.v, locked: heat.locked, yaw: aim.y, pitch: aim.p, blocked: m ? blocked(want, m.arc) : false, target: target ? { name: target.name ?? target.kind ?? 'Target', range: target.range ?? 0 } : null },
      });
      return { scene: stationScene, cam: stationCam };
    },
    place(root, { project, hit = 0, kill = 0, ship = null } = {}) {
      if (!root) return;
      const on = role === 'gunner' && Boolean(ridden);
      const pilotOn = role === 'pilot';
      if (root.dataset.on !== String(on)) root.dataset.on = String(on);
      if (root.dataset.pilot !== String(pilotOn)) root.dataset.pilot = String(pilotOn);
      if (pilotOn) {
        const line = root.querySelector('[data-g="crew"]');
        const text = `${pilotLine(seat)} · ${seat?.gunner?.name ?? ''}`;
        if (line && line.textContent !== text) line.textContent = text;
        return;
      }
      if (!on) return;
      const m = mount();
      const set = (sel, fn) => {
        const el = root.querySelector(sel);
        if (el) fn(el);
      };
      if (root.dataset.kind !== seat.kind) root.dataset.kind = seat.kind;
      root.dataset.zoom = String(zoom.k > 0.5);
      root.dataset.locked = String(locked || coarse);
      root.dataset.jump = String(Boolean(seat.jump));
      set('[data-g="who"]', (el) => {
        const text = gunnerLine(seat);
        if (el.textContent !== text) el.textContent = text;
      });
      set('[data-g="pilot"]', (el) => {
        const text = `${seat.pair?.pilot ?? 'Pilot'} · ${seat.pilot?.name ?? ''}`;
        if (el.textContent !== text) el.textContent = text;
      });
      root.style.setProperty('--heat', heat.v.toFixed(3));
      root.style.setProperty('--yaw', `${(-aim.y * 180) / Math.PI}deg`);
      root.style.setProperty('--shield', String(Math.max(0, Math.min(1, (ridden.shield ?? 100) / 100))));
      const state = heat.locked ? 'locked' : m && blocked(want, m.arc) ? 'blocked' : target ? 'target' : 'ready';
      if (root.dataset.state !== state) root.dataset.state = state;
      root.dataset.hit = String(hit > 0);
      root.dataset.kill = String(kill > 0);
      // the lead pip and the lock's bracket, on the target
      const spot = { x: 0, y: 0, z: 0 };
      set('[data-g="lead"]', (el) => {
        if (lead && project) project(lead.x, lead.y, lead.z, spot);
        const shown = Boolean(lead && spot.z > 0);
        el.hidden = !shown;
        if (shown) el.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`;
      });
      set('[data-g="lock"]', (el) => {
        if (target && project) project(target.at.x, target.at.y, target.at.z, spot);
        const shown = Boolean(target && spot.z > 0);
        el.hidden = !shown;
        if (!shown) return;
        el.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`;
        const d = ship ? Math.hypot(target.at.x - ship.x, target.at.y - ship.y, target.at.z - ship.z) : 0;
        target.range = d;
        const label = el.querySelector('b');
        const text = `${target.name ?? target.kind ?? ''} ${Math.round(d)}`;
        if (label && label.textContent !== text) label.textContent = text;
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
      if (role !== 'gunner') return false;
      const key = e.key.toLowerCase();
      if (!KEPT.has(key)) return false;
      if (down && e.repeat && key !== 'f') return true;
      e.preventDefault?.();
      if (key === 'f') trigger.key = down;
      if (key === 'z') zoom.held = down;
      if (key === 't' && down) api.wantPick = true;
      if (key === 'escape' && down) act('leave');
      return true;
    },
    pointer(e, type) {
      if (role !== 'gunner') return false;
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
          if (e.button === 2) zoom.held = true;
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
          if (e.button === 2) zoom.held = false;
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
      if (role !== 'gunner') return;
      if (what === 'fire') trigger.touch = on;
      if (what === 'zoom') zoom.held = on;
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
    // __universeDebug.gunner(kind, aim); null leaves it)
    preview(kind, at = null) {
      preview = kind && mountOf(kind) ? { role: 'gunner', n: 0, pilot: { id: '__preview', name: 'Preview' }, gunner: { id: '__me', name: 'You' }, kind, jump: false, aim: null, pair: pairOf(kind) } : null;
      previewSnaps.length = 0;
      polled = -Infinity;
      if (at) want = aim = { y: at.y ?? 0, p: at.p ?? 0 };
    },
    debug: () => ({ role, seat, aim, want, heat, zoom: zoom.k, target: target?.id ?? null, built: station?.kind ?? null, ridden: Boolean(ridden), shots: shot }),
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
