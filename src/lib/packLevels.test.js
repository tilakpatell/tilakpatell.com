import { describe, expect, it } from 'vitest';
import { FULL, SMALL, heroFile } from './heroFile';
import { LEVELS, bytesAt, levelsOf, packBytes, wanted } from './packLevels';

const LIGHTER = { 'models/c137/rm': ['house'] };

describe('pack levels: which device fetches which file', () => {
  it('names the levels low to ultra', () => expect(LEVELS).toEqual(['low', 'mid', 'high', 'ultra']));
  it('tags the ultra and high cuts by their names', () => {
    expect(levelsOf('/models/x.ultra.glb')).toEqual({ from: 'ultra' });
    expect(levelsOf('/models/x-ultra.webp')).toEqual({ from: 'ultra' });
    expect(levelsOf('/models/x-xl.webp')).toEqual({ from: 'ultra' });
    expect(levelsOf('/models/x.hq.glb')).toEqual({ from: 'high' });
    expect(levelsOf('/models/x-hq.webp')).toEqual({ from: 'high' });
    expect(levelsOf('/models/x.glb')).toEqual({});
    expect(levelsOf('/models/x.lo.glb')).toEqual({});
  });
  it('a model with a lighter cut: the plain file high and up, the cut mid and down', () => {
    expect(levelsOf('/models/c137/rm/house.glb', { lighter: LIGHTER })).toEqual({ from: 'high' });
    expect(levelsOf('/models/c137/rm/house.lo.glb', { lighter: LIGHTER })).toEqual({ upTo: 'mid' });
    expect(levelsOf('/models/c137/rm/shed.glb', { lighter: LIGHTER })).toEqual({});
  });
  it('the Falcon: the whole hull high and up, the small cut mid and down, so no install holds both', () => {
    expect(levelsOf(FULL)).toEqual({ from: 'high' });
    expect(levelsOf(SMALL)).toEqual({ upTo: 'mid' });
    expect(levelsOf(FULL.slice(1))).toEqual({ from: 'high' }); // (a bucket file's local path has no leading slash)
    for (const level of LEVELS) {
      const took = [FULL, SMALL].filter((url) => wanted(levelsOf(url), { level }));
      expect(took, level).toEqual([heroFile('falcon', SMALL, level)]);
    }
  });
  it('a Rapier build by the browser it is for', () => {
    expect(levelsOf('/assets/rapier-a.js', { simd: new Map([['/assets/rapier-a.js', true]]) })).toEqual({ simd: true });
    expect(levelsOf('/assets/rapier-b.wasm', { simd: new Map([['/assets/rapier-b.wasm', false]]) })).toEqual({ simd: false });
  });
  it('an install skips what its level and browser never ask for', () => {
    const files = [{ url: 'a', bytes: 1 }, { url: 'u', bytes: 10, from: 'ultra' }, { url: 'h', bytes: 100, from: 'high' }, { url: 'l', bytes: 1000, upTo: 'mid' }, { url: 's', bytes: 10000, simd: true }, { url: 'n', bytes: 100000, simd: false }];
    const urls = (level, simd = true) => files.filter((f) => wanted(f, { level, simd })).map((f) => f.url);
    expect(urls('low')).toEqual(['a', 'l', 's']);
    expect(urls('mid')).toEqual(['a', 'l', 's']);
    expect(urls('high')).toEqual(['a', 'h', 's']);
    expect(urls('ultra')).toEqual(['a', 'u', 'h', 's']);
    expect(urls('mid', false)).toEqual(['a', 'l', 'n']);
    // (an unknown level takes everything, as an install did before)
    expect(urls(undefined)).toEqual(['a', 'u', 'h', 'l', 's', 'n']);
    expect(bytesAt(files)).toEqual({ low: 11001, mid: 11001, high: 10101, ultra: 10111, scalar: 90000 });
  });
  it('reads an index entry’s bytes for this device', () => {
    const entry = { bytes: 500, at: { low: 100, mid: 120, high: 300, ultra: 400, scalar: 7 } };
    expect(packBytes(entry, { level: 'mid' })).toBe(120);
    expect(packBytes(entry, { level: 'mid', simd: false })).toBe(127);
    expect(packBytes(entry, { level: null })).toBe(500);
    expect(packBytes({ bytes: 9 }, { level: 'mid' })).toBe(9);
  });
});
