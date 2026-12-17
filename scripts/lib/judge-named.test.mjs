import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { namedRow } from '../../src/lib/land/flight/namedAstra.js';

const { worlds } = JSON.parse(readFileSync(new URL('../astra-judge/worlds.json', import.meta.url), 'utf8'));

describe("the judge's named worlds", () => {
  it('each names a row, at its base, with its spot as the site (the host reads a site as −longitude, latitude)', () => {
    const named = worlds.filter((w) => w.named);
    expect(named.length).toBeGreaterThan(0);
    for (const w of named) {
      const row = namedRow(w.named);
      expect(row, w.id).not.toBeNull();
      expect(w.at, w.id).toBe(row.base);
      expect(w.site, w.id).toEqual([-row.spot.lon, row.spot.lat]);
    }
  });
  it('an unknown row is none, so the host refuses it', () => {
    expect(namedRow('nowhere')).toBeNull();
  });
  it('keeps the survey to its thirty worlds: a named world is judged only when asked for', () => {
    expect(worlds.filter((w) => !w.named)).toHaveLength(30);
  });
});

describe("the survey's verdict", () => {
  it('is over the thirty worlds alone, never a named one', async () => {
    const { surveyWorlds } = await import('./judge-run.mjs');
    const list = surveyWorlds(worlds);
    expect(list).toHaveLength(30);
    expect(list.some((w) => w.named)).toBe(false);
  });
});
