import { describe, expect, it } from 'vitest';
import { BRACKET, MARKERS, MARKER_HINT, MARKER_LABEL, TICK, markOf, markersNow, nextMarkers, setMarkersNow, sunName } from './finding';

describe('the three modes', () => {
  it('are Route first, then All, then Off, and one key steps round them', () => {
    expect(MARKERS).toEqual(['route', 'all', 'off']);
    expect(nextMarkers('route')).toBe('all');
    expect(nextMarkers('all')).toBe('off');
    expect(nextMarkers('off')).toBe('route');
    // (a setting nothing knows steps as the default does)
    expect(nextMarkers('loud')).toBe('all');
    for (const m of MARKERS) {
      expect(MARKER_LABEL[m]).toBeTruthy();
      expect(MARKER_HINT[m]).toBeTruthy();
    }
  });
});

describe('the mode the places read', () => {
  it('is the route until the page says otherwise, what it last said after, and never a mode nothing knows', () => {
    expect(markersNow()).toBe('route');
    setMarkersNow('all');
    expect(markersNow()).toBe('all');
    setMarkersNow('off');
    expect(markersNow()).toBe('off');
    setMarkersNow('loud');
    expect(markersNow()).toBe('route');
  });
});

describe('who gets a bracket', () => {
  it('is only the place on the route by default, every named place on All, none on Off', () => {
    expect(markOf({ mode: 'route', route: true, across: 1 }).bracket).toBe(1);
    expect(markOf({ mode: 'route', route: false, across: 1 }).bracket).toBe(0);
    expect(markOf({ mode: 'all', route: false, across: 1 }).bracket).toBe(1);
    expect(markOf({ mode: 'off', route: true, across: 1 }).bracket).toBe(0);
    expect(markOf({ mode: 'off', route: true, across: 0.1 }).tick).toBe(false);
    expect(markOf().bracket).toBe(0);
  });

  it('is whole while the body is under 24 pixels, fades as it passes, and is gone once the body is plain', () => {
    expect(BRACKET.whole).toBe(24);
    expect(markOf({ route: true, across: 24 }).bracket).toBe(1);
    expect(markOf({ route: true, across: BRACKET.gone }).bracket).toBe(0);
    expect(markOf({ route: true, across: 400 }).bracket).toBe(0);
    let last = 1;
    for (let px = 0; px <= 60; px += 0.5) {
      const b = markOf({ route: true, across: px }).bracket;
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(last);
      last = b;
    }
  });

  it('stands clear of the body and never tighter than its least', () => {
    expect(markOf({ route: true, across: 0 }).size).toBe(BRACKET.least);
    expect(markOf({ route: true, across: 3 }).size).toBe(BRACKET.least);
    expect(markOf({ route: true, across: 20 }).size).toBe(20 + 2 * BRACKET.pad);
    for (let px = 0; px < 40; px += 1) expect(markOf({ mode: 'all', across: px }).size).toBeGreaterThanOrEqual(px + 2 * BRACKET.pad - 1e-9);
  });

  it('does not fade where the caller cannot say how big the body is', () => {
    expect(markOf({ route: true }).bracket).toBe(1);
    expect(markOf({ route: true, across: NaN }).bracket).toBe(1);
    expect(markOf({ route: true }).tick).toBe(false);
  });
});

describe('the tick', () => {
  it('is three pixels, at a target too small and too faint to see', () => {
    expect(TICK.px).toBe(3);
    expect(markOf({ route: true, across: 0.01 }).tick).toBe(true);
    expect(markOf({ route: true, across: 0.01, peak: 0.04 }).tick).toBe(true);
  });

  it('is not drawn over a point of light that can be seen, nor a disc', () => {
    expect(markOf({ route: true, across: 0.01, peak: TICK.faint }).tick).toBe(false);
    expect(markOf({ route: true, across: 0.01, peak: 3 }).tick).toBe(false);
    expect(markOf({ route: true, across: TICK.under }).tick).toBe(false);
    expect(markOf({ route: true, across: 12 }).tick).toBe(false);
  });

  it('is the target’s alone: on All a place off the route gets a bracket and no tick', () => {
    const m = markOf({ mode: 'all', route: false, across: 0.01 });
    expect(m.bracket).toBe(1);
    expect(m.tick).toBe(false);
  });
});

describe('a sun’s name', () => {
  it('lists the worlds that go round it', () => {
    expect(sunName('Vesper', ['Middle-earth'])).toBe('Vesper · Middle-earth');
    expect(sunName('Ember', ['Earth-616', 'Viltrum'])).toBe('Ember · Earth-616, Viltrum');
    expect(sunName('Lantern', [])).toBe('Lantern');
    expect(sunName('Lantern')).toBe('Lantern');
  });
});
