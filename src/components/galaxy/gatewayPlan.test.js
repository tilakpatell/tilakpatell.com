import { describe, expect, it } from 'vitest';
import { BACK_TIER, COLLIMATOR, EMITTER, GAP, MOUTH, NACELLE, RING, SHELVES, TERRACES, THROUGH, TOWER, WALLS, alongOutline, inGap, mouthLight, nacelleAt, outlineLength, podOutline, ringOutline, shellOf, spotsOf } from './gatewayPlan';
import { byId } from '../universe/universes';

const TAU = Math.PI * 2;
// the shoelace sum: positive is anticlockwise
const area = (s) => s.reduce((sum, p, i) => sum + p[0] * s[(i + 1) % s.length][1] - s[(i + 1) % s.length][0] * p[1], 0) / 2;

describe('the hyperspace gate’s frame', () => {
  it('stays outside the mouth and inside where the ship is taken through', () => {
    const [least, most] = shellOf();
    expect(least).toBeGreaterThan(MOUTH);
    expect(most).toBeLessThan(THROUGH);
    // (and reaches as far as its furthest part: a nacelle's nozzle)
    expect(most).toBeGreaterThan(nacelleAt() + NACELLE.radius);
  });

  it('is taken through where the place says', () => {
    expect(THROUGH).toBe(byId('starwars').reach);
  });

  it('draws the ring’s section closed round its own band, anticlockwise', () => {
    const s = ringOutline();
    const xs = s.map((p) => p[0]);
    const ys = s.map((p) => p[1]);
    expect(Math.min(...xs)).toBeCloseTo(RING.inner);
    expect(Math.max(...xs)).toBeCloseTo(RING.outer);
    expect(Math.max(...ys)).toBeCloseTo(TERRACES[0].y);
    expect(Math.min(...ys)).toBeCloseTo(-BACK_TIER.y);
    expect(area(s)).toBeGreaterThan(0);
    // no edge of no length (a band needs two ends)
    s.forEach((p, i) => expect(Math.hypot(p[0] - s[(i + 1) % s.length][0], p[1] - s[(i + 1) % s.length][1])).toBeGreaterThan(1e-4));
  });

  it('steps the front down toward the mouth, terrace by terrace', () => {
    for (let i = 1; i < TERRACES.length; i++) {
      expect(TERRACES[i].y).toBeLessThan(TERRACES[i - 1].y);
      expect(TERRACES[i].out).toBeLessThan(TERRACES[i - 1].in);
    }
    for (const t of TERRACES) expect(t.out).toBeGreaterThan(t.in);
    expect(TERRACES.at(-1).in).toBeGreaterThan(RING.inner);
    expect(TERRACES[0].out).toBeLessThan(RING.outer);
  });

  it('gives machinery shelves that lie on the section’s own flats', () => {
    const s = ringOutline();
    for (const [from, to, y, side] of SHELVES) {
      expect(to).toBeGreaterThan(from);
      // a flat of the outline at that height spans the shelf
      const flat = s.some((p, i) => {
        const q = s[(i + 1) % s.length];
        const [lo, hi] = [Math.min(p[0], q[0]), Math.max(p[0], q[0])];
        return Math.abs(p[1] - side * y) < 1e-9 && Math.abs(q[1] - side * y) < 1e-9 && lo <= from + 1e-9 && hi >= to - 1e-9;
      });
      expect(flat).toBe(true);
    }
    expect(SHELVES.filter((x) => x[3] === 1)).toHaveLength(TERRACES.length);
  });

  it('cuts the trench into the outer wall, a stretch of wall either side of it', () => {
    expect(RING.trench.deep).toBeLessThan((RING.outer - RING.inner) / 2);
    expect(WALLS).toHaveLength(2);
    for (const [from, to] of WALLS) expect(to - from).toBeGreaterThan(0.05);
    expect(WALLS[0][1]).toBeLessThan(WALLS[1][0]);
    expect(WALLS[0][0]).toBeGreaterThan(-RING.back);
    expect(WALLS[1][1]).toBeLessThanOrEqual(RING.rim);
  });

  it('is deep as well as wide: a ring, not a plate', () => {
    const ys = ringOutline().map((p) => p[1]);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan((RING.outer - RING.inner) * 0.7);
  });

  it('slopes the throat in from the last terrace to the inner face', () => {
    const s = ringOutline();
    expect(s.at(-1)).toEqual([RING.inner, RING.lip]);
    expect(s.at(-2)).toEqual([TERRACES.at(-1).in, TERRACES.at(-1).y]);
    expect(s[0]).toEqual([RING.inner, -RING.aft]);
  });

  it('stands the projectors on the inner terrace, one of them never raised', () => {
    expect(EMITTER.radius).toBeGreaterThan(TERRACES[1].in);
    expect(EMITTER.radius).toBeLessThan(TERRACES[1].out);
    expect(spotsOf(EMITTER.count, EMITTER.phase).filter(inGap)).toHaveLength(1);
  });

  it('leaves one stretch unfinished, and knows which', () => {
    expect(GAP.to).toBeGreaterThan(GAP.from);
    expect(GAP.to - GAP.from).toBeLessThan(TAU / 5);
    expect(inGap((GAP.from + GAP.to) / 2)).toBe(true);
    expect(inGap((GAP.from + GAP.to) / 2 + TAU)).toBe(true);
    expect(inGap((GAP.from + GAP.to) / 2 - TAU)).toBe(true);
    expect(inGap(GAP.from - 0.01)).toBe(false);
    expect(inGap(GAP.to + 0.01)).toBe(false);
    // the tower stands on finished ring
    expect(inGap(TOWER.at)).toBe(false);
  });

  it('slings the nacelles outside the rim, one of them never hung', () => {
    expect(nacelleAt() - NACELLE.radius).toBeGreaterThan(RING.outer);
    const spots = spotsOf(NACELLE.count);
    expect(spots.filter(inGap)).toHaveLength(1);
    // none where the tower is
    for (const a of spots) expect(Math.abs(a - TOWER.at)).toBeGreaterThan(0.3);
  });

  it('draws a nacelle from its nose back to its nozzle, on its axis at both ends', () => {
    const p = podOutline();
    expect(p[0]).toEqual([0, NACELLE.long / 2]);
    expect(p.at(-1)[0]).toBe(0);
    for (let i = 1; i < p.length; i++) expect(p[i][1]).toBeLessThanOrEqual(p[i - 1][1] + NACELLE.long); // (it may turn back in at the nozzle's cup)
    expect(Math.max(...p.map((q) => q[0]))).toBeCloseTo(NACELLE.flare);
    expect(Math.min(...p.map((q) => q[1]))).toBeCloseTo(-NACELLE.long / 2);
  });

  it('turns the collimator between the mouth and the ring, touching neither', () => {
    expect(COLLIMATOR.radius + COLLIMATOR.wide / 2).toBeLessThan(RING.inner);
    expect(COLLIMATOR.radius - COLLIMATOR.wide / 2 - COLLIMATOR.long).toBeGreaterThan(MOUTH);
    expect(COLLIMATOR.turn).not.toBe(0);
  });

  it('builds the tower up off the face, each block higher than the last, the bridge widest', () => {
    const offs = TOWER.blocks.map((b) => b.off);
    for (let i = 1; i < offs.length; i++) expect(offs[i]).toBeGreaterThan(offs[i - 1]);
    const bridge = TOWER.blocks.at(-1);
    const neck = TOWER.blocks.at(-2);
    expect(bridge.size[2]).toBeGreaterThan(neck.size[2]);
    expect(TOWER.globe.apart).toBeLessThan(bridge.size[2] / 2);
    expect(TOWER.radius).toBeGreaterThan(TERRACES[0].in);
    expect(TOWER.radius).toBeLessThan(TERRACES[0].out);
  });

  it('lights a face by how near the mouth it stands and how far it is turned to it', () => {
    // the inner face, square on to the ball, takes the most
    const inner = mouthLight([RING.inner, 0], [-1, 0]);
    expect(inner).toBeGreaterThan(0.5);
    expect(inner).toBeLessThanOrEqual(1);
    // each terrace takes less than the one inside it, and its riser more than its flat
    const flats = TERRACES.map((t) => mouthLight([(t.in + t.out) / 2, t.y], [0, 1]));
    for (let i = 1; i < flats.length; i++) expect(flats[i]).toBeGreaterThan(flats[i - 1]);
    expect(flats[0]).toBeGreaterThan(0);
    expect(mouthLight([TERRACES[1].in, 0.07], [-1, 0])).toBeGreaterThan(flats[1]);
    // the back is lit as the front is (the mouth is a ball), and the rim's outside not at all
    expect(mouthLight([1, -RING.back], [0, -1])).toBeCloseTo(mouthLight([1, RING.back], [0, 1]));
    expect(mouthLight([RING.outer, 0], [1, 0])).toBe(0);
  });

  it('measures along the outline, round to where it began', () => {
    const s = ringOutline();
    const all = outlineLength(s);
    expect(all).toBeGreaterThan(2 * (RING.outer - RING.inner));
    expect(alongOutline(s, s[0])).toBeCloseTo(0);
    expect(alongOutline(s, s[1])).toBeCloseTo(Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]));
    // a point off the outline goes to the nearest of it: above a terrace, that terrace
    const t = TERRACES[1];
    const on = alongOutline(s, [(t.in + t.out) / 2, t.y]);
    expect(alongOutline(s, [(t.in + t.out) / 2, t.y + 0.01])).toBeCloseTo(on);
    expect(on).toBeGreaterThan(0);
    expect(on).toBeLessThan(all);
  });

  it('spaces things evenly round a ring', () => {
    const a = spotsOf(4, 0.5);
    expect(a).toHaveLength(4);
    expect(a[0]).toBeCloseTo(0.5);
    expect(a[1] - a[0]).toBeCloseTo(Math.PI / 2);
    expect(spotsOf(0)).toEqual([]);
  });
});
