import { describe, expect, it } from 'vitest';
import { SURFACES, STRIP, handsFor, parseArgs, planned, shotName, stripTimes } from './plan.mjs';

describe('parseArgs', () => {
  it('takes the defaults: every surface, the desk at 1920 by 1080 by keys, low, motion on', () => {
    const a = parseArgs([], {});
    expect(a.surfaces).toEqual(SURFACES.map((s) => s.id));
    expect(a.sizes).toEqual(['1920x1080']);
    expect(a.hands).toEqual(['keys']);
    expect(a.quality).toEqual(['low']);
    expect(a.out).toBe('lab/game-ui-shots');
    expect(a.motion).toBe(true);
    expect(a.serve).toBe(false);
    expect(a.only).toEqual([]);
  });
  it('reads the flags, OUT over --out', () => {
    const a = parseArgs(['--surfaces', 'esc-menu', '--sizes', '1920x1080,1180x820t', '--hands', 'keys,pad', '--motion', 'off', '--serve', '--only', 'tab-,open', '--out', 'x'], { OUT: 'env' });
    expect(a.surfaces).toEqual(['esc-menu']);
    expect(a.sizes).toEqual(['1920x1080', '1180x820t']);
    expect(a.hands).toEqual(['keys', 'pad']);
    expect(a.motion).toBe(false);
    expect(a.serve).toBe(true);
    expect(a.only).toEqual(['tab-', 'open']);
    expect(a.out).toBe('env');
  });
  it('refuses a surface, a size or a hand it does not know', () => {
    expect(() => parseArgs(['--surfaces', 'nope'], {})).toThrow(/nope/);
    expect(() => parseArgs(['--sizes', 'big'], {})).toThrow(/big/);
    expect(() => parseArgs(['--hands', 'feet'], {})).toThrow(/feet/);
  });
});

describe('handsFor', () => {
  it('shoots a tablet by touch alone and a desk by the hands asked', () => {
    expect(handsFor('1180x820t', ['keys', 'pad'])).toEqual(['touch']);
    expect(handsFor('1920x1080', ['keys', 'pad'])).toEqual(['keys', 'pad']);
  });
});

describe('stripTimes', () => {
  it('is the brief’s clock for a change that does not last', () => {
    expect(stripTimes()).toEqual(STRIP);
    expect(STRIP).toEqual([0, 50, 100, 150, 250, 400]);
  });
  it('adds a lasting thing’s last frame and the frame after', () => {
    expect(stripTimes(3000)).toEqual([0, 50, 100, 150, 250, 400, 3000, 3017]);
  });
  it('cuts the clock at a thing that is over sooner', () => {
    expect(stripTimes(120)).toEqual([0, 50, 100, 120, 137]);
  });
});

describe('shotName', () => {
  it('names a still, a strip’s frame, its reduced twin and a plate', () => {
    expect(shotName({ surface: 'esc-menu', n: 3, state: 'open', size: '1920x1080', quality: 'low', hands: 'keys' })).toBe('esc-menu/003-open-1920x1080-low-keys.png');
    expect(shotName({ surface: 'esc-menu', n: 3, state: 'open', size: '1180x820t', quality: 'low', hands: 'touch', plate: true })).toBe('esc-menu/003-open-1180x820t-low-plate.png');
    expect(shotName({ surface: 'esc-menu', n: 40, state: 'motion-open', size: '1920x1080', quality: 'low', hands: 'keys', frame: 50, reduced: true, tag: 'before' })).toBe('esc-menu/040-motion-open-1920x1080-low-keys-t0050-reduced-before.png');
  });
});

describe('planned', () => {
  it('knows a named state and a state of a family', () => {
    expect(planned('esc-menu', 'open')).toBe(true);
    expect(planned('esc-menu', 'tab-ship')).toBe(true);
    expect(planned('esc-menu', 'tab-ship-loading')).toBe(true);
    expect(planned('esc-menu', 'nothing')).toBe(false);
    expect(planned('nope', 'open')).toBe(false);
  });
  it('gives every surface a sheet of its own, in order', () => {
    expect(SURFACES.map((s) => s.sheet)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
