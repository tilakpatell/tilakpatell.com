import { describe, expect, it } from 'vitest';
import { PLANET_POWERS, armsView, createArms, endArms, pressArms, readArmsKept, tickArms, writeArmsKept, planetPowerOf, clockWords } from './arms';

const MIN = 60_000;

describe('the planet powers', () => {
  it('gives each crew its own, and none without a crew', () => {
    expect(planetPowerOf('xwing')).toBe('lift');
    expect(planetPowerOf('falcon')).toBe('payload');
    expect(planetPowerOf('cruiser')).toBe('vaporiser');
    expect(planetPowerOf('rv')).toBe('magnet');
    expect(planetPowerOf(null)).toBeNull();
    expect(createArms(null)).toBeNull();
    for (const p of Object.values(PLANET_POWERS)) {
      expect(p.uses).toBeGreaterThan(0);
      expect(p.uses).toBeLessThanOrEqual(2);
      // (a long while to come back: minutes, not seconds)
      expect(p.every).toBeGreaterThanOrEqual(5 * 60);
    }
  });

  it('spends a use a press, and refuses when they are spent', () => {
    const st = createArms('falcon', null, 0);
    expect(armsView(st, 0)).toMatchObject({ phase: 'ready', uses: 2, max: 2 });
    expect(pressArms(st, 0)).toEqual({ ok: true, id: 'payload' });
    expect(armsView(st, 0).phase).toBe('active');
    expect(pressArms(st, 0)).toEqual({ ok: false, why: 'active' });
    endArms(st);
    expect(pressArms(st, 1000)).toEqual({ ok: true, id: 'payload' });
    endArms(st);
    expect(pressArms(st, 2000)).toEqual({ ok: false, why: 'empty' });
    expect(armsView(st, 2000).phase).toBe('charging');
  });

  it('brings a use back after its long recharge, one at a time', () => {
    const st = createArms('rv', null, 0);
    const every = PLANET_POWERS.magnet.every * 1000;
    pressArms(st, 0);
    endArms(st);
    pressArms(st, 10);
    endArms(st);
    expect(tickArms(st, every - 1)).toBe(0);
    expect(armsView(st, every - 1000).left).toBe(1);
    expect(tickArms(st, every)).toBe(1);
    expect(st.uses).toBe(1);
    // (the second's clock started when the first came back)
    expect(tickArms(st, 2 * every - 1)).toBe(0);
    expect(tickArms(st, 2 * every)).toBe(1);
    expect(st.uses).toBe(2);
    expect(st.next).toBe(0);
  });

  it('counts time away: a long absence brings every use back at once', () => {
    const st = createArms('cruiser', null, 0);
    pressArms(st, 0);
    endArms(st);
    expect(tickArms(st, 600 * MIN)).toBe(1);
    expect(armsView(st, 600 * MIN).phase).toBe('ready');
  });

  it('keeps the uses and the clock across visits, by power', () => {
    const st = createArms('xwing', null, 0);
    pressArms(st, 0);
    endArms(st);
    const raw = writeArmsKept(null, st);
    const kept = readArmsKept(raw);
    const again = createArms('xwing', kept, 5000);
    expect(again.uses).toBe(1);
    expect(again.next).toBe(st.next);
    // (another crew's keeps its own)
    expect(createArms('rv', kept, 5000).uses).toBe(2);
    expect(readArmsKept('not json')).toEqual({});
    expect(createArms('xwing', { lift: { uses: 99, next: -4 } }, 0)).toMatchObject({ uses: 2, next: 0 });
  });

  it('says the time to the next use as minutes and seconds', () => {
    expect(clockWords(0)).toBe('0:00');
    expect(clockWords(61)).toBe('1:01');
    expect(clockWords(479.2)).toBe('8:00');
  });
});
