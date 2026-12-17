import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { LEVEL, crowdOf } from './crowdShare';
import { MOVES } from './homeMoves';
import { interiorOf } from './interior';
import { kitOf } from './insideKit';
import { spotsOf } from './spots';
import { CLIPS, NEAR, clipOf, crowdInside, phaseOf } from './stationCrowd';

describe('a station’s crowd, drawn', () => {
  it('has a far cut’s distance on every level, nearer on the lower ones', () => {
    expect(Object.keys(NEAR).sort()).toEqual(Object.keys(LEVEL).sort());
    expect(NEAR.low).toBeLessThan(NEAR.mid);
    expect(NEAR.mid).toBeLessThan(NEAR.high);
    expect(NEAR.high).toBeLessThan(NEAR.ultra);
  });

  it('plays a clip for what each is doing, from the ones it bakes: one of a group talks, the rest listen', () => {
    const p = (does) => ({ id: `x:${does}`, does });
    expect(clipOf(p('sit'))).toBe(MOVES.sit);
    expect(clipOf(p('walk'))).toBe(MOVES.walk);
    expect(clipOf(p('work'))).toBe(MOVES.reach);
    expect(clipOf(p('talk'), 0)).toBe(MOVES.talk);
    expect(clipOf(p('talk'), 1)).toBe(MOVES.listen);
    for (const d of ['stand', 'queue', 'lean']) expect([MOVES.idle, MOVES.idle2]).toContain(clipOf(p(d)));
    for (const d of ['sit', 'walk', 'work', 'talk', 'stand']) expect(CLIPS).toContain(clipOf(p(d)));
    expect(phaseOf({ id: 'a' })).not.toBe(phaseOf({ id: 'b' }));
  });

  it('stands a generated inside’s whole share, its bar seated along its counter, on every level', () => {
    for (const family of ['own', 'rm', 'sw']) {
      const plan = interiorOf({ seed: 3, type: 'frontier', family, size: 'middle' });
      const layout = buildLayout(plan);
      const kit = kitOf(layout, { family, seed: 3 });
      const spots = spotsOf(kit.items, { sells: ['food'], seed: 3, family, layout, solids: kit.solids });
      for (const tier of ['low', 'ultra']) {
        const crowd = crowdInside({ plan, family, tier, solids: kit.solids, spots });
        const bar = spots.find((s) => s.kind === 'bar');
        const want = Object.values(crowdOf(plan, { level: tier, counters: bar ? { [bar.room]: bar.w } : {}, pads: { bay: [{ r: 9 }] } })).reduce((a, b) => a + b, 0);
        // (less where a family has too few bodies to fill a concourse four of a body: crowdPlace.js's CAP)
        expect(crowd.count, `${family} ${tier}`).toBeGreaterThanOrEqual(Math.floor(want * 0.75));
        expect(crowd.count, `${family} ${tier}`).toBeLessThanOrEqual(want);
        crowd.dispose();
      }
    }
  });
});
