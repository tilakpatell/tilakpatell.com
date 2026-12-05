import { describe, expect, it } from 'vitest';
import { clear, light, planGrounds } from './herogrounds';
import { DAIS, FLOOR } from './heroset';

const all = (plan) => Object.entries(plan).flatMap(([name, items]) => items.map((it) => ({ name, ...it })));

describe('the grounds', () => {
  it('plants nothing where the party stands', () => {
    expect(clear(FLOOR.x, FLOOR.z)).toBe(false);
    expect(clear(DAIS.x, DAIS.z)).toBe(false);
    expect(clear(0, 30)).toBe(false); // the red carpet
    expect(clear(0, -12)).toBe(false); // the pool
    expect(clear(0, 70)).toBe(false); // past the hedge
    expect(clear(48, 20)).toBe(true); // the lawn by the hedge, east
    const placed = all(planGrounds('ultra'));
    const loose = placed.filter((p) => p.name.startsWith('Grass') || p.name.startsWith('Flower_6') || p.name.startsWith('CommonTree'));
    // (grass grows in clumps a metre or so round a clear spot)
    for (const p of loose) expect(clear(p.x, p.z, -1.2), `${p.name} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(true);
  });

  it('is the same garden every visit', () => {
    expect(planGrounds('mid')).toEqual(planGrounds('mid'));
  });

  it('plants more the more detail there is', () => {
    const count = (d) => all(planGrounds(d)).length;
    expect(count('low')).toBeLessThan(count('mid'));
    expect(count('mid')).toBeLessThan(count('high'));
    expect(count('high')).toBeLessThan(count('ultra'));
    expect(planGrounds('low').CherryBlossom_1 ?? []).toHaveLength(0);
    const trees = (d) => Object.entries(planGrounds(d)).filter(([n]) => n.startsWith('CommonTree')).reduce((n, [, v]) => n + v.length, 0);
    expect(trees('high')).toBe(22);
  });

  it('draws it lighter the less detail there is', () => {
    expect(light('low', 'Bush_Common')).toBe(true);
    expect(light('low', 'CommonTree_3')).toBe(true);
    expect(light('mid', 'CommonTree_3')).toBe(true);
    expect(light('mid', 'Grass_Wispy_Short')).toBe(true);
    expect(light('mid', 'Flower_6_2')).toBe(true);
    expect(light('mid', 'Bush_Common_Flowers')).toBe(false); // (the border, seen close)
    expect(light('mid', 'CherryBlossom_1')).toBe(false);
    for (const detail of ['high', 'ultra']) expect(Object.keys(planGrounds(detail)).some((name) => light(detail, name))).toBe(false);
  });
});
