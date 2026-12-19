// The fight, drawn: the enemy's ships as the galaxy's own models at their true lengths, every bolt
// a lit volume (lib/three/bolts.js's: a core past the bloom's threshold inside shells of its own
// colour), all of a kind in one instanced draw; a pool of real lights handed each frame to the
// bolts and blasts that light most of the screen, so a bolt lights the hull it leaves and the ship
// it passes; hits as fireballs (lib/three/explosions.js) with their own light; and a hit on a
// shield drawn on the shield's own shape, a shell round the ship that shows only where it is struck.
//
//   BOLT_LOOK: each kind's size (metres) and light (candela, reach); SIDE_COLOUR, ION_COLOUR, colourOf:
//     its colour (linear, past white) by whose it is; sideOf(bolt, sides) → 'empire' | 'rebel'
//   boltLights(bolts, cap, sides) → candidates for the pool (pure): the newest `cap` bolts of each kind,
//     each lighting in its own side's colour
//   shieldSize(metres) → [x, y, z] the shell's half sizes for a ship that long (pure)
//   createFightDraw({ scene, fight, loadFoe, tier, hull, watch }) → { update(dt, camera, height), dispose() }
//     with `hull` (the ship's own drawn frame) and `watch`, the enemy's hits on the ship are drawn too:
//     a mark struck white-hot on the plating where it landed, cooling as it rides with the ship (a
//     ripple in its place while the shields stand: lib/three/fx/hullScars.js), a burst there, and a
//     fire that keeps burning, with its light, on every system knocked out (lib/capital/systems.js's scarsOf)
//     with `model` (the hull lane's root) too, the hull's eight turrets are turned, recoiled and fired
//     from (./turretsAim.js), and each new mark of scarsOf is burnt into the plating by the hull
//     lane's scar (lib/three/hullSurface.js)
//     a foe whose model has its own turrets (loadFoe's userData.turrets) has each turned toward the ship
//     at FOE_SLEW, and darkened once that gun is knocked out (battle.js's gunHealth)
//     `frame`: the group the fight is hung in where its space is not the scene's own (the bridge's:
//     ./bridgeGlass.js), for what is worked out in the world
//   FIRE_EVERY: seconds between a burning system's bursts
//   The look (every name above but createFightDraw and FOE_SLEW) is ./fightFx.js's, moved there as it was on
//   17 December and lent here; this file keeps the frame: the foes' models, their turrets and the hull's own

import { HULLS } from '../../../data/hulls';
import { elevation, slewTo } from './foeAim';
import * as T from 'three';
import { setTurretOut } from '../../../lib/three/destroyerTurrets';
import { createTurretsAim } from './turretsAim';
import { createFightFx } from './fightFx';

// The look is ./fightFx.js's (the ships' detail and destruction lane's): its names are lent here as they were
export { BOLT_LOOK, ION_COLOUR, SIDE_COLOUR, boltLights, colourOf, shieldSize, sideOf, FIRE_EVERY, SECTION_BLAST, POOL } from './fightFx';
// radians a second a foe's own turret turns at
export const FOE_SLEW = 0.5;
const TAU = Math.PI * 2;

export function createFightDraw({ scene, fight, loadFoe = null, tier = 'high', hull = null, watch = null, model = null, frame = null }) {
  const { battle } = fight;
  const way = new T.Vector3();
  // the look: the bolts, the light pool, the blasts, the shells, the marks and the fires (./fightFx.js)
  const fx = createFightFx({ scene, fight, tier, hull, watch, model });
  const drawn = new Map(); // foe id → { root, shell, hits, at }
  const aimAt = new T.Vector3(), local = new T.Vector3();
  // the hull's own turrets worked
  const turrets = model && watch ? createTurretsAim({ model, watch, fight }) : null;
  let dead = false;

  function add(foe) {
    const root = new T.Group();
    scene.add(root);
    const row = { root, shell: null, hits: null, slot: 0, foe };
    // a capital's shield shell, the look's, hung on it
    const shield = fx.shellFor(foe);
    if (shield) {
      root.add(shield.shell);
      row.shell = shield.shell;
      row.hits = shield.hits;
    }
    drawn.set(foe.id, row);
    loadFoe?.(foe.kind).then(
      (model) => {
        if (!model) return;
        if (dead || !drawn.has(foe.id)) return;
        model.scale.setScalar(foe.metres ?? foe.radius * 3);
        model.traverse((o) => {
          if (o.isMesh) o.castShadow = o.receiveShadow = true;
        });
        root.add(model);
        row.turrets = model.userData.turrets ?? [];
      },
      () => {},
    );
  }

  return {
    update(dt, camera, height = 720) {
      fx.chain(dt);
      turrets?.update(dt);
      // the enemy, where the battle has them, each heading the way it moves
      for (const foe of battle.foes) {
        if (!drawn.has(foe.id)) add(foe);
        const { root } = drawn.get(foe.id);
        root.position.fromArray(foe.at);
        way.fromArray(foe.velocity);
        if (way.lengthSq() > 1) root.lookAt(way.multiplyScalar(-1).add(root.position)); // (lookAt points +z at it: the bow is −z)
      }
      // the ship's own squadrons, out: TIE fighters, interceptors and bombers at their true hull lengths
      for (const fr of battle.friends) {
        if (!drawn.has(fr.id)) add({ ...fr, small: true, metres: fr.metres ?? HULLS[fr.kind]?.metres ?? 7.24 });
        const { root } = drawn.get(fr.id);
        root.position.fromArray(fr.at);
        way.fromArray(fr.velocity);
        if (way.lengthSq() > 1) root.lookAt(way.multiplyScalar(-1).add(root.position));
      }
      // a foe's own turrets, where its model has them: each turned toward the ship it fires on, and gone dark once knocked out
      if (watch) {
        // (the ship's place in the world: through the group the fight hangs in, where it hangs in one)
        aimAt.fromArray(watch.pose.at);
        if (frame) frame.localToWorld(aimAt);
        for (const row of drawn.values()) {
          if (!row.turrets?.length) continue;
          for (const t of row.turrets) {
            const alive = !row.foe.gunHealth || t.gun < 0 || row.foe.gunHealth[t.gun] > 0;
            if (t.house) setTurretOut(t.mount, !alive);
            if (!alive) {
              if (!t.house && !t.dark) {
                // (its own copy of the material, so its neighbours keep their light)
                const mesh = t.pivot.children[0];
                if (mesh?.material) {
                  mesh.material = mesh.material.clone();
                  mesh.material.color.multiplyScalar(0.18);
                  if (mesh.material.emissive) mesh.material.emissive.setScalar(0);
                }
                t.dark = true;
              }
              continue;
            }
            // (the way to the ship in the mount's own frame, whose y is the foe's up)
            t.mount.worldToLocal(local.copy(aimAt));
            const want = Math.atan2(local.x, local.z) - Math.atan2(t.rest[0], t.rest[2]);
            const off = ((((want - t.pivot.rotation.y + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
            t.pivot.rotation.y += Math.sign(off) * Math.min(Math.abs(off), FOE_SLEW * dt);
            // (a gun with barrels of its own lifts them to the ship: the kit's, +x down, so up is −x; the house's, −z ahead, so up is +x)
            if (t.barrels) {
              const sign = t.house ? 1 : -1;
              t.barrels.rotation.x = sign * slewTo(sign * t.barrels.rotation.x, elevation(local, t.pitch), FOE_SLEW * dt);
            }
          }
        }
      }
      // every event as it looks (./fightFx.js's EFFECTS, by its type); a foe killed leaves the frame
      for (const e of fight.drain()) {
        const row = e.foe ? drawn.get(e.foe.id) : null;
        fx.event(e, row ?? null);
        if (e.type === 'kill' && row) {
          scene.remove(row.root);
          row.shell?.material.dispose();
          drawn.delete(e.foe.id);
        }
      }
      fx.update(dt, { camera, height, drawn });
    },
    dispose() {
      dead = true;
      fx.dispose(drawn);
    },
  };
}
