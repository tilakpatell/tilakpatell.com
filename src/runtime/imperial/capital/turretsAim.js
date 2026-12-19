// The hull's eight heavy turrets, worked: each gun house (lib/three/destroyerTurrets.js: the hull
// lane's, on the owner's own turret stacks) turned to where its battery is laid, its barrels run
// back as it fires, and the mouth of the barrel it fires from next (each of the house's barrels in
// turn, however many it has) handed to the fight as that battery's muzzle, so a bolt leaves a barrel and not the plating. The gunner's own turret follows
// their eye; the others slew to the lead on the ship's target, or back to their beam.
//
//   SLEW: radians a second a turret the ship lays turns at; KICK: how fast the barrels run out again
//   turnsFor(dir) → [yaw, pitch]   a direction of the ship's frame as aimTurret takes it (yaw 0 to the
//     bow and growing to port, pitch up) (pure)
//   createTurretsAim({ model, watch, fight }) → { update(dt), count }
//     fight.laid: { [battery id]: dir } where a gunner lays one by hand (./batteryView.js)

import { TURRET, aimTurret, muzzleOf, recoilTurret, setTurretOut, turretAt } from '../../../lib/three/destroyerTurrets';
import { Vector3 } from 'three';
import { foeById } from './battle';
import { leadOn } from './gunnery';

export const SLEW = 0.45;
export const KICK = 2.5;

export const turnsFor = (dir) => [-Math.atan2(dir[0], -dir[2]), Math.atan2(dir[1], Math.hypot(dir[0], dir[2]))];

// the barrel a house fires from after barrel `i`, of its `n`
export const nextBarrel = (i, n) => (i + 1) % Math.max(1, n);

const toward = (now, want, step) => (want > now ? Math.min(want, now + step) : Math.max(want, now - step));

export function createTurretsAim({ model, watch, fight }) {
  const rows = [];
  for (const b of Object.values(watch.ship().batteries)) {
    const mount = b.kind === 'heavy' ? turretAt(model, b.id) : null;
    if (mount?.userData?.gun) rows.push({ id: b.id, mount, yaw: -b.facing, pitch: 0, kick: 0, barrel: 0, barrels: Math.max(1, mount.userData.gun.mouth?.length ?? 2), fired: b.next });
  }
  const mouth = new Vector3();
  fight.mounts ??= {};
  return {
    count: rows.length,
    update(dt) {
      const ship = watch.ship();
      const foe = ship.target ? foeById(fight.battle, ship.target) : null;
      for (const r of rows) {
        const b = ship.batteries[r.id];
        const out = Boolean(ship.systems?.[`battery:${r.id}`]?.out);
        setTurretOut(r.mount, out);
        if (out) {
          r.pitch = toward(r.pitch, TURRET.pitch[0], SLEW * dt);
          r.kick = Math.max(0, r.kick - KICK * dt);
          aimTurret(r.mount, r.yaw, r.pitch);
          recoilTurret(r.mount, r.kick);
          continue;
        }
        const hand = fight.laid?.[r.id];
        const aim = hand ?? (foe && !foe.small ? leadOn(watch, b, foe, fight.mounts) : null);
        const [yaw, pitch] = turnsFor(hand ?? (aim?.bears ? aim.dir : [Math.sin(b.facing), 0, -Math.cos(b.facing)]));
        // (the gunner's own turret is their eye; the ship's turn at their own rate)
        r.yaw = hand ? yaw : toward(r.yaw, yaw, SLEW * dt);
        r.pitch = hand ? pitch : toward(r.pitch, pitch, SLEW * dt);
        aimTurret(r.mount, r.yaw, r.pitch);
        if (b.next !== r.fired) {
          // it has fired: the barrels run back, and the next shot is the other barrel's
          r.fired = b.next;
          r.kick = 1;
          r.barrel = nextBarrel(r.barrel, r.barrels);
        }
        r.kick = Math.max(0, r.kick - KICK * dt);
        recoilTurret(r.mount, r.kick);
        const at = muzzleOf(r.mount, r.barrel, mouth);
        if (at) fight.mounts[r.id] = [at.x, at.y, at.z];
      }
    },
  };
}
