import { describe, expect, it } from 'vitest';
import { createRefusal } from './refusal';

describe('a dock that refuses a ship: one line with its why and what to do instead (the arriving design, J14)', () => {
  it('says the why and the page as the prompt, E being the page', () => {
    const r = createRefusal();
    expect(r.prompt('home', 'Home’s bay cannot take a hull 1600 m long. Holding off outside.', 'Open the page')).toBe('Home’s bay cannot take a hull 1600 m long. Holding off outside. · Open the page');
  });

  it('a press after the line was shown takes the page; a press before it (the code still coming) only says why', () => {
    const r = createRefusal();
    expect(r.press('home')).toBe('say');
    r.prompt('home', 'why', 'Open the page');
    expect(r.press('home')).toBe('page');
  });

  it('is of one station: shown at one, a press at another says why first', () => {
    const r = createRefusal();
    r.prompt('home', 'why', 'Open the page');
    expect(r.press('projects')).toBe('say');
  });

  it('is nothing for a ship the dock takes', () => {
    const r = createRefusal();
    expect(r.prompt('home', null, 'Open the page')).toBe(null);
    expect(r.press('home')).toBe('say');
  });
});
