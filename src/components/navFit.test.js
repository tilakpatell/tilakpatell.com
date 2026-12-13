import { describe, expect, it } from 'vitest';
import { DROPS, dropped, nextFit, refitFrom } from './navFit';

describe('the nav fitting its bar', () => {
  it('keeps everything while it fits', () => {
    for (const item of DROPS) expect(dropped(0, item), item).toBe(false);
  });

  it('lets go of the shortcut hint first, and of the links only once all else but the view’s name is gone', () => {
    expect(DROPS[0]).toBe('kbd');
    expect(DROPS.at(-4)).toBe('links');
    expect(DROPS.at(-3)).toBe('viewActive');
    expect(dropped(1, 'kbd')).toBe(true);
    expect(dropped(1, 'social')).toBe(false);
    expect(dropped(DROPS.length - 4, 'links')).toBe(false);
    expect(dropped(DROPS.length - 3, 'links')).toBe(true);
  });

  it('never lets go of the Résumé button, nor the view switch', () => {
    for (const item of ['resume', 'view']) {
      expect(DROPS).not.toContain(item);
      for (let fit = 0; fit <= DROPS.length; fit++) expect(dropped(fit, item)).toBe(false);
    }
  });

  it('keeps the words on the view switch over the colour’s name and the social links, and the one you’re in longest', () => {
    const at = (item) => DROPS.indexOf(item);
    expect(at('viewLabel')).toBeGreaterThan(at('social'));
    expect(at('viewLabel')).toBeGreaterThan(at('colorName'));
    expect(at('viewActive')).toBeGreaterThan(at('viewLabel'));
    expect(at('viewActive')).toBeGreaterThan(at('links'));
  });

  it('lets go last of the back arrow a world’s switch leads with: its two ways back stay, as icons', () => {
    expect(DROPS.at(-2)).toBe('viewBack');
    expect(dropped(DROPS.length - 2, 'viewBack')).toBe(false);
    expect(dropped(DROPS.length - 1, 'viewBack')).toBe(true);
  });

  it('and with nothing left to let go of, draws what stays snug: the last step, on a 360 px phone', () => {
    expect(DROPS.at(-1)).toBe('snug');
    expect(dropped(DROPS.length, 'snug')).toBe(true);
    for (const item of DROPS.slice(0, -1)) expect(DROPS.indexOf('snug')).toBeGreaterThan(DROPS.indexOf(item));
  });

  it('steps on only while the bar overflows, and stops once everything is gone', () => {
    expect(nextFit(0, false)).toBe(0);
    expect(nextFit(0, true)).toBe(1);
    expect(nextFit(3, true)).toBe(4);
    expect(nextFit(DROPS.length, true)).toBe(DROPS.length);
  });

  describe('a new colour (the bar’s contents another width, its name most of all)', () => {
    it('goes straight to the fit that held for that colour at this width, and nowhere when it is the one on', () => {
      expect(refitFrom(0, { before: 600, now: 630, held: 2 })).toBe(2);
      expect(refitFrom(2, { before: 600, now: 570, held: 0 })).toBe(0);
      expect(refitFrom(2, { before: 600, now: 630, held: 2 })).toBe(null);
      expect(refitFrom(2, { before: 600, now: 600, held: 3 })).toBe(3);
    });

    it('a colour not held before: the same width does nothing', () => {
      expect(refitFrom(4, { before: 600, now: 600 })).toBe(null);
    });

    it('a wider bar measures on from what is let go of now (everything before it overflowed with less)', () => {
      expect(refitFrom(2, { before: 600, now: 630 })).toBe(2);
      expect(refitFrom(0, { before: 600, now: 630 })).toBe(0);
    });

    it('a narrower one may let things back: it starts over from all', () => {
      expect(refitFrom(2, { before: 630, now: 600 })).toBe(0);
    });
  });
});
