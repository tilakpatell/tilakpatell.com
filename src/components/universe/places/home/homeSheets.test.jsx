import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { worldsTime } from '../../worldsNow';
import { coursesOf } from './homeCourse';
import home from './home';
import { homeThingsOf } from '../homePlan';
import { createHomeDo } from '../homeDo';
import { Bar, Course, DRINKS, ORDER, SET_COURSE } from './homeSheets';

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

describe('what the sheets report', () => {
  it('a course set and a drink ordered each finish their row of Home’s things to do', () => {
    const rows = homeThingsOf('home').todo;
    const mem = new Map();
    const store = { get: (k) => mem.get(k) ?? null, set: (k, v) => mem.set(k, v) };
    const done = createHomeDo({ store, rowsFor: (id) => (id === 'home' ? rows : []) }).at('home');
    done.happen(SET_COURSE);
    done.happen(ORDER);
    expect(done.done('course')).toBe(true);
    expect(done.done('bar')).toBe(true);
    expect(home.todo).toBeTypeOf('function');
  });
});
