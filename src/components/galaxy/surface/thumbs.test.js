import { describe, expect, it } from 'vitest';
import { CORE, FIGHT, FIGHT_MS, labelsFor, setsOf, thumbsOut } from './thumbs';

describe('the ground’s touch buttons', () => {
  it('has two always there and five for a fight, with no run and no emote among them', () => {
    expect(CORE).toEqual(['fire', 'jump']);
    expect(FIGHT).toEqual(['guard', 'dodge', 'power', 'second', 'throw']);
    for (const gone of ['run', 'emote', 'act', 'lock']) expect([...CORE, ...FIGHT]).not.toContain(gone);
  });

  it('keeps the fight’s set away in peace', () => {
    expect(thumbsOut({ now: 100000 })).toBe(false);
    expect(thumbsOut()).toBe(false);
  });

  it('brings it out for a fight the page knows of, the lock-on, or a fight button held', () => {
    expect(thumbsOut({ now: 100000, fight: true })).toBe(true);
    expect(thumbsOut({ now: 100000, lockOn: true })).toBe(true);
    expect(thumbsOut({ now: 100000, held: 1 })).toBe(true);
  });

  it('keeps it out eight seconds after the last fight button, then puts it away', () => {
    expect(thumbsOut({ now: 5000, foughtAt: 5000 })).toBe(true);
    expect(thumbsOut({ now: 5000 + FIGHT_MS, foughtAt: 5000 })).toBe(true);
    expect(thumbsOut({ now: 5001 + FIGHT_MS, foughtAt: 5000 })).toBe(false);
  });

  it('words the buttons for a lightsaber or a gun, the abilities by the hero’s own', () => {
    expect(labelsFor({ saber: true, power: 'Push', second: 'Pull' })).toMatchObject({ fire: 'Swing', guard: 'Block', throw: 'Throw', power: 'Push', second: 'Pull' });
    expect(labelsFor({ saber: false, power: 'Bomb', second: 'Charge' })).toMatchObject({ fire: 'Fire', guard: 'Aim', throw: 'Vent', jump: 'Jump', dodge: 'Dodge' });
  });

  it('are the galaxy’s own sets and words for a page that gives none', () => {
    const words = labelsFor({ saber: false, power: 'Bomb', second: 'Charge' });
    expect(setsOf(null, words)).toEqual({ core: CORE, fight: FIGHT, words });
    expect(setsOf(undefined, words)).toEqual({ core: CORE, fight: FIGHT, words });
  });
  it('are a page’s own where it gives them: its sets, and its words over the galaxy’s', () => {
    const own = setsOf({ core: ['jump'], fight: [], labels: { jump: 'Hop' } }, labelsFor());
    expect(own.core).toEqual(['jump']);
    expect(own.fight).toEqual([]);
    expect(own.words.jump).toBe('Hop');
    expect(own.words.fire).toBe('Fire');
  });
});
