import { describe, expect, it } from 'vitest';
import { SHIP_RING, clearOf, glyphsOf, nameText, shipReach } from './clear';
import { HULL_REACH } from './shipShapes';

// (NavChart.jsx's measure with no canvas: its letters, and its padding)
const measure = (t) => t.length * 6.3 + 10;
const H = 18;
const planet = (tags, more = {}) => ({ id: 'E:1,0:0:3', mark: { id: 'E:1,0:0:3', kind: 'world', name: 'Resere', tags, generated: true }, x: 400, y: 300, dx: 9, dy: -9, side: 'right', under: false, ...more });

describe('what the stage’s writing keeps clear of', () => {
  it('says a planet’s name with its traits’ glyphs, and a bare one without', () => {
    expect(glyphsOf({ tags: ['rare', 'ruins'] })).toBe('◆⌂');
    expect(glyphsOf({ tags: [] })).toBe('');
    expect(glyphsOf({})).toBe('');
    expect(nameText({ name: 'Resere', tags: ['rare', 'ruins'] })).toBe('Resere ◆⌂');
    expect(nameText({ name: 'Thiale', tags: [] })).toBe('Thiale');
    expect(nameText({})).toBe('');
  });
  // (the merge of 5d86ba82b kept a name's box measured with its glyphs, a4f3dccd8's, and nothing pinned it: a
  // sector's name on the plane could lie under “Resere ◆⌂”'s glyphs by Ledex)
  it('boxes each name drawn as wide as it shows, its glyphs and all', () => {
    const [bare] = clearOf([planet([])], null, { measure, height: H });
    const [tagged] = clearOf([planet(['rare', 'ruins'])], null, { measure, height: H });
    expect(bare).toEqual({ x0: 409, y0: 291, x1: 409 + measure('Resere'), y1: 309 });
    expect(tagged).toEqual({ x0: 409, y0: 291, x1: 409 + measure('Resere ◆⌂'), y1: 309 });
    expect(tagged.x1).toBeGreaterThan(bare.x1);
  });
  it('boxes no name that isn’t drawn: none, thinned or under another', () => {
    expect(clearOf([planet([], { side: null }), planet([], { under: true }), planet([], { mark: { id: 'chart:sun', kind: 'sun', name: '' } })], null, { measure, height: H })).toEqual([]);
  });
  it('boxes the ship as far each way as its ring, or its hull where that’s longer', () => {
    expect(SHIP_RING).toBe(30);
    expect(shipReach(1)).toBe(30);
    expect(shipReach(1.05)).toBe(30);
    expect(shipReach(1.7)).toBeCloseTo(HULL_REACH * 1.7, 9); // (the system level's: its hull past its ring)
    expect(shipReach(1.7)).toBeGreaterThan(30);
    const boxes = clearOf([planet([])], { x: 610, y: 440, r: 30 }, { measure, height: H });
    expect(boxes.at(-1)).toEqual({ x0: 580, y0: 410, x1: 640, y1: 470 });
    expect(boxes).toHaveLength(2);
  });
  it('boxes a name as wide as its class sets it, where the chart says how wide that is', () => {
    const width = (mark, p) => (mark.generated ? 40 : 90) + (p.edge ? 15 : 0);
    const [gen] = clearOf([planet(['rare'])], null, { measure, width, height: H });
    expect(gen).toEqual({ x0: 409, y0: 291, x1: 449, y1: 309 });
    const [edge] = clearOf([planet([], { edge: true, mark: { id: 'chart:home', kind: 'region', name: 'Home system' } })], null, { measure, width, height: H });
    expect(edge.x1 - edge.x0).toBe(105);
  });
});
