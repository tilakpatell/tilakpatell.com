import { afterEach, describe, expect, it } from 'vitest';
import { Group, Vector3 } from 'three';
import { release } from '../../../lib/capital/flown';
import { HARDPOINTS, TURRET, turretAt } from '../../../lib/three/destroyerTurrets';
import { createFight } from './fight';
import { fireByHand } from './gunnery';
import { createTurretsAim, nextBarrel, turnsFor } from './turretsAim';
import { createWatch } from './watch';

afterEach(() => release('destroyer'));

// a hull with a gun on each hardpoint, in the shape the hull lane's mounting leaves it (userData.gun:
// the house's turn, the barrels' pitch, the barrels, their rest and their two mouths along −z)
function armed() {
  const model = new Group();
  for (const id of Object.keys(HARDPOINTS)) {
    const mount = turretAt(model, id);
    const yaw = new Group(), pitch = new Group(), barrels = new Group();
    mount.add(yaw);
    yaw.add(pitch);
    pitch.add(barrels);
    mount.userData.gun = { yaw, pitch, barrels, rest: new Vector3(), metre: 1, mouth: [new Vector3(-2, 0, -20), new Vector3(2, 0, -20)] };
  }
  return model;
}

describe('the hull’s turrets, worked', () => {
  it('reads a way of the ship’s frame as the turret’s turn: bow 0, port positive, up positive', () => {
    expect(turnsFor([0, 0, -1])).toEqual([-0, 0]);
    expect(turnsFor([-1, 0, 0])[0]).toBeCloseTo(Math.PI / 2, 9);
    expect(turnsFor([1, 0, 0])[0]).toBeCloseTo(-Math.PI / 2, 9);
    expect(turnsFor([1, 1, 0])[1]).toBeCloseTo(Math.PI / 4, 9);
  });

  it('fires from every barrel a house has in turn: two, or eight', () => {
    const round = (n, shots) => {
      const seen = [];
      let at = n - 1;
      for (let i = 0; i < shots; i++) seen.push((at = nextBarrel(at, n)));
      return seen;
    };
    expect(round(2, 4)).toEqual([0, 1, 0, 1]);
    expect(round(8, 9)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0]);
  });

  it('works nothing on a hull with no gun houses, and leaves the fight’s muzzles alone', () => {
    const w = createWatch();
    const fight = createFight(w);
    const aim = createTurretsAim({ model: new Group(), watch: w, fight });
    aim.update(0.016);
    expect(aim.count).toBe(0);
    expect(fight.mounts).toEqual({});
  });

  it('hands each heavy battery a muzzle by its own turret, turns the gunner’s to their eye, and kicks as it fires', () => {
    const model = armed();
    const w = createWatch();
    w.spawn('gunnery');
    const fight = createFight(w);
    const aim = createTurretsAim({ model, watch: w, fight });
    expect(aim.count).toBe(8);
    fight.laid = { 'starboard-1': [1, 0, 0] };
    aim.update(0.016);
    const at = fight.mounts['starboard-1'];
    const home = HARDPOINTS['starboard-1'];
    // laid to starboard, its mouth stands outboard of its own hardpoint
    expect(at[0]).toBeGreaterThan(home[0] + 5);
    expect(Math.hypot(at[0] - home[0], at[1] - home[1], at[2] - home[2])).toBeLessThan(80);
    const yaw = turretAt(model, 'starboard-1').userData.gun.yaw.rotation.y;
    expect(yaw).toBeCloseTo(-Math.PI / 2, 9);
    const before = turretAt(model, 'starboard-1').userData.gun.barrels.position.z;
    expect(fireByHand(w, fight.battle, 'starboard-1', [1, 0, 0], fight.mounts).ok).toBe(true);
    aim.update(0.016);
    const gunNow = turretAt(model, 'starboard-1').userData.gun;
    expect(gunNow.barrels.position.z).toBeGreaterThan(before);
    expect(gunNow.barrels.position.z - before).toBeLessThanOrEqual(TURRET.recoil * gunNow.metre + 1e-9);
    // the bolt left from the mouth the fight was handed
    fight.battle.bolts[0].at.forEach((v, i) => expect(v).toBeCloseTo(at[i], 6));
    // and the next shot is the next barrel's, round every barrel the house has
    expect(fight.mounts['starboard-1']).not.toEqual(at);
    // (as many mouths as the hull lane's muzzleOf tells apart: two on the file as it is on main)
    fireByHand(w, fight.battle, 'starboard-1', [1, 0, 0], fight.mounts);
    // knocked out: stops tracking and droops toward minimum pitch
    w.ship().systems['battery:starboard-1'].out = true;
    fight.laid = { 'starboard-1': [0, 1, 0] };
    aim.update(3);
    expect(turretAt(model, 'starboard-1').userData.gun.dark).toBe(true);
    expect(turretAt(model, 'starboard-1').userData.gun.pitch.rotation.x).toBeCloseTo(TURRET.pitch[0], 6);
  });
});
