import { expect, it } from 'vitest';
import { reliefOf } from './astraRelief';
import { dirOfUv } from './sphere';
import { randomDirs, roundSpec } from './fixtures/generated';

const spec = {
  ...roundSpec({ type: 'forest', kind: 'continents' }),
  astra: { seed: 246.125, k: 1, gravity: 9.81 },
  biomes: [{ id: 'plains', rough: 0.6 }, { id: 'range', rough: 2.2 }, { id: 'rivers', rough: 0.5 }],
};

it('folds higher ranges and cuts deeper river beds with silt on the floor and rock on the spines', () => {
  const delta = reliefOf(spec);
  let plains = 0, ranges = 0, channels = 0, crests = 0;
  for (const d of randomDirs(2400, 51)) {
    const rock = { rock: 0, sed: 0 }, river = { rock: 0, sed: 0 };
    const p = delta(d, 240, [1, 0, 0]);
    const r = delta(d, 240, [0, 1, 0], rock);
    const bed = delta(d, 240, [0, 0, 1], river);
    plains += Math.max(0, p);
    ranges += Math.max(0, r);
    if (bed < p - 10 && river.sed > 0.4) channels++;
    if (r > 70 && rock.rock > 0.4) crests++;
    if (![rock.rock, rock.sed, river.rock, river.sed].every((v) => v >= 0 && v <= 1)) throw Error('unbounded mark');
  }
  expect(ranges).toBeGreaterThan(plains * 1.5);
  expect(channels).toBeGreaterThan(20);
  expect(crests).toBeGreaterThan(40);
});

it('preserves the shore, wraps at the date line and varies with the full Astra seed', () => {
  const delta = reliefOf(spec);
  const other = reliefOf({ ...spec, astra: { ...spec.astra, seed: spec.astra.seed + 1 / 512 } });
  const w = [0, 1, 0];
  let changed = 0;
  for (let i = 0; i <= 80; i++) {
    const d = dirOfUv(0, i / 80);
    expect(delta(d, 36, w)).toBe(0);
    expect(delta(d, 320, w)).toBeCloseTo(delta(dirOfUv(1, i / 80), 320, w), 7);
    if (Math.abs(delta(d, 320, w) - other(d, 320, w)) > 10) changed++;
  }
  expect(changed).toBeGreaterThan(30);
});

it('erodes wet shelf joints most where seasons cross the freezing point', () => {
  const climate = (temp) => reliefOf({ ...spec, astra: { ...spec.astra, air: .02, temp, tilt: 23, cloud: .5 } });
  const freeze = climate(261), permafrost = climate(190);
  let wear = 0;
  for (const d of randomDirs(1200, 917)) {
    const w = [0, 1, 0];
    wear += permafrost(d, 310, w) - freeze(d, 310, w);
  }
  expect(wear).toBeGreaterThan(200);
});
