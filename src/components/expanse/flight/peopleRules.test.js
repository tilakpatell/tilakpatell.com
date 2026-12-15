import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PEOPLES } from '../../../lib/npc/peoples';
import { PACE, PEOPLE_BODY, bodyPlanOf, clipFor, fitOf } from './peopleRules';

describe('the peoples as the flight draws them', () => {
  it('gives every people a body that is committed, with its far cut and its clips', () => {
    for (const p of PEOPLES) {
      const plan = bodyPlanOf(p.id);
      expect(plan, p.id).toBeTruthy();
      const b = PEOPLE_BODY[plan];
      for (const url of [b.url, b.far, ...Object.values(b.clips ?? {}).filter(Boolean)]) expect(existsSync(`public${url}`), url).toBe(true);
    }
    expect(bodyPlanOf('nobody')).toBe(null);
  });

  it('stands each at its true size: a biped 1.95 m tall, not the flight’s half-again figures', () => {
    expect(fitOf('biped', [1, 2, 0.5])).toBeCloseTo(1.95 / 2, 5);
    expect(fitOf('serpent', [0.1, 0.2, 1])).toBeCloseTo(7, 5);
    expect(fitOf('nothing', [1, 1, 1])).toBe(1);
  });

  it('plays a rigged body’s clip by its pace, and none for a body moved by code', () => {
    expect(clipFor('quadruped', 0)).toBe('idle');
    expect(clipFor('quadruped', PACE.walk + 0.1)).toBe('walk');
    expect(clipFor('quadruped', PACE.run + 1)).toBe('run');
    // (a biped has no idle clip: it stands in its walk)
    expect(clipFor('biped', 0)).toBe('walk');
    expect(clipFor('biped', PACE.run + 1)).toBe('run');
    expect(clipFor('floater', 2)).toBe(null);
  });
});
