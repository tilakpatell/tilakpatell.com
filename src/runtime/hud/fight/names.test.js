// Names at places (the design, §3.2, §4.1; the brief 7800633965): navigation while it is calm, at the place when it
// is in the frame and at the frame's edge on its bearing when it is not, few and never overlapping. No browser.
import { describe, expect, it } from 'vitest';
import { NAMES, namesOf } from './names.js';

const view = { w: 1920, h: 1080, safe: { top: 0, right: 0, bottom: 0, left: 0 } };
const sight = [960, 540];
const row = (id, at, more = {}) => ({
  id,
  name: id,
  at,
  bearing: null,
  picked: false,
  docks: false,
  range: 100,
  ...more,
});

describe('names at places', () => {
  it('has its numbers: one tag within 80 units of the sight, six at once, set in 24 units from the edge', () => {
    expect(NAMES).toEqual({ near: 80, most: 6, inset: 24, mark: 4 });
  });

  it('shows none in a fight and above', () => {
    for (const state of ['fight', 'critical', 'down'])
      expect(namesOf([row('a', [300, 300])], { view, sight, state })).toEqual([]);
    expect(namesOf([row('a', [300, 300])], { view, sight, state: 'calm' }).length).toBe(1);
    expect(namesOf([row('a', [300, 300])], { view, sight, state: 'alert' }).length).toBe(1);
  });

  it('puts a name in the frame at its place, beside a small mark', () => {
    const [n] = namesOf([row('Relay', [300, 400])], { view, sight, state: 'calm' });
    expect(n).toMatchObject({ id: 'Relay', at: [300, 400], edge: false });
    expect(n.mark.length).toBeGreaterThan(0);
    expect(n.text[0]).toBeGreaterThan(300);
  });

  it('puts a name out of the frame at the frame’s edge on its bearing, set in from the safe area', () => {
    const safe = { top: 10, right: 30, bottom: 10, left: 0 };
    const [right] = namesOf([row('East', null, { bearing: 90 })], { view: { ...view, safe }, sight, state: 'calm' });
    expect(right.edge).toBe(true);
    expect(right.at[0]).toBe(1920 - 30 - 24);
    expect(right.at[1]).toBeCloseTo(540, 6);
    const [up] = namesOf([row('North', null, { bearing: 0 })], { view: { ...view, safe }, sight, state: 'calm' });
    expect(up.at).toEqual([(24 + 1920 - 30 - 24) / 2, 10 + 24]); // (the safe area's middle, not the screen's)
    // (its name stands inside the frame, toward the middle)
    expect(right.text[0]).toBeLessThan(right.at[0]);
  });

  it('lets only the picked one stand within 80 units of the sight', () => {
    const list = [row('near', [1000, 560]), row('picked', [930, 520], { picked: true }), row('far', [300, 300])];
    const ids = namesOf(list, { view, sight, state: 'calm', u: 1 }).map((n) => n.id);
    expect(ids).toContain('picked');
    expect(ids).not.toContain('near');
    expect(ids).toContain('far');
  });

  it('stands at most six at once: the picked first, then the nearest', () => {
    const list = Array.from({ length: 10 }, (_, i) => row(`n${i}`, [100 + i * 170, 200], { range: 100 - i }));
    list[0].picked = true;
    const ids = namesOf(list, { view, sight, state: 'calm' }).map((n) => n.id);
    expect(ids.length).toBe(6);
    expect(ids[0]).toBe('n0');
    expect(ids.slice(1)).toEqual(['n9', 'n8', 'n7', 'n6', 'n5']);
  });

  it('lets the lesser of two overlapping names yield', () => {
    const list = [row('Big station', [400, 300], { range: 50 }), row('Small', [410, 302], { range: 500 })];
    expect(namesOf(list, { view, sight, state: 'calm' }).map((n) => n.id)).toEqual(['Big station']);
  });

  it('marks a place that docks apart from one that does not, by shape', () => {
    const [a] = namesOf([row('a', [300, 300])], { view, sight, state: 'calm' });
    const [b] = namesOf([row('b', [300, 300], { docks: true })], { view, sight, state: 'calm' });
    expect(JSON.stringify(a.mark)).not.toBe(JSON.stringify(b.mark));
  });

  it('grows with the HUD’s scale', () => {
    const big = { ...view, w: 3840, h: 2160 };
    const [n] = namesOf([row('North', null, { bearing: 0 })], { view: big, sight: [1920, 1080], state: 'calm', u: 2 });
    expect(n.at[1]).toBe(48);
  });
});
