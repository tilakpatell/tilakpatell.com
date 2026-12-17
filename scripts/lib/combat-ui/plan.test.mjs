import { describe, expect, it } from 'vitest';
import { parseArgs, sizeOf, shotName, SURFACES } from './plan.mjs';

describe('parseArgs', () => {
  it('takes the house defaults', () => {
    const a = parseArgs([], {});
    expect(a.surfaces).toEqual(SURFACES);
    expect(a.sizes).toEqual(['1920x1080', '1180x820t', '820x1180t']);
    expect(a.quality).toEqual(['low']);
    expect(a.out).toBe('lab/combat-ui-shots');
    expect(a.port).toBe(5173);
    expect(a.tag).toBe(null);
  });

  it('reads the flags, and OUT over --out (the desktop runner sets it)', () => {
    const a = parseArgs(['--surfaces', 'flight,gunner', '--sizes', '3840x2160', '--quality', 'ultra,low', '--out', 'x', '--tag', 'before', '--port', '5188'], { OUT: 'from-env' });
    expect(a.surfaces).toEqual(['flight', 'gunner']);
    expect(a.sizes).toEqual(['3840x2160']);
    expect(a.quality).toEqual(['ultra', 'low']);
    expect(a.out).toBe('from-env');
    expect(a.tag).toBe('before');
    expect(a.port).toBe(5188);
  });

  it('refuses a surface it does not know', () => {
    expect(() => parseArgs(['--surfaces', 'flight,nope'], {})).toThrow(/nope/);
  });
});

describe('sizeOf', () => {
  it('reads a size, a t on the end a tablet by touch', () => {
    expect(sizeOf('1920x1080')).toEqual({ width: 1920, height: 1080, touch: false, name: '1920x1080' });
    expect(sizeOf('820x1180t')).toEqual({ width: 820, height: 1180, touch: true, name: '820x1180t' });
    expect(() => sizeOf('big')).toThrow();
  });
});

describe('shotName', () => {
  it('is <surface>/<nn>-<state>-<size>-<quality>.png, the plate beside it, the tag before the extension', () => {
    expect(shotName({ surface: 'flight', n: 3, state: 'pick-far', size: '1920x1080', quality: 'low' })).toBe('flight/03-pick-far-1920x1080-low.png');
    expect(shotName({ surface: 'flight', n: 3, state: 'pick-far', size: '1920x1080', quality: 'low', plate: true })).toBe('flight/03-pick-far-1920x1080-low-plate.png');
    expect(shotName({ surface: 'menus', n: 12, state: 'esc', size: '820x1180t', quality: 'ultra', tag: 'before' })).toBe('menus/12-esc-820x1180t-ultra-before.png');
  });
});
