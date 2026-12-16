// The gunnery station taken: one battery from its own mount on the hull, laid by the gunner's eye
// inside its arc and fired by hand. Its bolts are slow (lib/capital/batteries.js: 600 m/s for a
// heavy gun), so the gunner leads: the one help is a mark in space where a bolt fired now would
// meet the foe they look at (./gunnery.js's leadOn). The gun's reload and heat are read off a
// gauge on the sight itself. The ship's other batteries fight on under its own command. A room in
// the tour's shape: it draws itself.

import * as T from 'three';
import { KINDS } from '../../../lib/capital/batteries';
import { detailLevel } from '../../../lib/detail';
import { gaugeOf, lookOf, markedFoe, nextBattery, SLEW, turnOf } from './batteryRules';
import { createFightDraw } from './fightDraw';
import { sensorReach } from './damageRules';
import { fireByHand, layIn, leadOn, muzzleOf } from './gunnery';
import { buildOutside } from './outside';
import { fromShip, turnFromShip } from './space';
import { whyWords } from './words';

// how far over the plating a gun's muzzle stands, and the gunner's eye over the muzzle (metres)
export const MUZZLE_UP = 7;
export const EYE_UP = 3.2;
// (over and behind the gun house, so its barrels lie along the bottom of the sight)
export const TURRET_EYE = 13;
export const TURRET_BACK = 10;

const spots = [{ name: 'Sight', position: [0, 0, 0], target: [0, 0, -1] }];

// each battery where the layout puts it, stood on the hull's own surface there (a ray down onto the model)
function mountsOn(hull, model, ship) {
  const ray = new T.Raycaster();
  const down = new T.Vector3(0, -1, 0);
  const from = new T.Vector3();
  const out = {};
  hull.updateMatrixWorld(true);
  const plate = model.getObjectByName('Hull') ?? model;
  for (const b of Object.values(ship.batteries)) {
    from.set(b.at[0], 600, b.at[2]).applyMatrix4(hull.matrixWorld);
    ray.set(from, down.set(0, -1, 0).transformDirection(hull.matrixWorld));
    const hit = ray.intersectObject(plate, true)[0];
    const y = hit ? hull.worldToLocal(hit.point.clone()).y : b.at[1];
    out[b.id] = [b.at[0], y + MUZZLE_UP, b.at[2]];
  }
  return out;
}

function sightGauge() {
  const group = new T.Group();
  const metal = new T.MeshStandardMaterial({ color: 0x1c2026, metalness: 0.9, roughness: 0.4 });
  const frame = new T.Mesh(new T.BoxGeometry(0.34, 0.012, 0.05), metal);
  const lit = (hex) => new T.MeshStandardMaterial({ color: 0x050607, emissive: hex, emissiveIntensity: 1.6, roughness: 0.6 });
  const heat = new T.Mesh(new T.BoxGeometry(0.15, 0.008, 0.02), lit(0xffa040));
  const reload = new T.Mesh(new T.BoxGeometry(0.15, 0.008, 0.02), lit(0x7fd0ff));
  heat.position.set(-0.085, 0.01, 0);
  reload.position.set(0.085, 0.01, 0);
  group.add(frame, heat, reload);
  return {
    group,
    set({ heat: h, locked, reload: r }) {
      heat.scale.x = Math.max(0.02, h);
      heat.material.emissive.setHex(locked ? 0xff3020 : 0xffa040);
      reload.scale.x = Math.max(0.02, 1 - r);
    },
    dispose() {
      for (const m of [frame, heat, reload]) m.geometry.dispose(), m.material.dispose();
    },
  };
}

export async function battery(_, { renderer, watch, fight, loadFoe }) {
  const out = await buildOutside({ renderer, watch });
  watch.stand('gunnery');
  const tier = detailLevel();
  const draw = createFightDraw({ scene: out.scene, fight, loadFoe, tier, hull: out.hull, watch , model: out.model });
  out.sync();
  // (the heavy guns' muzzles are their turrets' barrels, kept by the fight's drawing: the rest by a ray)
  fight.mounts = { ...mountsOn(out.hull, out.model, watch.ship()), ...fight.mounts };
  fight.laid = {};
  let id = fight.manned && watch.ship().batteries[fight.manned] ? fight.manned : 'starboard-1';
  if (!watch.ship().batteries[id]) id = Object.keys(watch.ship().batteries)[0];
  fight.manned = id;

  const seat = new T.Group();
  out.hull.add(seat);
  const camera = new T.PerspectiveCamera(50, 1, 0.2, 90000);
  camera.rotation.order = 'YXZ';
  seat.add(camera);
  const gauge = sightGauge();
  gauge.group.position.set(0, -0.3, -0.9);
  gauge.group.scale.setScalar(0.7);
  camera.add(gauge.group);
  // the lead's mark: a thin ring in space where the bolt and the foe would meet, dim, never a label
  const mark = new T.Mesh(new T.TorusGeometry(1, 0.035, 8, 48), new T.MeshBasicMaterial({ color: new T.Color(0.5, 2.2, 0.8), transparent: true, opacity: 0.85, depthTest: false, toneMapped: false }));
  mark.visible = false;
  mark.renderOrder = 7;
  out.scene.add(mark);

  const held = new Set();
  const events = new AbortController();
  let note = '', kick = 0;
  function take(next) {
    id = fight.manned = next;
    const b = watch.ship().batteries[id];
    // a turret's gunner sits over its house, the barrels under their eye; any other gun's over its muzzle
    if (b.kind === 'heavy') seat.position.fromArray(b.at).y += TURRET_EYE;
    else seat.position.fromArray(muzzleOf(b, fight.mounts)).y += EYE_UP;
    fight.laid = {};
    camera.rotation.set(0.05, -b.facing, 0);
    note = '';
  }
  take(id);
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    if (e.code === 'Space') {
      held.add('Space');
      e.preventDefault();
    } else if ((e.code === 'BracketRight' || e.code === 'Tab') && !e.repeat) {
      take(nextBattery(watch.ship(), id, e.shiftKey ? -1 : 1));
      e.preventDefault();
    } else if (e.code === 'BracketLeft' && !e.repeat) take(nextBattery(watch.ship(), id, -1));
  }, { signal: events.signal });
  window.addEventListener('keyup', (e) => held.delete(e.code), { signal: events.signal });
  window.addEventListener('blur', () => held.clear(), { signal: events.signal });
  const size = new T.Vector2();

  return {
    scene: out.scene, camera, spots, live: true,
    outside: out,
    note: () => note,
    nearby: () => 'bridge',
    // (the tour's own placing turns the eye to its spot's target: the gun goes back to its arc's middle)
    select() { take(id); },
    // (the tour's touch buttons: the next battery)
    next: () => take(nextBattery(watch.ship(), id)),
    draw(key, dt, stick) {
      out.sync();
      const ship = watch.ship();
      const b = ship.batteries[id];
      // the eye is the gun: turned by the drag, the keys and the stick, and held inside the arc
      const r = camera.rotation;
      r.y -= (key('KeyD') - key('KeyA') + key('ArrowRight') - key('ArrowLeft') + (stick?.x ?? 0)) * SLEW * dt;
      r.x += (key('KeyW') - key('KeyS') + key('ArrowUp') - key('ArrowDown') - (stick?.y ?? 0)) * SLEW * dt;
      const dir = layIn(b, lookOf(r.y, r.x));
      const laid = turnOf(dir);
      r.set(laid.pitch, laid.yaw, 0);
      fight.laid[id] = dir;
      if (held.has('Space') || key('Space')) {
        const shot = fireByHand(watch, fight.battle, id, dir, fight.mounts);
        if (shot.ok) kick = 1;
        // (a reload is the gun's own rhythm, read off the gauge: only what stops the gun is said)
        note = shot.ok || shot.why === 'reload' ? '' : whyWords(shot.why);
      }
      kick = Math.max(0, kick - dt * 4);
      camera.position.set(0, 0, kick * 0.6 + (b.kind === 'heavy' ? TURRET_BACK : 0));
      gauge.set(gaugeOf(b, watch.now));
      const from = fromShip(watch.pose, muzzleOf(b, fight.mounts));
      const foe = markedFoe(fight.battle, from, turnFromShip(watch.pose, dir), { small: KINDS[b.kind].small });
      // (the lead is the sensors' work: past what they still see, or blind, the gunner has their eye alone)
      const seen = foe && Math.hypot(foe.at[0] - from[0], foe.at[1] - from[1], foe.at[2] - from[2]) <= sensorReach(ship);
      const aim = seen ? leadOn(watch, b, foe, fight.mounts) : null;
      // (the mark is the gunner's own: a picture taken from outside the ship has none)
      mark.visible = Boolean(aim) && !out.look;
      if (aim) {
        mark.position.fromArray(aim.at);
        mark.scale.setScalar(Math.hypot(aim.at[0] - from[0], aim.at[1] - from[1], aim.at[2] - from[2]) * 0.012);
        mark.quaternion.copy(camera.getWorldQuaternion(mark.quaternion));
        mark.material.opacity = aim.bears ? 0.85 : 0.25;
      }
      renderer.getDrawingBufferSize(size);
      draw.update(dt, camera, size.y);
      out.draw(camera);
      return true;
    },
    dispose() {
      events.abort();
      fight.manned = null;
      fight.laid = {};
      draw.dispose();
      gauge.dispose();
      mark.geometry.dispose();
      mark.material.dispose();
      out.dispose();
    },
  };
}
