import { describe, expect, it } from 'vitest';
import { roundSpec } from '../../../lib/land/flight/fixtures/generated';
import { planetField } from '../../../lib/land/flight/field';
import { planetSpecOf } from '../../../lib/land/flight/planetSpec';
import { angleBetween } from '../../../lib/land/flight/sphere';
import { seeded } from '../../../lib/seeded';
import { FOOT, METRE } from '../../universe/shared/foot';
import { PLANE_R, SHORE, createFooting } from './footing';

const DT = 0.05;
const walkFor = (footing, w, input, seconds, obstacles, each) => {
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    w = footing.step(w, input, DT, obstacles);
    each?.(w);
  }
  return w;
};
const finite = (a) => a.every(Number.isFinite);

const ROUND = roundSpec();
const HOTH = planetSpecOf('hoth');

describe('the universe’s walk on the flight’s chart', () => {
  it('walks the planet’s own sphere, at the universe’s pace', () => {
    const footing = createFooting(ROUND, planetField(ROUND));
    expect(footing.R).toBeCloseTo(ROUND.round.radius * METRE, 9);
    const w = walkFor(footing, footing.stand(0, 0, 0), { move: 1 }, 10);
    const [x, , z] = footing.at(w);
    const want = (10 * FOOT.walk) / METRE;
    expect(-z).toBeGreaterThan(want * 0.98);
    expect(-z).toBeLessThan(want * 1.02);
    expect(Math.abs(x)).toBeLessThan(1e-6);
    expect(footing.yaw(w)).toBeCloseTo(0, 6);
  });

  it('stands where it’s put, facing the flight’s way', () => {
    const footing = createFooting(ROUND, planetField(ROUND));
    for (const [x, z, yaw] of [
      [0, 0, 0],
      [120, -40, 1.2],
      [-300, 250, -2.5],
    ]) {
      const w = footing.stand(x, z, yaw);
      const at = footing.at(w);
      expect(at[0]).toBeCloseTo(x, 6);
      expect(at[2]).toBeCloseTo(z, 6);
      expect(footing.yaw(w)).toBeCloseTo(yaw, 6);
      const { head, n, f } = footing.frame(w, 1.8);
      expect(n).toEqual([0, 1, 0]);
      expect(f[0]).toBeCloseTo(-Math.sin(yaw), 6);
      expect(f[2]).toBeCloseTo(-Math.cos(yaw), 6);
      expect(head[1]).toBeCloseTo(at[1] + 1.8 * 0.92, 9);
    }
  });

  it('keeps its feet on the ground it’s given', () => {
    const field = planetField(roundSpec({ kind: 'ridges' }));
    const footing = createFooting(roundSpec({ kind: 'ridges' }), field);
    const rand = seeded(11);
    let w = footing.stand(0, 0, 0.4);
    for (let i = 0; i < 200; i++) {
      w = footing.step(w, { move: 1, run: i % 3 === 0, turn: rand() * 2 - 1, jump: i % 40 === 5 }, DT);
      const [x, y, z] = footing.at(w);
      expect(y - field.heightAt(x, z)).toBeCloseTo(w.h / METRE, 9);
      expect(y - field.heightAt(x, z)).toBeGreaterThanOrEqual(0);
    }
    // a ground with nothing in under a step: the last height it had, never NaN
    let hole = false;
    const patchy = createFooting(ROUND, { heightAt: (x, z) => (hole ? NaN : 7 + x * 0.01 + z * 0) });
    let p = patchy.stand(0, 0, Math.PI / 2);
    p = walkFor(patchy, p, { move: 1 }, 1);
    const before = patchy.at(p)[1];
    hole = true;
    p = walkFor(patchy, p, { move: 1 }, 1);
    expect(patchy.at(p)[1]).toBe(before);
    expect(finite(patchy.at(p))).toBe(true);
  });

  it('stops at the shore', () => {
    const sea = roundSpec({ type: 'ocean', kind: 'continents' });
    const field = planetField(sea);
    expect(sea.water.level).toBe(0);
    // dry ground with the sea a beach's width to its north (a shore lies at a third of the land's
    // slope, sphereField's shoreOf), found as the grid finds it
    let start = null;
    for (let x = -2000; x <= 2000 && !start; x += 100) for (let z = -2000; z <= 2000 && !start; z += 100) if (field.heightAt(x, z) > 3 && field.heightAt(x, z - 300) < 0) start = [x, z];
    // (then down to the top of the beach, the water a short walk on)
    while (start && field.heightAt(start[0], start[1] - 10) > 3) start[1] -= 10;
    expect(start).not.toBe(null);
    const footing = createFooting(sea, field);
    const rand = seeded(5);
    let wetted = 0;
    let w = footing.stand(start[0], start[1], 0);
    for (let i = 0; i < 1200; i++) {
      w = footing.step(w, { move: 1, run: true, turn: i % 200 < 150 ? 0 : rand() * 2 - 1 }, DT);
      const [x, , z] = footing.at(w);
      const h = field.heightAt(x, z);
      expect(h).toBeGreaterThanOrEqual(sea.water.level + SHORE - 1e-9);
      if (h < sea.water.level + SHORE + 1) wetted++;
    }
    // (it did come right down to the water)
    expect(wetted).toBeGreaterThan(0);
  });

  it('walks out of the water it’s put in, never deeper', () => {
    // (a sea rising to the north: put in it, it climbs out, and never goes in further)
    const spec = { ...ROUND, water: { kind: 'sea', level: 0 } };
    const footing = createFooting(spec, { heightAt: (x, z) => -z * 0.05 - 2 });
    let w = footing.stand(0, 0, Math.PI); // (facing south, downhill: deeper)
    const deep = footing.at(w)[1];
    w = walkFor(footing, w, { move: 1 }, 2);
    expect(footing.at(w)[1]).toBe(deep);
    w = walkFor(footing, w, { turn: 1 }, 1.25); // (round to the north)
    w = walkFor(footing, w, { move: 1, run: true }, 20);
    expect(footing.at(w)[1]).toBeGreaterThan(SHORE);
  });

  it('goes round the ship', () => {
    const footing = createFooting(ROUND, planetField(ROUND));
    const ship = { x: 0, z: -10, r: 6 };
    const middle = footing.chart.toDir(ship.x, ship.z);
    let least = Infinity;
    const keep = (w) => (least = Math.min(least, angleBetween(w.n, middle) * ROUND.round.radius));
    const w = walkFor(footing, footing.stand(0, 0, 0), { move: 1 }, 12, [ship], keep);
    walkFor(footing, w, { move: 1, strafe: 1 }, 6, [ship], keep);
    expect(least).toBeGreaterThanOrEqual(6 + FOOT.radius / METRE - 1e-6);
  });

  it('walks a plane planet too', () => {
    expect(HOTH.round ?? null).toBe(null);
    const footing = createFooting(HOTH, planetField(HOTH));
    expect(footing.R).toBeCloseTo(PLANE_R * METRE, 3);
    const w = walkFor(footing, footing.stand(0, 0, 0), { move: 1 }, 10);
    const at = footing.at(w);
    expect(finite(at)).toBe(true);
    const want = (10 * FOOT.walk) / METRE;
    expect(-at[2]).toBeGreaterThan(want * 0.98);
    expect(-at[2]).toBeLessThan(want * 1.02);
    expect(Math.abs(at[0])).toBeLessThan(1e-3);
  });

  it('jumps and comes down where the ground is', () => {
    const slope = { heightAt: (x, z) => 0.3 * x - 0.2 * z + 4 };
    const footing = createFooting(ROUND, slope);
    let w = footing.step(footing.stand(10, 10, 0.7), { move: 1, jump: true }, DT);
    let top = 0;
    for (let i = 0; i < 60; i++) {
      w = footing.step(w, { move: 1 }, DT);
      top = Math.max(top, w.h);
    }
    expect(top).toBeGreaterThan(0.5 * METRE);
    expect(w.h).toBe(0);
    const [x, y, z] = footing.at(w);
    expect(y).toBeCloseTo(slope.heightAt(x, z), 9);
  });

  it('is never NaN', () => {
    const rand = seeded(99);
    const field = planetField(roundSpec({ kind: 'ridges' }));
    const footing = createFooting(roundSpec({ kind: 'ridges' }), { heightAt: (x, z) => (rand() < 0.1 ? NaN : field.heightAt(x, z)) });
    let w = footing.stand(0, 0, 0);
    for (let i = 0; i < 1000; i++) {
      const input = { move: rand() * 2 - 1, strafe: rand() * 2 - 1, turn: rand() * 2 - 1, run: rand() < 0.5, jump: rand() < 0.1 };
      const dt = [0, 0.001, 0.016, 0.05, 0.4][i % 5];
      w = footing.step(w, input, dt, i % 7 ? [] : [{ x: 5, z: 5, r: 6 }]);
      expect(finite(footing.at(w))).toBe(true);
      expect(Number.isFinite(footing.yaw(w))).toBe(true);
      const { head, f } = footing.frame(w, 1.8);
      expect(finite(head) && finite(f)).toBe(true);
    }
  });

  it('answers a floor anywhere', () => {
    let hole = false;
    const ground = { heightAt: (x, z) => (hole && x > 50 ? NaN : 12 + x * 0.1 - z * 0.05) };
    const footing = createFooting(ROUND, ground);
    // (nothing under it yet: 0)
    hole = true;
    expect(footing.floor(80, 0)).toBe(0);
    hole = false;
    const w = footing.stand(20, -30, 0);
    const y = footing.at(w)[1];
    expect(y).toBeCloseTo(ground.heightAt(20, -30), 9);
    for (const [x, z] of [
      [0, 0],
      [-40, 100],
      [60, 60],
    ])
      expect(footing.floor(x, z)).toBe(ground.heightAt(x, z));
    hole = true;
    expect(footing.floor(60, 60)).toBe(y);
    expect(footing.floor(-40, 100)).toBe(ground.heightAt(-40, 100));
  });
});
