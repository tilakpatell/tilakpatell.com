import { describe, expect, it } from 'vitest';
import { CANNON_LONG, MOUNTS, RACK_FRONT, STRAP_TOP, chain, mountsFor } from './moduleMounts';
import { MODULES } from './shipyard/parts';

const SHIPS = Object.keys(MOUNTS);
const BUILDS = MODULES.filter((m) => m.slot === 'hull').map((m) => mountsFor('build', m.sockets.mounts));

describe('the stations each slot has on each ship', () => {
  it('give every ship, and every garage hull, a place for each part', () => {
    for (const at of [...SHIPS.map((k) => MOUNTS[k]), ...BUILDS]) {
      for (const key of ['pod', 'corner', 'pipe', 'gun', 'belly', 'rack', 'cannon', 'second', 'cargo', 'emitter', 'scan', 'badge', 'fin', 'canard', 'ring']) expect(at[key], key).toBeTruthy();
      expect(at.plate || at.belt).toBeTruthy();
    }
  });

  it('hang the slung cannon forward of the longest launcher, so the two go on together', () => {
    for (const at of [...SHIPS.map((k) => MOUNTS[k]), ...BUILDS]) {
      const tail = at.cannon[2] + CANNON_LONG * at.u;
      const rackFront = at.rack[2] - RACK_FRONT * at.u;
      expect(tail).toBeLessThan(rackFront);
      expect(at.cannon[0]).toBe(0); // (on the belly's middle)
    }
  });

  it('keep the scanner off the shield emitters, and the cargo off the boosters', () => {
    const apart = (a, b, d) => Math.hypot(a[0] - b[0], a[2] - b[2]) > d;
    for (const at of [...SHIPS.map((k) => MOUNTS[k]), ...BUILDS]) {
      expect(apart(at.scan, at.emitter, at.u * 1.5)).toBe(true);
      expect(apart(at.cargo, at.pod, at.pod[4] * 1.2)).toBe(true);
      expect(apart(at.second, at.pod, at.pod[4] * 1.2)).toBe(true);
    }
  });
});

describe('the chains: one part making room for another', () => {
  it('hinges the vectored-thrust vanes off an afterburner’s collar, not through it', () => {
    const plain = chain(MOUNTS.xwing, { thrusters: 'vector' });
    const collared = chain(MOUNTS.xwing, { thrusters: 'vector', booster: 'afterburner' });
    // (the collar's lip is 1.16 of the ring out, its petals 0.75 behind the mouth)
    expect(collared.vanes.lift).toBeGreaterThan(1.16 + 0.13);
    expect(collared.vanes.back).toBeGreaterThan(0.5);
    expect(plain.vanes.lift).toBeLessThan(collared.vanes.lift);
  });

  it('stops a side’s plating above the tanks strapped to it, and nowhere else', () => {
    const [, y, , , r] = MOUNTS.rv.pod;
    for (const booster of ['srb', 'iondrive', 'portal']) {
      for (const shields of ['reinforced', 'ablative']) expect(chain(MOUNTS.rv, { booster, shields }).plateFloor, booster).toBeGreaterThan(y + r * STRAP_TOP);
    }
    // (the repulsor's discs go under the flank, the afterburner on the engines: nothing on the side)
    expect(chain(MOUNTS.rv, { booster: 'repulsor', shields: 'reinforced' }).plateFloor).toBeNull();
    expect(chain(MOUNTS.rv, { booster: 'afterburner', shields: 'reinforced' }).plateFloor).toBeNull();
    expect(chain(MOUNTS.rv, { shields: 'reinforced' }).plateFloor).toBeNull();
    // (slung under a wing, or in a rim belted round: no plating on a flat side over them)
    expect(chain(MOUNTS.xwing, { booster: 'srb', shields: 'reinforced' }).plateFloor).toBeNull();
    expect(chain(MOUNTS.falcon, { booster: 'srb', shields: 'reinforced' }).plateFloor).toBeNull();
  });

  it('puts the cruiser’s collars and vanes round its cans’ mouths, as its model has them', () => {
    // (the cans' back rims on the mounted model, in the pivot, by the rim's extent: ±0.1219 across, 0.0094 up, 0.1459 aft, 0.0256 round)
    const mouth = [0.1219, 0.0094, 0.1459];
    const [left, right] = [...MOUNTS.cruiser.engines].sort((a, b) => a[0] - b[0]);
    for (const [end, side] of [[left, -1], [right, 1]]) {
      expect(Math.hypot(end[0] - side * mouth[0], end[1] - mouth[1], end[2] - mouth[2])).toBeLessThan(0.001);
    }
    // (a collar round the can, just clear of it: its foot, 0.98 of the ring, outside the rim, and no wider than it needs)
    expect(MOUNTS.cruiser.ring * 0.98).toBeGreaterThan(0.0256);
    expect(MOUNTS.cruiser.ring).toBeLessThan(0.029);
  });

  it('leaves the stations as measured', () => {
    const at = chain(MOUNTS.cruiser, { booster: 'afterburner', thrusters: 'vector', shields: 'reinforced' });
    for (const key of Object.keys(MOUNTS.cruiser)) expect(at[key]).toEqual(MOUNTS.cruiser[key]);
  });
});
