import { describe, expect, it } from 'vitest';
import { lookup } from '../../../../astra/expedition.js';
import { GENTLE, heightOn } from '../hosted.js';
import { namedAstraSpecOf } from '../namedSpec.js';
import { planetSpecOf } from '../planetSpec.js';
import { WORLDS } from '../planetTables.js';
import { chartOf } from '../sphere.js';
import { CORUSCANT } from './coruscant.js';

const w = WORLDS.find((x) => x.id === 'coruscant');

describe('Coruscant, prepared for Astra’s ground', () => {
  const spec = namedAstraSpecOf(w, { row: CORUSCANT, force: true });

  it('rides a dry, temperate planet with ground, at its own radius, and stays off while it needs a city cover', () => {
    const base = lookup(CORUSCANT.base);
    expect(base.k).toBe(2);
    expect(base.temp).toBeGreaterThan(275);
    expect(base.temp).toBeLessThan(310);
    expect(spec.round.radius).toBe(CORUSCANT.astra.r * 1000);
    expect(CORUSCANT.on).toBe(false);
    expect(CORUSCANT.needs.length).toBeGreaterThan(0);
    // (off, and not in the table: the site's Coruscant is the hand-made one)
    expect(planetSpecOf('coruscant', { asAstra: true }).address).toBeUndefined();
  });

  it('carries the owner’s places, landmarks, tower and city whole', () => {
    expect(spec.pois.map((p) => p.id)).toEqual(['senate', 'jedi-temple', 'platform']);
    expect(spec.landmarks).toEqual(w.landmarks);
    expect(spec.hero).toEqual(w.hero);
    expect(spec.clutter).toEqual(w.clutter);
    expect(spec.suns).toEqual(w.suns);
  });

  it('stands every place where it was, on gentle dry ground', () => {
    const chart = chartOf(spec.round.at, spec.round.radius);
    const h = (x, z) => heightOn(spec.hosted, chart.toDir(x, z));
    for (const [i, p] of spec.pois.entries()) {
      expect(p.at).toEqual(w.pois[i].at);
      const here = h(p.at[0], p.at[1]);
      expect(here, p.id).toBeGreaterThan(0);
      const slope = Math.max(Math.abs(h(p.at[0] + p.r, p.at[1]) - here), Math.abs(h(p.at[0], p.at[1] + p.r) - here)) / p.r;
      expect(slope, p.id).toBeLessThanOrEqual(GENTLE.slope);
    }
  });
});
