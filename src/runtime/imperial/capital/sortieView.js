// The hangar station taken: the ship's TIE Advanced let go from the ventral bay, flown, and brought
// back up into it. The fighter is the fleet's own model as it is (lib/three/imperial.js); its
// release is the site's one carrier launch (./sortieRules.js). While it is out the ship is the
// officer's (./watch.js), and it is the same ship: its hull turns and gathers way in this scene as
// the officer orders. A room in the tour's shape: it draws itself.

import * as T from 'three';
import { BAY } from '../../../lib/capital/hangar';
import { cloneScene, loadGLTF } from '../../../lib/three/gltfCache';
import { imperialHull, lightImperial } from '../../../lib/three/imperial';
import { detailLevel } from '../../../lib/detail';
import { createFightDraw } from './fightDraw';
import { buildOutside } from './outside';
import { approach, createFighter, dockAt, FIGHTER, releaseAt, stepFighter } from './sortieRules';
import { toShip } from './space';
import { landingOk } from '../../../lib/capital/hangar';
import { whyWords } from './words';

const spots = [{ name: 'Chase', position: [0, 0, 0], target: [0, 0, -1] }];

export async function sortie(_, { renderer, watch, go, fight, loadFoe }) {
  const [out, file] = await Promise.all([buildOutside({ renderer, watch }), loadGLTF(imperialHull('tieadvanced').url)]);
  if (!file) throw new Error('Could not load the TIE Advanced');
  watch.stand('hangar');
  // the fighter: the model fitted to its true length, its nose down −z as the ship's is
  const model = cloneScene(file);
  const box = new T.Box3().setFromObject(model);
  model.scale.setScalar(FIGHTER.length / Math.max(1e-6, box.max.z - box.min.z));
  model.rotation.y = Math.PI;
  model.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  const exhaust = lightImperial('tieadvanced', model);
  const craft = new T.Group();
  craft.rotation.order = 'YXZ';
  craft.add(model);
  out.scene.add(craft);
  const camera = new T.PerspectiveCamera(55, 1, 0.5, 90000);
  out.scene.add(camera);
  // the same fight, seen from the fighter: the ship's batteries firing as the officer fights her
  const battle = fight ? createFightDraw({ scene: out.scene, fight, loadFoe, tier: detailLevel(), hull: out.hull, watch , model: out.model }) : null;
  const buffer = new T.Vector2();

  const start = watch.ship().bay;
  let phase, t0 = watch.now, from = null, note = '';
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

  return {
    scene: out.scene, camera, spots, live: true,
    outside: out,
    note: () => note,
    nearby: () => (phase === 'held' ? 'hangar' : canLand().ok ? 'landing' : null),
    enter() {
      if (phase === 'held') return true;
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
      if (phase === 'held') ride(releaseAt(0).at, 0);
      else if (phase === 'release') {
        const r = releaseAt(t);
        ride(r.at, r.pitch);
        if (r.handOver) {
          watch.fighter = createFighter(r, watch.pose, ship.motion.speed);
          phase = 'fly';
        }
      } else if (phase === 'fly') {
        const f = (watch.fighter = stepFighter(watch.fighter, {
          yaw: key('KeyD') - key('KeyA') + (stick?.x ?? 0),
          pitch: key('KeyS') - key('KeyW') + (stick?.y ?? 0),
          throttle: 0.5 + 0.5 * (key('ArrowUp') - key('ArrowDown')),
          boost: Boolean(key('ShiftLeft') || key('ShiftRight')),
        }, dt));
        craft.position.fromArray(f.at);
        craft.rotation.set(f.pitch, -f.yaw, f.bank);
        const why = canLand().why;
        // (only the bay's own advice, and only near it: far off there is nothing to say)
        note = why && why !== 'far' ? whyWords(why) : '';
      } else if (phase === 'dock') {
        ride(dockAt(t, from), 0);
        if (ship.bay.phase === 'docked' || t > BAY.land + 0.5) {
          watch.fighter = null;
          phase = 'done';
          go('hangar');
        }
      }
      if (exhaust) exhaust.visible = phase === 'fly' || (phase === 'release' && releaseAt(t).engines);
      // the eye: beside and under the fighter while the ship holds it, behind it once it flies
      craft.updateMatrixWorld(true);
      const held = phase !== 'fly';
      v.set(held ? 16 : 0, held ? -7 : 4.5, held ? 30 : 24).applyQuaternion(craft.quaternion);
      want.copy(craft.position).add(v);
      if (first) camera.position.copy(want);
      else camera.position.lerp(want, 1 - Math.exp(-dt * (held ? 3 : 9)));
      first = false;
      aim.set(0, held ? 0 : 1.5, held ? 0 : -40).applyQuaternion(craft.quaternion).add(craft.position);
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
