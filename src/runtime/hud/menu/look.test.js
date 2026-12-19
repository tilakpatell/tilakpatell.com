import { describe, expect, it } from 'vitest';
import { CUTS, SHEET_SKIN, sheetLook } from './look.js';
import { SKIN_LOOK } from '../fight/look.js';

describe('a sheet’s look (§3.8)', () => {
  it('takes the accent and the text face from the fight’s look, never a copy', () => {
    const l = sheetLook({ skin: 'falcon' });
    expect(l.vars['--hm-accent']).toBe(SKIN_LOOK.falcon.accent);
    expect(l.vars['--hm-face']).toBe(SKIN_LOOK.falcon.face);
  });

  it('gives a skin its title face, its cap’s cut and its edge', () => {
    expect(sheetLook({ skin: 'xwing' })).toMatchObject({ edge: 'ticked', cut: 'square' });
    expect(sheetLook({ skin: 'falcon' })).toMatchObject({ edge: 'stencilled', cut: 'chamfer' });
    for (const k of Object.values(SHEET_SKIN)) expect(CUTS).toContain(k.cut);
  });

  it('is the house’s with no skin: plain, square, its own accent', () => {
    const l = sheetLook();
    expect(l).toMatchObject({ edge: 'plain', cut: 'square', scale: 1 });
    expect(l.vars).toEqual({ '--hm-scale': '1' });
    expect(sheetLook({ accent: '#97ce4c' }).vars['--hm-accent']).toBe('#97ce4c');
  });

  it('starts at the hand’s scale and keeps the visitor’s', () => {
    expect(sheetLook({ hand: 'shapes' }).vars['--hm-scale']).toBe('1.25');
    expect(sheetLook({ hand: 'shapes', kept: 1 }).scale).toBe(1);
  });
});
