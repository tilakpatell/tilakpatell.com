import { describe, expect, it } from 'vitest';
import { featuredProjects } from '../../../../data/projects';
import { PROJECT_STAGES } from '../../../../stages';
import { DEMOS, MEND, mendNext, mendOffer, mendUse } from './projectsDo';

const seenOf = (ids) => (id) => ids.includes(id);

describe('the foundry’s demos', () => {
  it('runs a demo at each featured project’s bench, the lead’s being the arcade’s console', () => {
    expect(DEMOS.map((d) => d.id)).toEqual(featuredProjects.slice(1).map((p) => p.id));
    DEMOS.forEach((d, i) => {
      expect(d.slot).toBe(`project${i}`);
      expect(d.spot).toBe(`demo${i}`);
      expect(d.sheet).toBe(`demo${i}`);
    });
  });
  it('lends each one a stage the project’s own page shows, and says it as that page does', () => {
    for (const d of DEMOS) {
      const p = featuredProjects.find((x) => x.id === d.id);
      expect(d.title).toBe(p.title);
      expect(PROJECT_STAGES[d.id]?.length).toBeGreaterThan(0);
    }
  });
});

describe('mending the conveyor', () => {
  it('is three steps, in order', () => {
    expect(MEND.map((s) => s.id)).toEqual(['mend-clear', 'mend-reset', 'mend-start']);
    expect(mendNext(seenOf([]))).toBe(0);
    expect(mendNext(seenOf(['mend-clear']))).toBe(1);
    expect(mendNext(seenOf(['mend-clear', 'mend-reset']))).toBe(2);
    expect(mendNext(seenOf(MEND.map((s) => s.id)))).toBe(3);
  });
  it('takes a step only after the one before it', () => {
    expect(mendNext(seenOf(['mend-reset']))).toBe(0);
    expect(mendNext(seenOf(['mend-clear', 'mend-start']))).toBe(1);
  });
  it('offers each step where it is done, and nothing once it is', () => {
    expect(mendOffer(seenOf([]), 'mend-clear')).toEqual({ verb: MEND[0].verb, sign: MEND[0].sign });
    expect(mendOffer(seenOf([]), 'mend-start')).toEqual({ verb: MEND[2].verb, sign: MEND[2].sign });
    expect(mendOffer(seenOf(['mend-clear']), 'mend-clear')).toBe(false);
    expect(mendOffer(seenOf([]), 'board')).toBe(true);
  });
  it('counts a step pressed in its turn, says which comes first out of it, and nothing once done', () => {
    expect(mendUse(seenOf([]), 'mend-clear')).toEqual({ say: MEND[0].say });
    expect(mendUse(seenOf([]), 'mend-start')).toEqual({ did: false, say: `${MEND[0].verb} ${MEND[0].sign.toLowerCase()} first.` });
    expect(mendUse(seenOf(['mend-clear']), 'mend-start')).toEqual({ did: false, say: `${MEND[1].verb} ${MEND[1].sign.toLowerCase()} first.` });
    expect(mendUse(seenOf(['mend-clear', 'mend-reset']), 'mend-start')).toEqual({ say: MEND[2].say });
    expect(mendUse(seenOf(['mend-clear']), 'mend-clear')).toBe(false);
    expect(mendUse(seenOf([]), 'print')).toBeUndefined();
  });
});
