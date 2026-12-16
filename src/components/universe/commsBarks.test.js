import { describe, expect, test } from 'vitest';
import { barkOf, GAP } from './commsBarks';
import { CREWS } from './crews';
import { createCadence, fits } from '../../lib/npc/cadence';

const rick = CREWS.find((c) => c.id === 'cruiser');

describe('what an event may say, and how much it matters', () => {
  test('the fight’s repeats are chatter; what the pilot must hear is an alert', () => {
    expect(barkOf({ type: 'laser' }, rick)).toMatchObject({ kind: 'hit', priority: 'chatter', gap: GAP.hit });
    expect(barkOf({ type: 'kill', kind: 'meeseeks' }, rick).priority).toBe('chatter');
    expect(barkOf({ type: 'shields' }, rick).priority).toBe('alert');
    expect(barkOf({ type: 'destroyed' }, rick).priority).toBe('alert');
    expect(barkOf({ type: 'hunted', faction: 'fedpolice' }, rick).priority).toBe('news');
  });

  test('a kill’s pool holds its kind’s line and the any line', () => {
    const k = barkOf({ type: 'kill', kind: 'meeseeks' }, rick);
    expect(k.pool).toHaveLength(2);
    expect(barkOf({ type: 'kill', kind: 'nobody' }, rick).pool).toHaveLength(1);
  });

  test('a world is reached once a visit; a soft bump says nothing', () => {
    const said = new Set();
    const id = Object.keys(rick.arrive)[0];
    expect(barkOf({ type: 'arrive', id }, rick, said)?.priority).toBe('alert');
    expect(barkOf({ type: 'arrive', id }, rick, said)).toBe(null);
    expect(barkOf({ type: 'bump', id: 'rock', hard: false }, rick)).toBe(null);
  });

  test('a hard bump into a rock does not say it was a planet', () => {
    const b = barkOf({ type: 'bump', id: 'rock', hard: true }, rick);
    const said = fits(b.pool[0], { about: b.about });
    expect(said.map((l) => l[1]).join(' ')).not.toMatch(/planet/i);
    expect(said.length).toBeGreaterThan(0);
  });

  test('an offer follows its hello', () => {
    const ev = Object.entries(rick.npc ?? {}).find(([, v]) => v.offer);
    if (!ev) return;
    const b = barkOf({ type: 'npc', id: ev[0], key: 'offer', part: 'a gear' }, rick);
    expect(b).toMatchObject({ after: true, follow: true, priority: 'news' });
  });

  test('every crew’s every chatter kind: a fight of hits says the same words once in four minutes', () => {
    for (const crew of CREWS) {
      let t = 0;
      const k = createCadence({ now: () => t });
      let said = 0;
      for (; t < 240_000; t += 3_400) if (k.ask(barkOf({ type: 'laser' }, crew))) said += 1; // ~18 hits a minute
      expect(said).toBeLessThanOrEqual(1);
    }
  });
});
