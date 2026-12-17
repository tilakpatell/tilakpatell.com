import { describe, expect, it } from 'vitest';
import { fightNow, writeCaption } from './caption.js';

// (a stand-in element: its text, its hidden flag, its custom properties, and how often each was written)
const el = () => {
  const e = { writes: 0, hidden: true, vars: {}, text: '' };
  e.style = { setProperty: (k, v) => ((e.vars[k] = v), e.writes++) };
  Object.defineProperty(e, 'textContent', {
    set(v) {
      e.text = v;
      e.writes++;
    },
    get: () => e.text,
  });
  return e;
};
const caption = () => {
  const who = el();
  const said = el();
  const c = Object.assign(el(), { who, said, querySelector: (s) => (s === '.universe-caption-who' ? who : s === '.universe-caption-said' ? said : null) });
  Object.defineProperty(c, 'hidden', {
    set(v) {
      c.h = v;
      c.writes++;
    },
    get: () => c.h ?? true,
  });
  return c;
};
// (a comms box on a page holding a map marked with what is away)
const box = (away) => ({ closest: () => ({ querySelector: (s) => (s === '.universe-map' ? { getAttribute: (k) => (k === 'data-away' ? away : null) } : null) }) });

describe('the voice line’s caption', () => {
  it('is in a fight while the faces are away, read from the map the comms share a page with', () => {
    expect([fightNow(box('nav faces hold')), fightNow(box('help jump')), fightNow(box('')), fightNow(box(null)), fightNow(null)]).toEqual([true, false, false, false, false]);
    expect(fightNow(box('facesx'))).toBe(false); // (a part's name whole, as the sheet's ~= reads it)
  });
  it('writes who and their line, in their colour, and shows it; null hides it', () => {
    const c = caption();
    writeCaption(c, { name: 'Luke', color: '#7fb2ff', text: 'I see them!' });
    expect([c.who.text, c.said.text, c.vars['--who'], c.hidden]).toEqual(['Luke', 'I see them!', '#7fb2ff', false]);
    writeCaption(c, null);
    expect(c.hidden).toBe(true);
    expect(() => writeCaption(null, { name: 'x', color: '', text: '' })).not.toThrow();
  });
});
