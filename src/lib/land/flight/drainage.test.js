import { expect, it } from 'vitest';
import { FIB_512 } from './characters';
import { drainageOf, watersheds } from './drainage';
import { dirOfUv } from './sphere';

const shelf = FIB_512.map(([x, y, z]) => .27 + .57 * y + .25 * Math.cos(10 * x) * Math.sin(6 * z));

it('drains every inland basin into an outlet, conserving runoff at confluences', () => {
  const { parent, spill, runoff } = watersheds(shelf);
  let sources = 0, out = 0, junctions = 0;
  for (let i = 0; i < parent.length; i++) {
    if (shelf[i] <= 0) {
      out += runoff[i];
      expect(parent[i]).toBe(i);
      continue;
    }
    sources += 1 - .55 * Math.abs(FIB_512[i][1]);
    expect(spill[parent[i]]).toBeLessThanOrEqual(spill[i]);
    expect(runoff[parent[i]]).toBeGreaterThanOrEqual(runoff[i]);
    if (parent.filter(p => p === i).length > 1) junctions++;
    let j = i;
    for (let n = 0; n < parent.length && j !== parent[j]; n++) j = parent[j];
    expect(shelf[j]).toBeLessThanOrEqual(0);
  }
  expect(out).toBeCloseTo(sources, 8);
  expect(junctions).toBeGreaterThan(3);
});

it('cuts silty estuaries below sea level, preserves deep water and wraps the chart', () => {
  const river = drainageOf(shelf, 25000, 512);
  let mouths = 0, upland = 0;
  for (const d of FIB_512) {
    const marks = { rock: 1, sed: 0 };
    const y = river(d, 240, marks);
    if (y < 0) {
      expect(marks.sed).toBeGreaterThan(.9);
      mouths++;
    } else if (y < 220) upland++;
    expect(river(d, -160)).toBe(-160);
  }
  expect(mouths).toBeGreaterThan(5);
  expect(upland).toBeGreaterThan(5);
  for (let i=0; i<100; i++) expect(river(dirOfUv(0,i/100), 80)).toBeCloseTo(river(dirOfUv(1,i/100), 80), 7);
});

it('feeds wider channels on humid slopes than in a dry rain shadow', () => {
  const dry = watersheds(shelf, () => [.65, .15]);
  const wet = watersheds(shelf, () => [.65, .93]);
  expect(dry.parent).toEqual(wet.parent);
  expect(Math.max(...wet.runoff)).toBeGreaterThan(2 * Math.max(...dry.runoff));
});
