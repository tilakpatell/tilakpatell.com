import { describe, expect, it } from 'vitest';
import { HEAD, tableOf } from './table.mjs';

const census = { cover: 0.1234, panels: 3, words: 12, keyCaps: 1, typeSizes: [12, 16], colours: 4, smallestPx: 11.04, bareText: [], animating: [{}] };
const counts = { controls: { count: 5, under: [{}] }, nesting: 2, frames: { radii: null, borders: null }, contrast: { lowest: 3.2, under: 2 }, sheet: { share: 0.5, pictureShows: 0.25 } };

describe('tableOf', () => {
  it('writes a row a picture in the README’s columns, a dash for what is not counted', () => {
    const t = tableOf([{ state: 'open', census, counts }, { state: 'motion-open', frame: 50, reduced: true, census: { ...census, smallestPx: null }, counts: { ...counts, sheet: null, contrast: { lowest: null, under: 0 } } }]).split('\n');
    expect(t[0]).toBe(`| ${HEAD.join(' | ')} |`);
    expect(t[2]).toBe('| open | 12.3% | 3 | 12 | 1 | 2 | 4 | 11 | 0 | 1 | 5 | 1 | 2 | – | – | 3.2 | 2 | 50.0% | 25.0% |');
    expect(t[3].startsWith('| motion-open t50 reduced | 12.3% |')).toBe(true);
    expect(t[3].endsWith('| – | 0 | – | – |')).toBe(true);
  });
});
