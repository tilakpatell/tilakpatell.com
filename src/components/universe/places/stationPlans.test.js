import { describe, expect, it } from 'vitest';
import { MOUTH } from '../../../data/stationSizes';
import { PLANS, PLAN_UNIT, TILE, buildStation, lengthOf, planMouth, planned } from './stationPlans';

const boxOf = (slots) => {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const s of Object.values(slots))
    for (let i = 0; i < s.position.length; i += 3)
      for (let j = 0; j < 3; j++) {
        min[j] = Math.min(min[j], s.position[i + j]);
        max[j] = Math.max(max[j], s.position[i + j]);
      }
  return { min, max };
};

describe('a generated station planned', () => {
  it('says which models have a plan, and builds none it has not', () => {
    expect(planned('st-own-mining')).toBe(true);
    expect(planned('st-nobody')).toBe(false);
    expect(buildStation('st-nobody')).toBe(null);
    expect(planMouth('st-nobody')).toBe(null);
    expect(TILE).toBeGreaterThan(0);
    expect(lengthOf('st-nobody')).toBe(null);
  });

  it('is written in metres: a plan’s unit is PLAN_UNIT metres, the same for every plan and every size', () => {
    expect(PLAN_UNIT).toBe(18);
    for (const model of Object.keys(PLANS)) {
      // (every body inside today’s drawn range, 1,133 to 2,267 m: step 2 moves its parts, not its length)
      expect(lengthOf(model), model).toBeGreaterThan(1133);
      expect(lengthOf(model), model).toBeLessThan(2267);
    }
  });

  for (const model of Object.keys(PLANS)) {
    describe(model, () => {
      const whole = buildStation(model);

      it('is laid in metres about its box’s middle, its longest side its length, with its rocks', () => {
        const { min, max } = boxOf(whole.slots);
        for (const r of whole.rocks)
          for (let j = 0; j < 3; j++) {
            min[j] = Math.min(min[j], r.at[j] - r.r * 1.37);
            max[j] = Math.max(max[j], r.at[j] + r.r * 1.37);
          }
        const L = lengthOf(model);
        const size = [0, 1, 2].map((j) => max[j] - min[j]);
        expect(whole.length).toBe(L);
        expect(Math.max(...size) / L).toBeCloseTo(1, 5);
        for (let j = 0; j < 3; j++) {
          expect(min[j]).toBeGreaterThanOrEqual(-L / 2 - 1e-3);
          expect(max[j]).toBeLessThanOrEqual(L / 2 + 1e-3);
        }
      });

      it('has a hangar whose mouth opens level, a freighter’s true mouth, and the same from the plan alone', () => {
        const { at, face, r } = whole.mouth;
        const L = lengthOf(model);
        for (const v of at) expect(Math.abs(v)).toBeLessThanOrEqual(L / 2);
        expect(Math.hypot(...face)).toBeCloseTo(1, 9);
        expect(face[1]).toBe(0);
        expect(r).toBeCloseTo(MOUTH.freighter.width / 2, 9); // (a freighter’s mouth, the stations’ table’s: whatever the station)
        expect(planMouth(model)).toEqual(whole.mouth);
      });

      it('is lit by its own fixtures: windows and strips over 1, running lights, a bay coloured by its strips', () => {
        const { glow, blink, bay } = whole.slots;
        expect(Math.max(...glow.color)).toBeGreaterThan(2);
        expect(Math.max(...blink.color)).toBeGreaterThan(2);
        // (the bay's walls are not one flat light: brightest under a strip, dimmer away from it)
        const lights = Array.from({ length: bay.color.length / 3 }, (_, i) => bay.color[i * 3 + 1]);
        expect(Math.max(...lights)).toBeGreaterThan(Math.min(...lights) * 3);
        expect(Math.min(...lights)).toBeGreaterThan(0);
      });

      it('is the same station at every detail, lighter each step down, each cut laid in the same frame', () => {
        const mid = buildStation(model, { detail: 0.75 });
        const low = buildStation(model, { detail: 0.45 });
        const far = buildStation(model, { detail: 0.3 });
        expect(whole.triangles).toBeLessThanOrEqual(200000); // (a hero station's most, the lane's brief)
        expect(mid.triangles).toBeLessThan(whole.triangles);
        expect(low.triangles).toBeLessThan(mid.triangles);
        expect(far.triangles).toBeLessThanOrEqual(low.triangles);
        for (const cut of [mid, low, far]) {
          expect(cut.scale).toBe(whole.scale);
          expect(cut.mouth).toEqual(whole.mouth);
          expect(cut.rocks).toEqual(whole.rocks);
          for (const slot of ['plating', 'glow', 'blink', 'bay']) expect(cut.slots[slot].position.length, slot).toBeGreaterThan(0);
          // (its hull's own box within a little of the whole one's: only small parts are left out)
          const a = boxOf({ p: cut.slots.plating });
          const b = boxOf({ p: whole.slots.plating });
          for (let j = 0; j < 3; j++) {
            expect(Math.abs(a.min[j] - b.min[j])).toBeLessThan(0.02 * whole.length);
            expect(Math.abs(a.max[j] - b.max[j])).toBeLessThan(0.02 * whole.length);
          }
        }
      });
    });
  }
});
