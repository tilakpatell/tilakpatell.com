import { describe, expect, it } from 'vitest';
import { SYNTH, clockAt, readMap, synthMap, synthSection } from './beatclock';

// a song as beats.json keeps it: 120 to the minute (a bar is 2 s), from 0.5 s,
// 40 bars, quiet then a build at 8, the drop at 16, a break at 32
const ENTRY = {
  bpm: 120,
  bars: [500, ...Array(39).fill(2000)],
  energy: '3333333345678999999999999999999922229999',
  sections: [
    [8, 'b'],
    [16, 'd'],
    [32, 'r'],
  ],
};

describe('readMap', () => {
  it('turns the kept gaps back into the bars’ times, and the digits into loudness', () => {
    const map = readMap(ENTRY);
    expect(map.bars[0]).toBeCloseTo(0.5);
    expect(map.bars[1]).toBeCloseTo(2.5);
    expect(map.bars[39]).toBeCloseTo(78.5);
    expect(map.level[0]).toBeCloseTo(3 / 9);
    expect(map.level[20]).toBe(1);
    expect(map.sections).toEqual([
      { bar: 8, kind: 'build' },
      { bar: 16, kind: 'drop' },
      { bar: 32, kind: 'break' },
    ]);
  });

  it('has nothing to read for a song with no timings', () => {
    expect(readMap(null)).toBe(null);
    expect(readMap({ bpm: 120, bars: [], energy: '', sections: [] })).toBe(null);
  });
});

describe('clockAt on a song', () => {
  const map = readMap(ENTRY);

  it('is on the bar’s first beat at the bar’s time', () => {
    const c = clockAt(map, 4.5); // bar 2
    expect(c.bar).toBe(2);
    expect(c.beat).toBeCloseTo(8);
    expect(c.phase).toBeCloseTo(0);
    expect(c.hit).toBeCloseTo(1);
  });

  it('is half way through a beat between two', () => {
    const c = clockAt(map, 4.5 + 0.75); // a beat and a half into bar 2
    expect(c.beat).toBeCloseTo(9.5);
    expect(c.phase).toBeCloseTo(0.5);
    expect(c.barPhase).toBeCloseTo(0.375);
    expect(c.hit).toBeLessThan(0.2);
  });

  it('builds, drops and breaks where the map says, and says when the drop has just hit', () => {
    expect(clockAt(map, 2.5).section).toBe('groove');
    const build = clockAt(map, 0.5 + 12 * 2);
    expect(build.section).toBe('build');
    expect(build.u).toBeCloseTo(0.5);
    const drop = clockAt(map, 0.5 + 16 * 2 + 0.1);
    expect(drop.section).toBe('drop');
    expect(drop.drop).toBe(true);
    expect(clockAt(map, 0.5 + 17 * 2 + 0.1).drop).toBe(false);
    expect(clockAt(map, 0.5 + 33 * 2).section).toBe('break');
  });

  it('lets a drop run out into the groove after sixteen bars, and a break after eight', () => {
    const short = readMap({ ...ENTRY, sections: [[2, 'd'], [20, 'r']] });
    expect(clockAt(short, 0.5 + 10 * 2).section).toBe('drop');
    expect(clockAt(short, 0.5 + 19 * 2).section).toBe('groove');
    expect(clockAt(short, 0.5 + 27 * 2).section).toBe('break');
    expect(clockAt(short, 0.5 + 29 * 2).section).toBe('groove');
  });

  it('keeps time before the first bar and after the last, at the song’s tempo', () => {
    const before = clockAt(map, 0);
    expect(before.bar).toBe(-1);
    expect(before.beat).toBeCloseTo(-1);
    const after = clockAt(map, 78.5 + 4);
    expect(after.bar).toBe(41);
    expect(after.phase).toBeCloseTo(0);
  });

  it('says how loud the bar is', () => {
    expect(clockAt(map, 0.5 + 20 * 2).level).toBe(1);
    expect(clockAt(map, 0.5).level).toBeCloseTo(3 / 9);
  });
});

describe('the synth loop’s map', () => {
  it('goes groove, build, drop, break, round and round', () => {
    expect([0, 15, 16, 23, 24, 39, 40, 47, 48].map((b) => synthSection(b).kind)).toEqual(['groove', 'groove', 'build', 'build', 'drop', 'drop', 'break', 'break', 'groove']);
    expect(SYNTH.reduce((n, [, len]) => n + len, 0)).toBe(48);
  });

  it('keeps 128 to the minute from its start', () => {
    const map = synthMap(128);
    const bar = (4 * 60) / 128;
    const c = clockAt(map, 24 * bar + 0.01);
    expect(c.bpm).toBe(128);
    expect(c.bar).toBe(24);
    expect(c.section).toBe('drop');
    expect(c.drop).toBe(true);
    expect(clockAt(map, (48 + 24) * bar + 0.01).drop).toBe(true);
    expect(clockAt(map, 20 * bar).u).toBeCloseTo(0.5);
  });
});
