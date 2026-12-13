import { describe, expect, it } from 'vitest';
import { CITADEL_OPEN, CITADEL_TO, SLIDE_LEAST, SLIDE_MOST, WRECK_KEY, cardCorner, cracks, downCard, furrow, readWreck, slideFor } from './wreck.js';

const DRESS = { kind: 'falcon', loadout: { hull: 'stock' }, build: null, tiers: null, level: 'high' };
const nums = (d) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe('the wreck on the Doomsday page', () => {
  it('is kept for the tab under its own key, and read back made good', () => {
    expect(WRECK_KEY).toBe('tp-mv-wreck');
    expect(readWreck({ id: 'marvel', speed: 20, dress: DRESS, colour: '#ff0000', crew: ['Han', 3] })).toEqual({ id: 'marvel', speed: 20, dress: DRESS, colour: '#ff0000', crew: ['Han'] });
    expect(readWreck({ id: 'marvel', speed: 20, dress: DRESS }).colour).toMatch(/^#/);
    for (const bad of [null, 'x', {}, { id: 'marvel', speed: -1, dress: DRESS }, { id: 'marvel', speed: 20 }, { id: 'marvel', speed: 20, dress: { kind: 'tardis', loadout: {} } }, { id: '', speed: 2, dress: DRESS }])
      expect(readWreck(bad), JSON.stringify(bad)).toBe(null);
  });
  it('slides further the faster she came in, from 3.5 of the arrival’s own run to six of it', () => {
    expect(SLIDE_LEAST).toBeGreaterThanOrEqual(1);
    expect(slideFor(0)).toBe(SLIDE_LEAST);
    expect(slideFor(2.4)).toBe(SLIDE_LEAST);
    expect(slideFor(Number.NaN)).toBe(SLIDE_LEAST);
    expect(slideFor(300)).toBeCloseTo(SLIDE_MOST, 9);
    expect(slideFor(5000)).toBeCloseTo(SLIDE_MOST, 9);
    let last = SLIDE_LEAST;
    for (let v = 2.4; v <= 400; v += 7) {
      const k = slideFor(v);
      expect(k).toBeGreaterThanOrEqual(last);
      expect(k).toBeLessThanOrEqual(SLIDE_MOST);
      last = k;
    }
    expect(slideFor(12)).toBeGreaterThan(SLIDE_LEAST);
  });
  it('offers the launch always, and the walk to the Citadel only once it is open', () => {
    const shut = downCard({ citadel: false });
    expect(shut.title).toBe('Your ship is down.');
    expect(shut.acts).toEqual([{ id: 'launch', label: 'Patch it and launch' }]);
    const open = downCard({ citadel: true });
    expect(open.acts.map((a) => a.label)).toEqual(['Patch it and launch', 'Walk to the Citadel']);
    expect(open.acts[1].to).toBe(CITADEL_TO);
    // (the Citadel's first stretch stands, lane M4: its door is open)
    expect(CITADEL_OPEN).toBe(true);
    expect(downCard().acts).toHaveLength(2);
  });
  it('ploughs a furrow from where she struck to where she stopped, narrow to wide, with its embers inside it', () => {
    const hit = { x: 400, y: 300 },
      rest = { x: 640, y: 330 },
      size = 245;
    const f = furrow({ hit, rest, size, seed: 3 });
    expect(f.x).toBe(400);
    expect(f.y).toBe(300);
    expect(f.length).toBeCloseTo(Math.hypot(240, 30), 9);
    expect(f.angle).toBeCloseTo((Math.atan2(30, 240) * 180) / Math.PI, 9);
    const xs = nums(f.d).filter((_, i) => i % 2 === 0);
    const ys = nums(f.d).filter((_, i) => i % 2 === 1);
    expect(Math.min(...xs)).toBe(0);
    expect(Math.max(...xs)).toBeLessThanOrEqual(f.reach);
    expect(Math.max(...ys.map(Math.abs))).toBeLessThanOrEqual(f.wide * 1.25);
    for (const e of f.embers) {
      expect(e.x).toBeGreaterThan(0);
      expect(e.x).toBeLessThan(f.length);
      expect(Math.abs(e.y)).toBeLessThanOrEqual(f.wide);
    }
    // (the same wreck draws the same each time)
    expect(furrow({ hit, rest, size, seed: 3 })).toEqual(f);
    expect(furrow({ hit, rest, size, seed: 4 }).d).not.toBe(f.d);
  });
  it('cracks the glass about the strike and no further than its reach', () => {
    const c = cracks({ size: 200, seed: 5 });
    expect(c.lines.length).toBeGreaterThanOrEqual(13);
    expect(c.rings.length).toBeGreaterThan(5);
    for (const d of [...c.lines, ...c.rings]) {
      const n = nums(d);
      for (let i = 0; i < n.length; i += 2) expect(Math.hypot(n[i], n[i + 1])).toBeLessThanOrEqual(c.reach * 1.3);
    }
    expect(c.lines.every((d) => d.startsWith('M '))).toBe(true);
    expect(cracks({ size: 200, seed: 5 })).toEqual(c);
  });
  it('puts the card where the wreck is not', () => {
    const view = { w: 1280, h: 800 };
    expect(cardCorner({ rest: { x: 600, y: 500 }, view })).toBe('top');
    expect(cardCorner({ rest: { x: 1100, y: 120 }, view })).toBe('bottom');
    expect(cardCorner({ rest: null, view })).toBe('top');
  });
});
