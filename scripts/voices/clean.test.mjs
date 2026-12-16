import { describe, expect, test } from 'vitest';
import { plan } from './clean.mjs';
import { measure, problems } from './audit.mjs';

const row = (o) => ({ seconds: 3, level: -16, peak: -2, clipped: 0, floor: -70, lead: 0.1, tail: 0.2, problems: [], ...o });

describe('what saves a line', () => {
  test('a good line is left alone', () => {
    expect(plan(row(), -16)).toEqual({ filters: [], remake: false });
  });

  test('a quiet line is brought to the median, under a limiter', () => {
    const p = plan(row({ level: -24, problems: ['quiet'] }), -16);
    expect(p.filters).toContain('volume=8.0dB');
    expect(p.filters.at(-1)).toMatch(/^alimiter/);
    expect(p.remake).toBe(false);
  });

  test('a line far too quiet to turn up is made again', () => {
    expect(plan(row({ level: -40, problems: ['quiet'] }), -16).remake).toBe(true);
  });

  test('a long tail and a slow start are trimmed to a breath', () => {
    const p = plan(row({ seconds: 4, lead: 0.9, tail: 1.5, problems: ['slow-start', 'long-tail'] }), -16);
    expect(p.filters[0]).toBe('atrim=start=0.780:end=2.750');
  });

  test('an edge cut mid-word is faded and made again', () => {
    const p = plan(row({ problems: ['cut-start', 'cut-end'] }), -16);
    expect(p.filters).toContain('afade=t=in:st=0:d=0.008');
    expect(p.filters.some((f) => f.startsWith('afade=t=out:st=2.970'))).toBe(true);
    expect(p.remake).toBe(true);
  });

  test('noise is taken down at its own floor', () => {
    expect(plan(row({ floor: -37.6, problems: ['noise'] }), -16).filters[0]).toBe('afftdn=nr=12:nf=-38');
  });
});

describe('what the audit hears', () => {
  const RATE = 16000;
  const tone = (secs, amp, from = 0, to = secs) => {
    const s = new Float32Array(Math.round(secs * RATE));
    for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++) s[i] = amp * Math.sin((i / RATE) * 2 * Math.PI * 220);
    return s;
  };

  test('a line with quiet round its speech is clean', () => {
    const m = measure(tone(2, 0.3, 0.2, 1.7));
    expect(m.cutStart).toBe(false);
    expect(m.cutEnd).toBe(false);
    expect(problems(m, m.level)).toEqual([]);
  });

  test('speech from the first sample is a cut start; to the last, a cut end', () => {
    const m = measure(tone(2, 0.3));
    expect(problems(m, m.level)).toEqual(expect.arrayContaining(['cut-start', 'cut-end']));
  });

  test('hiss close under the voice is noise', () => {
    const s = tone(2, 0.3, 0.2, 1.7);
    let x = 1;
    for (let i = 0; i < s.length; i++) s[i] += 0.03 * (((x = (x * 1103515245 + 12345) >>> 0) / 2 ** 32) * 2 - 1);
    const m = measure(s);
    expect(problems(m, m.level)).toContain('noise');
  });

  test('a line 8 dB under the rest is quiet', () => {
    const m = measure(tone(2, 0.3 / 2.5, 0.2, 1.7));
    expect(problems(m, m.level + 8)).toContain('quiet');
  });
});
