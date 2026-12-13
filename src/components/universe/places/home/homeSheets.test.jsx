import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { worldsTime } from '../../worldsNow';
import { coursesOf } from './homeCourse';
import { Bar, Course, DRINKS } from './homeSheets';

describe('Home’s sheets', () => {
  it('the course console: a button for every station and world of the home system, the first one a controller lands on', () => {
    const h = renderToStaticMarkup(<Course doing={null} />);
    for (const c of coursesOf(worldsTime())) expect(h).toContain(c.label);
    expect(h.match(/data-sheet-first/g)).toHaveLength(1);
    expect(Course.title).toBe('Set a course');
  });
  it('the bar: a drink a world, and the house’s own', () => {
    const h = renderToStaticMarkup(<Bar doing={null} />);
    for (const d of DRINKS) expect(h).toContain(d.name);
    expect(new Set(DRINKS.map((d) => d.from)).size).toBe(DRINKS.length);
    expect(h.match(/data-sheet-first/g)).toHaveLength(1);
  });
});
