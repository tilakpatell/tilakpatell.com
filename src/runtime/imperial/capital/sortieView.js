// The hangar station taken: the ship's TIE Advanced let go from the ventral bay, flown, and brought
// back up into it. The fighter is the fleet's own model as it is (lib/three/imperial.js); its
// release is the site's one carrier launch (./sortieRules.js). While it is out the ship is the
// officer's (./watch.js), and it is the same ship: its hull turns and gathers way in this scene as
// the officer orders. A room in the tour's shape: it draws itself.

import * as T from 'three';
import { BAY, landingOk } from '../../../lib/capital/hangar';
import { cloneScene, loadGLTF } from '../../../lib/three/gltfCache';
import { imperialHull, lightImperial } from '../../../lib/three/imperial';
import { detailLevel } from '../../../lib/detail';
import { applyAnisotropy } from '../../../lib/three/webgpuParity';
import { createFightDraw } from './fightDraw';
import { craftSpec } from './launchRules';
import { buildOutside } from './outside';
import { createSortieCombat, sortieHudSnapshot, stepSortieCombat, takeFire } from './sortieCombat';
import { approach, CHASE_CAMERA, createFighter, dockAt, launchCameraState, MOUTH, releaseAt, stepFighter } from './sortieRules';
import { fromShip, toShip, turnFromShip, velocityOf } from './space';
import { whyWords } from './words';

const spots = [{ name: 'Chase', position: [0, 0, 0], target: [0, 0, -1] }];
const projV = new T.Vector3();

function projectScreen(point, cam) {
  if (!point || !cam) return null;
  projV.set(point[0], point[1], point[2]).project(cam);
  const nx = projV.x * 0.5 + 0.5;
  const ny = -projV.y * 0.5 + 0.5;
  const onScreen = projV.z >= -1 && projV.z <= 1 && nx >= 0.02 && nx <= 0.98 && ny >= 0.02 && ny <= 0.98;
  return [nx, ny, onScreen];
}

function craftModelUrl(kind) {
  if (kind === 'shuttle') return '/models/galaxy/shuttle.glb';
  return (imperialHull(kind) ?? imperialHull('tieadvanced')).url;
}

export async function sortie(_, { renderer, watch, go, fight, loadFoe }) {
  const craftKind = watch.launchCraft ?? 'tieadvanced';
  const spec = craftSpec(craftKind);
  const [out, file] = await Promise.all([buildOutside({ renderer, watch }), loadGLTF(craftModelUrl(craftKind))]);
  if (!file) throw new Error(`Could not load the ${spec.label}`);
  watch.stand('hangar');
  // Fit the craft to its canon max dimension (TIE/ln 6.4m L × 6.4m W × 7.5m H matches berths.js/hangarCraft.js).
  const model = cloneScene(file);
  const box = new T.Box3().setFromObject(model);
  const boxSize = new T.Vector3();
  box.getSize(boxSize);
  model.scale.setScalar(spec.length / Math.max(1e-6, boxSize.x, boxSize.y, boxSize.z));
  model.rotation.y = Math.PI;
  model.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  applyAnisotropy(model, Math.min(16, renderer.capabilities.getMaxAnisotropy?.() || 16));
  const exhaust = craftKind === 'shuttle' ? null : lightImperial(craftKind, model);
  const camScale = Math.max(1, spec.length / 9.2);
  // Dynamic ion-ignition & bay rim fill light bathing nearby 2K durasteel ribs & clamps on launch/dock.
  const ionLight = new T.PointLight(0x88dcff, 0, 72 * camScale, 2);
  ionLight.name = 'Sortie ion fill';
  ionLight.position.set(0, 1.4 * camScale, 3.8 * camScale);
  ionLight.castShadow = false;
  const craft = new T.Group();
  craft.rotation.order = 'YXZ';
  craft.add(model, ionLight);
  out.scene.add(craft);
  const camera = new T.PerspectiveCamera(CHASE_CAMERA.bayFov, 1, 0.5, 90000);
  out.scene.add(camera);
  // the same fight, seen from the fighter: the ship's batteries firing as the officer fights her
  const battle = fight ? createFightDraw({ scene: out.scene, fight, loadFoe, tier: detailLevel(), hull: out.hull, watch, model: out.model }) : null;
  const buffer = new T.Vector2();

  const start = watch.ship().bay;
  let phase, t0 = watch.now, from = null, note = '';
  let returnDest = 'hangar';
  let pendingDock = null;
  let wasQ = false;
  let wasT = false;
  const combat = createSortieCombat(craftKind === 'shuttle' ? 'tie' : craftKind);
  const combatReader = fight?.reader?.() ?? null;
  if (start.phase === 'flying' && watch.fighter) phase = 'fly';
  else if (start.phase === 'docked') {
    const r = watch.give({ type: 'launch' });
    phase = r.ok ? 'release' : 'held';
    note = whyWords(r.why);
  } else {
    // (found mid-launch or mid-landing: taken up from the release's start)
    phase = 'release';
    t0 = start.at;
  }
  const v = new T.Vector3(), aim = new T.Vector3(), want = new T.Vector3(), wantAim = new T.Vector3(), up = new T.Vector3();
  const q = new T.Quaternion(), tilt = new T.Quaternion(), rollQ = new T.Quaternion(), X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1);
  let first = true;
  let rollSmooth = 0;
  let shadeTick = 0;
  const lastShadePos = new T.Vector3(Infinity, 0, 0);

  // the fighter held to the ship: a place in its frame, nose pitched by `pitch`
  function ride(at, pitch) {
    craft.position.fromArray(at).applyMatrix4(out.hull.matrixWorld);
    craft.quaternion.copy(out.hull.quaternion).multiply(tilt.setFromAxisAngle(X, pitch));
  }
  function canLand() {
    if (phase !== 'fly' || !watch.fighter) return { ok: false, why: null };
    const a = approach(watch.fighter, watch.pose, watch.ship().motion);
    return landingOk(a.mouth, a.fighter);
  }
  // Smooth tractor-beam recovery into the ventral bay, returning to Bridge or Hangar.
  function beginDock(dest = 'hangar') {
    returnDest = dest;
    if (phase === 'held') {
      go(dest);
      return true;
    }
    if (phase === 'dock' || phase === 'done') return true;
    if (phase === 'release') {
      pendingDock = dest;
      note = `Tractor recovery queued · returning to ${dest === 'bridge' ? 'bridge' : 'hangar'}`;
      return true;
    }
    if (!watch.fighter) return false;
    // Align into the ventral capture funnel if outside it so the real land order succeeds.
    if (!canLand().ok) {
      const sv = velocityOf(watch.pose, watch.ship().motion);
      const climb = turnFromShip(watch.pose, [0, 32, 0]);
      const vel = [sv[0] + climb[0], sv[1] + climb[1], sv[2] + climb[2]];
      const spd = Math.hypot(vel[0], vel[1], vel[2]) || 32;
      watch.fighter = {
        ...watch.fighter,
        at: fromShip(watch.pose, [MOUTH.at[0], MOUTH.at[1] - 115, MOUTH.at[2]]),
        yaw: Math.atan2(vel[0], -vel[2]),
        pitch: Math.asin(Math.max(-1, Math.min(1, vel[1] / spd))),
        speed: spd,
        yawRate: 0,
        pitchRate: 0,
        bank: 0,
      };
    }
    const r = watch.give({ type: 'land', ...approach(watch.fighter, watch.pose, watch.ship().motion) });
    if (r.ok) {
      from = toShip(watch.pose, watch.fighter.at);
      phase = 'dock';
      t0 = watch.now;
      note = `Tractoring into ventral bay · returning to ${dest === 'bridge' ? 'bridge' : 'hangar'}`;
      return true;
    }
    note = whyWords(r.why);
    return false;
  }

  return {
    scene: out.scene, camera, spots, live: true,
    outside: out,
    craftKind,
    dock: beginDock,
    note: () => note,
    hud() {
      if (phase !== 'fly' || !watch.fighter || !fight) return null;
      const snap = sortieHudSnapshot(combat, watch.fighter, fight.battle);
      const foe = snap.target ? fight.battle.foes.find((f) => f.id === snap.target.id) : null;
      const targetScreen = foe ? projectScreen(foe.at, camera) : null;
      const leadScreen = snap.target?.lead ? projectScreen(snap.target.lead, camera) : null;
      return { ...snap, targetScreen, leadScreen };
    },
    nearby: () => (phase === 'held' ? 'hangar' : canLand().ok ? 'landing' : null),
    enter() {
      if (phase === 'held') return true;
      returnDest = 'hangar';
      const r = watch.give({ type: 'land', ...approach(watch.fighter, watch.pose, watch.ship().motion) });
      note = whyWords(r.why);
      if (r.ok) {
        from = toShip(watch.pose, watch.fighter.at);
        phase = 'dock';
        t0 = watch.now;
      }
      return false;
    },
    select() {},
    draw(key, dt, stick) {
      out.sync();
      out.hull.updateMatrixWorld(true);
      const ship = watch.ship();
      const t = watch.now - t0;
      let localY = MOUTH.at[1];
      let dockProgress = 0;
      let boostOn = false;
      let throttleVal = 0.5;
      if (phase === 'held') {
        const p0 = releaseAt(0, spec);
        localY = p0.at[1];
        ride(p0.at, 0);
      } else if (phase === 'release') {
        const r = releaseAt(t, spec);
        localY = r.at[1];
        ride(r.at, r.pitch);
        if (r.handOver) {
          watch.fighter = createFighter(r, watch.pose, ship.motion.speed, spec);
          phase = 'fly';
          if (pendingDock) {
            const dest = pendingDock;
            pendingDock = null;
            beginDock(dest);
          }
        }
      } else if (phase === 'fly') {
        throttleVal = 0.5 + 0.5 * (key('ArrowUp') - key('ArrowDown'));
        boostOn = Boolean(key('ShiftLeft') || key('ShiftRight'));
        const f = (watch.fighter = stepFighter(watch.fighter, {
          yaw: key('KeyD') - key('KeyA') + (stick?.x ?? 0),
          pitch: key('KeyS') - key('KeyW') + (stick?.y ?? 0),
          throttle: throttleVal,
          boost: boostOn,
        }, dt, spec));
        craft.position.fromArray(f.at);
        craft.rotation.set(f.pitch, -f.yaw, f.bank);
        // Personal craft combat through the single battle (by: 'fighter', no duplicate bolts).
        if (fight && spec.canFire) {
          const downQ = Boolean(key('KeyQ'));
          const downT = Boolean(key('KeyT'));
          const cycleWeapon = downQ && !wasQ;
          const cycleTarget = downT && !wasT;
          wasQ = downQ;
          wasT = downT;
          const heard = combatReader ? combatReader.drain() : [];
          for (const ev of heard) {
            if (ev.type === 'fighter-hit') takeFire(combat, { by: ev.by, damage: ev.damage });
          }
          stepSortieCombat(combat, {
            fighter: f,
            battle: fight.battle,
            input: { fire: Boolean(key('Space')), boost: boostOn, cycleWeapon, cycleTarget },
            dt,
            shipPose: watch.pose,
            tractorWorks: Boolean(ship.systems?.tractor && !ship.systems.tractor.out),
            events: heard,
          });
        }
        const why = canLand().why;
        // (only the bay's own advice, and only near it: far off there is nothing to say)
        note = why && why !== 'far' ? whyWords(why) : '';
      } else if (phase === 'dock') {
        const dp = dockAt(t, from, spec);
        localY = dp[1];
        dockProgress = Math.min(1, Math.max(0, t / Math.max(0.1, BAY.land)));
        ride(dp, 0);
        if (ship.bay.phase === 'docked' || t > BAY.land + 0.5) {
          watch.fighter = null;
          phase = 'done';
          go(returnDest);
        }
      }
      if (exhaust) exhaust.visible = phase === 'fly' || (phase === 'release' && releaseAt(t, spec).engines);
      // C2 multi-stage bay launch crane, dynamic ion-ignition fill light, mag-con ripple & FOV breathe.
      craft.updateMatrixWorld(true);
      const camState = launchCameraState(phase, t, spec, { boost: boostOn, throttle: throttleVal, craftY: localY, dockProgress });
      ionLight.intensity = camState.engineLight;
      const magMesh = out.magField;
      if (magMesh?.material) {
        const baseOp = magMesh.userData.baseOpacity ?? 0.24;
        const baseEm = magMesh.userData.baseEmissive ?? 1.35;
        const idle = 0.025 * Math.sin(watch.now * 1.85);
        magMesh.material.opacity = Math.min(0.88, Math.max(0.12, baseOp + idle + 0.34 * camState.magPulse));
        magMesh.material.emissiveIntensity = baseEm + 2.4 * camState.magPulse;
        if (magMesh.material.map) magMesh.material.map.offset.y = (watch.now * 0.015) % 1;
      }

      v.fromArray(camState.offset).applyQuaternion(craft.quaternion);
      want.copy(craft.position).add(v);
      wantAim.fromArray(camState.target).applyQuaternion(craft.quaternion).add(craft.position);
      if (first) {
        camera.position.copy(want);
        aim.copy(wantAim);
        rollSmooth = camState.roll;
        camera.fov = camState.fov;
        camera.updateProjectionMatrix();
      } else {
        const kPos = 1 - Math.exp(-dt * (phase === 'fly' ? 9.5 : 6.0));
        const kAim = 1 - Math.exp(-dt * (phase === 'fly' ? 12.0 : 6.5));
        camera.position.lerp(want, kPos);
        aim.lerp(wantAim, kAim);
        rollSmooth += (camState.roll - rollSmooth) * (1 - Math.exp(-dt * 5.0));
        const nextFov = camera.fov + (camState.fov - camera.fov) * (1 - Math.exp(-dt * 5.0));
        if (Math.abs(nextFov - camera.fov) > 0.01) {
          camera.fov = nextFov;
          camera.updateProjectionMatrix();
        }
      }
      first = false;
      up.set(0, 1, 0).applyQuaternion(q.copy(craft.quaternion).multiply(rollQ.setFromAxisAngle(Z, rollSmooth)));
      camera.up.lerp(up, 0.22).normalize();
      camera.lookAt(aim);
      // near the hull the fighter is in its shadow, which moves as it does (throttled to cut 4K shadow redraws)
      if (craft.position.distanceToSquared(out.hull.position) < 1.2e6) {
        if (++shadeTick >= 4 || craft.position.distanceToSquared(lastShadePos) > 36) {
          shadeTick = 0;
          lastShadePos.copy(craft.position);
          out.shade();
        }
      }
      battle?.update(dt, camera, renderer.getDrawingBufferSize(buffer).y);
      out.draw(camera);
      return true;
    },
    dispose() {
      combatReader?.close?.();
      battle?.dispose();
      ionLight.dispose?.();
      exhaust?.geometry?.dispose();
      exhaust?.material?.dispose();
      out.dispose();
    },
  };
}
