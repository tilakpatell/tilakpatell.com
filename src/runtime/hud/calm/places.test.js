import { describe, expect, it } from 'vitest';
import { PARTS, placeOf, shows, styleOf } from './places.js';

describe('where each calm part stands', () => {
  it('puts the prompt and teaching at the foot’s middle, 86% down, the news top centre, the voice top left', () => {
    expect(placeOf('prompt')).toMatchObject({ x: 0.5, y: 0.86 });
    expect(placeOf('teach')).toEqual(placeOf('prompt'));
    expect(placeOf('news')).toMatchObject({ x: 0.5, top: 40 });
    expect(placeOf('voice')).toMatchObject({ left: 40, top: 36 });
    expect(placeOf('out')).toMatchObject({ right: 24, top: 22 });
  });

  it('by touch makes the prompt a 76 u button at the right thumb and a second 56 u beside it', () => {
    expect(placeOf('prompt', { touch: true })).toMatchObject({ right: 110, bottom: 150, size: 76 });
    expect(placeOf('second', { touch: true }).size).toBe(56);
    expect(placeOf('news', { touch: true })).toEqual(placeOf('news'));
  });

  it('lets the prompt and teaching give way under a sheet, keeps the news, and clears all under a cover', () => {
    expect(shows('prompt', 'sheet')).toBe(false);
    expect(shows('teach', 'sheet')).toBe(false);
    expect(shows('news', 'sheet')).toBe(true);
    for (const p of PARTS) {
      expect(shows(p, 'play')).toBe(true);
      expect(shows(p, 'cover')).toBe(false);
      expect(shows(p, 'between')).toBe(false);
    }
  });

  it('knows only its own parts and readings', () => {
    expect(() => placeOf('radar')).toThrow(/no calm part/);
    expect(() => shows('news', 'menu')).toThrow(/no reading/);
  });

  it('turns a place into the style that stands a part there', () => {
    expect(styleOf(placeOf('prompt'))).toEqual({ position: 'absolute', left: '50%', top: '86%', translate: '-50% -50%' });
    expect(styleOf(placeOf('news'))).toEqual({ position: 'absolute', left: '50%', top: 'calc(var(--hm-u) * 40)', translate: '-50% 0' });
    expect(styleOf(placeOf('talk'))).toEqual({ position: 'absolute', left: '50%', bottom: 'calc(var(--hm-u) * 96)', translate: '-50% 0' });
    expect(styleOf(placeOf('voice')).translate).toBe('0 0');
    expect(styleOf(placeOf('prompt', { touch: true }))).toEqual({ position: 'absolute', right: 'calc(var(--hm-u) * 110)', bottom: 'calc(var(--hm-u) * 150)', translate: '50% 50%', width: 'calc(var(--hm-u) * 76)', height: 'calc(var(--hm-u) * 76)' });
  });
});
