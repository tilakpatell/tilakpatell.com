import { describe, expect, it } from 'vitest';
import { MODE_WORDS, climbText, orbitShare, paintHud } from './hudNumbers';

const el = () => ({ textContent: '', hidden: false, dataset: {}, style: {}, title: '' });

describe('the flight HUD’s numbers', () => {
  it('writes the climb signed, with a true minus', () => {
    expect(climbText(12.4)).toBe('+12');
    expect(climbText(-4.2)).toBe('−4');
    expect(climbText(0.2)).toBe('0');
    expect(climbText(undefined)).toBe('0');
  });

  it('fills the way to orbit, none where there is no orbit to climb to', () => {
    expect(orbitShare(2000, 4000)).toBe(0.5);
    expect(orbitShare(9000, 4000)).toBe(1);
    expect(orbitShare(-5, 4000)).toBe(0);
    expect(orbitShare(2000, null)).toBe(0);
  });

  it('paints the heading, the climb, the tag and the gauge, hiding what isn’t so', () => {
    const n = { climb: el(), heading: el(), mode: el(), orbit: el(), orbitBar: el() };
    paintHud(n, { climb: -3, heading: 7, mode: 'hover', orbit: 4000, alt: 1000 });
    expect(n.climb.textContent).toBe('−3');
    expect(n.heading.textContent).toBe('007');
    expect(n.mode.hidden).toBe(false);
    expect(n.mode.textContent).toBe(MODE_WORDS.hover);
    expect(n.orbit.hidden).toBe(false);
    expect(n.orbitBar.style.width).toBe('25%');
    paintHud(n, { climb: 0, heading: 90, mode: 'fly', orbit: null, alt: 10 });
    expect(n.mode.hidden).toBe(true);
    expect(n.orbit.hidden).toBe(true);
  });

  it('leaves alone what the page has no element for', () => {
    expect(() => paintHud({}, { climb: 1, heading: 1, mode: 'burn', orbit: 4000 })).not.toThrow();
    expect(() => paintHud(null, {})).not.toThrow();
  });
});
