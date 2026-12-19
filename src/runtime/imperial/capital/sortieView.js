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
import { BOLTS, spawnBolt } from './battle';
import { createFightDraw } from './fightDraw';
import { craftSpec } from './launchRules';
import { buildOutside } from './outside';
import { approach, createFighter, dockAt, MOUTH, releaseAt, stepFighter, velocityOfFighter } from './sortieRules';
import { forwardOf, fromShip, toShip, turnFromShip, velocityOf } from './space';
import { whyWords } from './words';

const spots = [{ name: 'Chase', position: [0, 0, 0], target: [0, 0, -1] }];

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
  // the fighter: the model fitted to its true length, its nose down −z as the ship's is
  const model = cloneScene(file);
  const box = new T.Box3().setFromObject(model);
  model.scale.setScalar(spec.length / Math.max(1e-6, box.max.z - box.min.z));
  model.rotation.y = Math.PI;
  model.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  const exhaust = craftKind === 'shuttle' ? null : lightImperial(craftKind, model);
  const craft = new T.Group();
  craft.rotation.order = 'YXZ';
  craft.add(model);
  out.scene.add(craft);
  const camera = new T.PerspectiveCamera(55, 1, 0.5, 90000);
  out.scene.add(camera);
  // the same fight, seen from the fighter: the ship's batteries firing as the officer fights her
  const battle = fight ? createFightDraw({ scene: out.scene, fight, loadFoe, tier: detailLevel(), hull: out.hull, watch, model: out.model }) : null;
  const buffer = new T.Vector2();

  const start = watch.ship().bay;
  let phase, t0 = watch.now, from = null, note = '';
  let returnDest = 'hangar';
  let pendingDock = null;
  let nextFire = 0;
  let gunSide = 1;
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
  const v = new T.Vector3(), aim = new T.Vector3(), want = new T.Vector3(), up = new T.Vector3();
  const q = new T.Quaternion(), tilt = new T.Quaternion(), X = new T.Vector3(1, 0, 0);
  let first = true;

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
      if (phase === 'held') ride(releaseAt(0, spec).at, 0);
      else if (phase === 'release') {
        const r = releaseAt(t, spec);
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
        const f = (watch.fighter = stepFighter(watch.fighter, {
          yaw: key('KeyD') - key('KeyA') + (stick?.x ?? 0),
          pitch: key('KeyS') - key('KeyW') + (stick?.y ?? 0),
          throttle: 0.5 + 0.5 * (key('ArrowUp') - key('ArrowDown')),
          boost: Boolean(key('ShiftLeft') || key('ShiftRight')),
        }, dt, spec));
        craft.position.fromArray(f.at);
        craft.rotation.set(f.pitch, -f.yaw, f.bank);
        // Personal craft laser cannons (Space or touch Fire button) fighting alongside launched wings.
        if (fight && spec.canFire && key('Space') && watch.now >= nextFire) {
          nextFire = watch.now + spec.fireEvery;
          gunSide = -gunSide;
          const dir = forwardOf(f);
          const fv = velocityOfFighter(f);
          const side = [Math.cos(f.yaw) * gunSide * (spec.length * 0.16), -0.4, Math.sin(f.yaw) * gunSide * (spec.length * 0.16)];
          const muzzle = [f.at[0] + dir[0] * spec.length * 0.6 + side[0], f.at[1] + dir[1] * spec.length * 0.6 + side[1], f.at[2] + dir[2] * spec.length * 0.6 + side[2]];
          spawnBolt(fight.battle, {
            kind: 'fighter',
            at: muzzle,
            velocity: dir.map((d, i) => d * BOLTS.fighter.speed + fv[i]),
            by: 'ship',
          });
        }
        const why = canLand().why;
        // (only the bay's own advice, and only near it: far off there is nothing to say)
        note = why && why !== 'far' ? whyWords(why) : '';
      } else if (phase === 'dock') {
        ride(dockAt(t, from, spec), 0);
        if (ship.bay.phase === 'docked' || t > BAY.land + 0.5) {
          watch.fighter = null;
          phase = 'done';
          go(returnDest);
        }
      }
      if (exhaust) exhaust.visible = phase === 'fly' || (phase === 'release' && releaseAt(t, spec).engines);
      // the eye: beside and under the fighter while the ship holds it, behind it once it flies
      craft.updateMatrixWorld(true);
      const held = phase !== 'fly';
      const camScale = Math.max(1, spec.length / 9.2);
      v.set((held ? 16 : 0) * camScale, (held ? -7 : 4.5) * camScale, (held ? 30 : 24) * camScale).applyQuaternion(craft.quaternion);
      want.copy(craft.position).add(v);
      if (first) camera.position.copy(want);
      else camera.position.lerp(want, 1 - Math.exp(-dt * (held ? 3 : 9)));
      first = false;
      aim.set(0, held ? 0 : 1.5 * camScale, held ? 0 : -40 * camScale).applyQuaternion(craft.quaternion).add(craft.position);
      up.set(0, 1, 0).applyQuaternion(q.copy(craft.quaternion));
      camera.up.lerp(up, 0.2).normalize();
      camera.lookAt(aim);
      // near the hull the fighter is in its shadow, which moves as it does
      if (craft.position.distanceToSquared(out.hull.position) < 1.2e6) out.shade();
      battle?.update(dt, camera, renderer.getDrawingBufferSize(buffer).y);
      out.draw(camera);
      return true;
    },
    dispose() {
      battle?.dispose();
      exhaust?.geometry?.dispose();
      exhaust?.material?.dispose();
      out.dispose();
    },
  };
}
