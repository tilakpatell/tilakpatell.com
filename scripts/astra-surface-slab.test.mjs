import { describe, expect, it } from 'vitest';
import { LEVELS, SHOTS, WHEN, plan, sunOf } from './astra-surface-slab.mjs';
import { SLAB, fieldsAt, heightAt } from './astra-surface-slab/slab.js';

describe('the ground material’s test slab', () => {
  it('draws every shot in every weather on each level, and refuses a shot it does not have', () => {
    const rows = plan({});
    expect(rows.length).toBe(Object.keys(SHOTS).length * Object.keys(WHEN).length * Object.keys(LEVELS).length);
    expect(new Set(rows.map((r) => r.file)).size).toBe(rows.length);
    expect(plan({ ONLY: 'gully-on-foot', WHEN: 'wet', LEVELS: 'low' }).map((r) => r.file)).toEqual(['gully-on-foot.wet.low.png']);
    expect(() => plan({ ONLY: 'nowhere' })).toThrow(/no such shot/);
  });
  it('holds what each layer must answer: a cliff, a gully that drains, a ridge that sheds', () => {
    // a cliff: one of its steps rises more than 20 m over 8 m of ground
    let steepest = 0;
    for (let x = 100; x < 260; x += 1) steepest = Math.max(steepest, Math.abs(heightAt(x + 4, 0) - heightAt(x - 4, 0)) / 8);
    expect(steepest).toBeGreaterThan(2.5);
    // the gully: lower than the ground either side, a hollow, and its flow path
    expect(heightAt(-150, 0)).toBeLessThan(heightAt(-150, 40) - 4);
    const step = SLAB.size / SLAB.cells;
    expect(fieldsAt(-150, 0, step).crest).toBeLessThan(0);
    expect(fieldsAt(-150, 0, step).flow).toBeGreaterThan(0.3);
    expect(fieldsAt(-150, 60, step).flow).toBeLessThan(0.01);
    // the ridge: a crest
    expect(fieldsAt(-100, -250, step).crest).toBeGreaterThan(0);
  });
  it('places every camera over the ground', () => {
    for (const [name, s] of Object.entries(SHOTS)) expect(s.eye[1], name).toBeGreaterThan(heightAt(s.eye[0], s.eye[2]) + 1);
  });
  it('takes a low sun from SUN, and leaves the host’s own without it', () => {
    expect(sunOf({ SUN: '-0.742,0.423,-0.520' })).toEqual({ sun: [-0.742, 0.423, -0.52] });
    expect(sunOf({})).toEqual({});
  });
});
