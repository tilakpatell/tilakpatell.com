// The fight's look, one table (the design, §3.4 to §3.6, and its first amendment): no browser.
import { describe, expect, it } from 'vitest';
import { LOOK, SKIN_LOOK, lookOf } from './look.js';

describe('the look', () => {
  it('has four roles and the warning’s lesser, and no other colour', () => {
    expect(Object.keys(LOOK.colour).sort()).toEqual(['accent', 'amber', 'friend', 'ink', 'warn']);
  });

  it('draws one line, a casing a unit wider each side, and meters of 2 to 4 units on a track', () => {
    expect(LOOK.line).toBe(1.5);
    expect(LOOK.casing).toBe(LOOK.line + 2);
    expect(LOOK.meter).toEqual({ thin: 2, mid: 3, heavy: 4, hair: 1.5 });
    expect(LOOK.track).toBe(0.25);
    expect(LOOK.type).toEqual({ label: 12, prompt: 16 });
  });

  it('gives each skin its own accent and text face from skins.css, and the house’s with none', () => {
    expect(lookOf({ skin: 'destroyer' }).accent).toBe('#ff3b3b');
    expect(lookOf({ skin: 'xwing' }).face).toContain('BF Univers');
    expect(lookOf({}).accent).toBe(LOOK.colour.accent);
    expect(Object.keys(SKIN_LOOK).sort()).toEqual(['cruiser', 'destroyer', 'falcon', 'rv', 'xwing']);
  });

  it('gives the colours as strings, the ink at 0.86 and the casing at 0.7', () => {
    const l = lookOf({});
    expect(l.ink).toBe('rgb(255 255 255 / 0.86)');
    expect(l.casing).toBe('rgb(3 4 10 / 0.7)');
    expect(l.track).toBe('rgb(255 255 255 / 0.25)');
  });

  it('puts the ink and the casing at full for contrast', () => {
    const l = lookOf({ contrast: true });
    expect(l.ink).toBe('rgb(255 255 255 / 1)');
    expect(l.casing).toBe('rgb(3 4 10 / 1)');
  });

  it('has a palette safe for each kind of colour blindness that keeps the four roles apart', () => {
    for (const palette of ['protan', 'deutan', 'tritan']) {
      const l = lookOf({ palette });
      expect(new Set([l.accent, l.warn, l.amber, l.friend]).size).toBe(4);
      expect(l.warn).not.toBe(LOOK.colour.warn);
    }
    expect(() => lookOf({ palette: 'nothing' })).toThrow();
  });

  it('scales the unit and the type by the HUD’s scale', () => {
    const l = lookOf({ scale: 2 });
    expect(l.u).toBe(2);
    expect(l.type).toEqual({ label: 24, prompt: 32 });
  });
});
