import { describe, expect, it } from 'vitest';
import { SAYS, STAGES, TRANSFIGURATION, bandOf, changeBot, newChange, press, release, stepChange } from './transfiguration';

const holdFor = (s, secs) => {
  let c = press(s);
  for (let t = 0; t < secs - 1e-9; t += 0.01) c = stepChange(c, 0.01).change;
  return c;
};
const atFocus = (s, f) => holdFor(s, f / TRANSFIGURATION.rate);

describe('Transfiguration: a match into a needle', () => {
  it('goes a stage on with a let-go in the band, and makes a needle in four', () => {
    let s = newChange();
    for (let i = 0; i < 4; i++) {
      const r = release(atFocus(s, TRANSFIGURATION.centre));
      expect(r.grade).toBe('good');
      s = r.change;
    }
    expect(s.stage).toBe(STAGES.length - 1);
    expect(s.done).toBe(true);
  });

  it('pays the points once, on the needle, and says so', () => {
    let s = newChange();
    let points = 0;
    let says = null;
    for (let i = 0; i < 4; i++) {
      const r = release(atFocus(s, TRANSFIGURATION.centre));
      points += r.points;
      says = r.says;
      s = r.change;
    }
    expect(points).toBe(TRANSFIGURATION.points);
    expect(says).toBe(SAYS.done);
  });

  it('does nothing for a let-go too soon, tells you when it was close, and narrows each band', () => {
    const s = newChange();
    expect(release(atFocus(s, 0.3)).grade).toBe('early');
    const [lo] = bandOf(0);
    expect(release(atFocus(s, lo - 0.04)).grade).toBe('close');
    expect(release(atFocus(s, 0.3)).change.stage).toBe(0);
    for (let i = 1; i < 4; i++) expect(bandOf(i)[1] - bandOf(i)[0]).toBeLessThan(bandOf(i - 1)[1] - bandOf(i - 1)[0]);
  });

  it('slips back a stage for a change held too long', () => {
    let s = release(atFocus(newChange(), TRANSFIGURATION.centre)).change;
    expect(s.stage).toBe(1);
    let c = press(s);
    let slipped = false;
    for (let t = 0; t < 4 && !slipped; t += 0.05) ({ change: c, slipped } = stepChange(c, 0.05));
    expect(slipped).toBe(true);
    expect(c.stage).toBe(0);
    expect(c.slips).toBe(1);
    expect(c.holding).toBe(false);
  });

  it('is won by its bot', () => {
    let s = newChange();
    for (let i = 0; i < 2000 && !s.done; i++) {
      const what = changeBot(s);
      if (what === 'press') s = press(s);
      else if (what === 'release') s = release(s).change;
      s = stepChange(s, 0.02).change;
    }
    expect(s.done).toBe(true);
    expect(s.slips).toBe(0);
  });
});
