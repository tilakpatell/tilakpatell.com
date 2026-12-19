import { describe, expect, it } from 'vitest';
import { createPressHeld, wantsDockCode } from './pressHeld';

describe('a dock press made while the dock’s code is still coming (the arriving design, J2)', () => {
  it('is kept, and answered once when the code arrives with the ship still there', () => {
    const p = createPressHeld();
    p.hold('home', 'home');
    expect(p.waiting('home')).toBe(true);
    expect(p.answer('home')).toEqual({ kind: 'home', id: 'home' });
    expect(p.waiting('home')).toBe(false);
    expect(p.answer('home')).toBe(null); // (once)
  });

  it('is dropped, not answered, when the ship has left the place it was pressed at', () => {
    const p = createPressHeld();
    p.hold('home', 'projects');
    expect(p.answer(null)).toBe(null);
    p.hold('home', 'projects');
    expect(p.answer('home')).toBe(null);
    expect(p.waiting('projects')).toBe(false);
  });

  it('keeps only the last press, and is let go of by drop', () => {
    const p = createPressHeld();
    p.hold('home', 'home');
    p.hold('dock', 'st-4');
    expect(p.waiting('home')).toBe(false);
    expect(p.waiting('st-4')).toBe(true);
    p.drop();
    expect(p.held).toBe(null);
  });
});

describe('when the dock’s code is fetched: before the press, not on it', () => {
  const station = (id) => ['home', 'projects', 'st-4'].includes(id);
  it('as a station is picked as where the ship is going, by a trip or a jump', () => {
    expect(wantsDockCode({ going: 'projects', station })).toBe(true);
    expect(wantsDockCode({ jumping: 'home', station })).toBe(true);
  });
  it('as one is neared, aimed at or parked by', () => {
    expect(wantsDockCode({ near: 'home', station })).toBe(true);
    expect(wantsDockCode({ aimed: 'st-4', station })).toBe(true);
    expect(wantsDockCode({ at: 'home', station })).toBe(true);
  });
  it('not for a world, a wonder or nowhere', () => {
    expect(wantsDockCode({ going: 'marvel', at: 'aurelia', station })).toBe(false);
    expect(wantsDockCode({ station })).toBe(false);
  });
});
