import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createDispositionStore } from '../../../lib/ai/dispositionStore';
import { FEEL_EVERY, createActors } from './actors';

// How a person feels (lib/ai/disposition's view) is read by the frame, not
// made by it: looked up on a clock, and at once when something happens to
// it. The temperament itself still runs on every frame's own time.
const DT = 1 / 60;
const ORIGIN = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
const flat = { heightAt: () => 0, solids: null, normalAt: () => [0, 1, 0], reach: 600 };
async function create(life, opts = {}) {
  const system = createActors({
    parent: new THREE.Group(), world: flat, place: 'test-town', life,
    memory: createDispositionStore({ storage: null }),
    figure: () => Promise.resolve({ model: new THREE.Group(), tall: 1.8, update() {}, dispose() {}, react: (event) => ({ clip: event }), play() {}, stop() {}, base() {}, look() {} }),
    ...opts,
  });
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
  return system;
}
const truth = (a) => a.disposition.view({ history: false });

describe('how a person feels, read on a clock', () => {
  it('is not made afresh every frame', async () => {
    const system = await create([{ kind: 'villager', at: [2, 0], n: 3 }]);
    const made = system.actors.map(() => 0);
    const was = system.actors.map((a) => a.feeling);
    const frames = 120;
    for (let f = 0; f < frames; f++) {
      system.update(DT, ORIGIN, ORIGIN);
      system.actors.forEach((a, i) => {
        if (a.feeling !== was[i]) made[i] += 1;
        was[i] = a.feeling;
      });
    }
    const most = Math.ceil((frames * DT) / FEEL_EVERY) + 1;
    for (const n of made) {
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThanOrEqual(most);
    }
  });

  it('never trails the truth by more than its clock', async () => {
    const system = await create([{ kind: 'villager', at: [2, 0] }]);
    const a = system.actors[0];
    system.update(DT, ORIGIN, ORIGIN);
    system.hear({ at: { x: 0, y: 1.4, z: 0 }, by: 'player' });
    let late = 0;
    let wasStress = Infinity;
    for (let t = 0; t < 12; t += DT) {
      system.update(DT, ORIGIN, ORIGIN);
      const now = truth(a);
      // (stress only falls between events, at one a second at the very most: what is read is within the clock's worth of it)
      expect(a.feeling.stress).toBeGreaterThanOrEqual(now.stress);
      expect(a.feeling.stress - now.stress).toBeLessThanOrEqual(FEEL_EVERY + DT);
      if (a.feeling.greets !== now.greets) late += DT;
      expect(now.stress).toBeLessThanOrEqual(wasStress);
      wasStress = now.stress;
    }
    expect(late).toBeLessThanOrEqual(FEEL_EVERY + DT);
  });

  it('is felt at once when something happens to it', async () => {
    const system = await create([{ id: 'worker', kind: 'villager', at: [2, 0], says: ['A quiet day.'] }]);
    const a = system.actors[0];
    for (let f = 0; f < 3; f++) system.update(DT, ORIGIN, ORIGIN);
    system.hear({ at: { x: 0, y: 1.4, z: 0 }, by: 'player' });
    system.update(DT, ORIGIN, ORIGIN);
    expect(a.feeling.stress).toBeGreaterThan(0);
    expect(a.feeling).toEqual(truth(a));
    expect(system.helped('worker', 'a-quest')).toBe(true);
    expect(a.feeling.helped).toBe(1);
    expect(a.feeling).toEqual(truth(a));
  });

  it('is not looked up for one lost in the fog, and is true the frame it is back', async () => {
    const system = await create([{ kind: 'villager', at: [900, 0], still: true }], { fog: () => 0.01 });
    const a = system.actors[0];
    for (let f = 0; f < 5; f++) system.update(DT, ORIGIN, ORIGIN);
    expect(a.culled).toBe(true);
    const kept = a.feeling;
    for (let t = 0; t < 3; t += DT) system.update(DT, ORIGIN, ORIGIN);
    expect(a.feeling).toBe(kept);
    const beside = { ...ORIGIN, x: 898 };
    system.update(DT, beside, beside);
    expect(a.culled).toBe(false);
    expect(a.feeling).not.toBe(kept);
    expect(a.feeling).toEqual(truth(a));
  });

  it('is true for one a quest brings back', async () => {
    const system = await create([{ id: 'greedo', kind: 'villager', at: [2, 0], still: true }]);
    const a = system.actors[0];
    system.update(DT, ORIGIN, ORIGIN);
    system.hear({ at: { x: 0, y: 1.4, z: 0 }, by: 'player' });
    system.update(DT, ORIGIN, ORIGIN);
    system.hide('greedo');
    for (let t = 0; t < 20; t += 0.05) system.update(0.05, ORIGIN, ORIGIN);
    system.hide('greedo', false);
    expect(a.feeling).toEqual(truth(a));
  });

  it('keeps the temperament on every frame’s own time', async () => {
    // (the same person twice, so the same temperament: one in plain sight, one the fog has taken)
    const one = await create([{ kind: 'villager', at: [200, 0], still: true }]);
    const other = await create([{ kind: 'villager', at: [200, 0], still: true }], { fog: () => 0.05 });
    for (const s of [one, other]) {
      s.update(DT, ORIGIN, ORIGIN);
      s.actors[0].disposition.notice({ kind: 'shot', by: 'player', witnessed: true });
    }
    for (let t = 0; t < 4; t += DT) {
      one.update(DT, ORIGIN, ORIGIN);
      other.update(DT, ORIGIN, ORIGIN);
    }
    expect(one.actors[0].culled).toBe(false);
    expect(other.actors[0].culled).toBe(true);
    // (seen or lost in the fog, read or not: the same seconds have passed for both)
    expect(truth(other.actors[0]).stress).toBeCloseTo(truth(one.actors[0]).stress, 12);
    expect(truth(other.actors[0]).grievance).toBeCloseTo(truth(one.actors[0]).grievance, 12);
  });
});
