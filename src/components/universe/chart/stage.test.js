import { describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address';
import { CAMERA } from './camera';
import { project, toFrame } from './projection';
import { STAGE, gridSteps, horizonAt, lightAt, northOf, stageDust, stageFrame, stageGrid, stageView } from './stage';

describe('the nav map’s stage', () => {
  it('opens through the camera, at the stage’s tilt', () => {
    expect(stageView({ focus: [1, 2, 3], range: 5000, follow: true })).toEqual({ focus: [1, 2, 3], range: 5000, yaw: 0, pitch: STAGE.pitch, follow: true, lens: 'camera' });
    expect(stageView({ pitch: 9 }).pitch).toBe(CAMERA.pitchMax);
    expect(stageView({ pitch: 0 }).pitch).toBe(0);
  });
  it('puts the focus in what the panels leave clear, a range to its side on the stage', () => {
    const frame = stageFrame({ w: 1220, h: 880 }, { top: 110, right: 340 });
    expect(frame).toMatchObject({ w: 1220, h: 880, shape: 'box', box: { x0: 0, y0: 110, x1: 880, y1: 880 } });
    expect(frame.cx).toBe(440);
    expect(frame.cy).toBeGreaterThan(110 + 385); // (under the clear part's middle: the far side has the room)
    const view = stageView({ range: 120000 });
    for (const x of [-120000, 120000]) {
      const p = project(view, [x, 0, 0]);
      expect(toFrame(frame, [p.u, p.v]).edge).toBe(false);
    }
    // (a phone's box, nothing over it: all of it)
    expect(stageFrame({ w: 358, h: 330 })).toMatchObject({ cx: 179, box: { x0: 0, y0: 0, x1: 358, y1: 330 } });
    expect(stageFrame({ w: 10, h: 10 }, { top: 50, right: 50 }).r).toBeGreaterThan(0);
  });
  it('holds a pinned mark in the clear part, not under a panel', () => {
    const frame = stageFrame({ w: 1220, h: 880 }, { top: 110, right: 340 });
    const far = project(stageView({ range: 5000 }), [9e6, 0, 0]);
    const at = toFrame(frame, [far.u, far.v], { pin: true });
    expect(at.edge).toBe(true);
    expect(at.x).toBe(frame.box.x1 - frame.pad);
    expect(toFrame(frame, [0, 0])).toEqual({ x: frame.cx, y: frame.cy, edge: false });
  });
  it('lights the plane fully round the focus and not at all past what’s charted: no rim, a fade', () => {
    expect(lightAt(0)).toBe(1);
    expect(lightAt(STAGE.near)).toBe(1);
    expect(lightAt(STAGE.far)).toBe(0);
    expect(STAGE.far).toBe(CAMERA.show);
    let was = 1;
    for (let d = STAGE.near; d <= STAGE.far; d += 0.1) {
      expect(lightAt(d)).toBeLessThanOrEqual(was);
      was = lightAt(d);
    }
  });
  it('reads by squares that are sectors, parts of one close in and many far out, a finer grid under them', () => {
    expect(gridSteps(120000)).toMatchObject({ coarse: SECTOR, fine: SECTOR / 10, fineAlpha: 1, sectors: 0.1 });
    expect(gridSteps(300)).toMatchObject({ coarse: SECTOR / 100, fine: SECTOR / 1000, sectors: 0.001 });
    expect(gridSteps(1000000)).toMatchObject({ coarse: SECTOR * 5, fine: SECTOR, sectors: 1 });
    expect(gridSteps(3000000).coarse).toBe(SECTOR * 25);
    let last = Infinity;
    for (const range of [48000000, 12000000, 3000000, 1200000, 500000, 250000, 120000, 60000, 20000, 9000, 2000, 300]) {
      const g = gridSteps(range);
      expect((STAGE.span * range) / g.coarse).toBeLessThanOrEqual(STAGE.squares);
      expect(g.coarse).toBeLessThanOrEqual(last); // (closing in never coarsens it)
      expect(g.fineAlpha).toBeGreaterThanOrEqual(0);
      expect(g.fineAlpha).toBeLessThanOrEqual(1);
      expect([g.coarse / SECTOR, (g.fine ?? g.coarse) / SECTOR]).toContain(g.sectors);
      last = g.coarse;
    }
    // (the finer grid comes in as the chart closes on a square, and is the one read by once it's well lit)
    expect(gridSteps(200000).fineAlpha).toBeLessThan(gridSteps(150000).fineAlpha);
    expect(gridSteps(200000, 800).fineAlpha).toBeGreaterThan(gridSteps(200000, 400).fineAlpha); // (a bigger stage has the room for it sooner)
    expect(gridSteps(2900000)).toMatchObject({ fineAlpha: 1, sectors: 5 });
  });
  it('lays the sectors’ edges on the plane, bright by the focus and fading with the distance, the focus’s sector lit', () => {
    const frame = stageFrame({ w: 1000, h: 700 });
    const view = stageView({ focus: [20000, 0, -10000], range: 150000 });
    const { coarse, lines, cells } = stageGrid(view, frame);
    expect(coarse).toBe(SECTOR);
    expect(lines.length).toBeGreaterThan(20);
    for (const l of lines) {
      expect(l.alpha).toBeGreaterThan(0);
      expect(l.alpha).toBeLessThanOrEqual(1);
      expect([l.x0, l.y0, l.x1, l.y1].every(Number.isFinite)).toBe(true);
      expect([0, 2]).toContain(l.weight); // (a sector's edge, or the finer grid's)
      // (no stroke for a part wholly off the page)
      expect(Math.max(l.x0, l.x1) >= 0 && Math.min(l.x0, l.x1) <= frame.w && Math.max(l.y0, l.y1) >= 0 && Math.min(l.y0, l.y1) <= frame.h).toBe(true);
    }
    expect(lines.some((l) => l.weight === 2 && l.alpha === 1)).toBe(true);
    // (tipped over, the plane is seen running off, fainter: not cut at a rim)
    const tipped = stageGrid(stageView({ focus: [20000, 0, -10000], range: 150000, pitch: CAMERA.pitchMax }), frame).lines;
    expect(tipped.some((l) => l.weight === 2 && l.alpha < 0.5)).toBe(true);
    // the focus's sector is lit and named, first; its corners are a sector's
    expect(cells[0]).toMatchObject({ at: [0, 0, 0], here: true, key: 'E:0,0' });
    expect(cells.filter((c) => c.here)).toHaveLength(1);
    // (from further out it alone is named: the chart is never a crowd of numbers)
    expect(stageGrid(stageView({ focus: [20000, 0, -10000], range: 300000 }), frame).cells.map((c) => c.key)).toEqual(['E:0,0']);
    const corner = project(view, [-SECTOR / 2, 0, -SECTOR / 2]);
    const { x, y } = toFrame(frame, [corner.u, corner.v]);
    expect(cells[0].corners[0][0]).toBeCloseTo(x, 9);
    expect(cells[0].corners[0][1]).toBeCloseTo(y, 9);
  });
  it('names the sectors round the focus’s only close in, and none from far out', () => {
    const frame = stageFrame({ w: 1000, h: 700 });
    const close = stageGrid(stageView({ focus: [58000, 0, 0], range: 60000 }), frame);
    expect(close.cells[0].here).toBe(true);
    expect(close.cells.length).toBeGreaterThan(1);
    expect(close.cells.length).toBeLessThanOrEqual(9);
    expect(new Set(close.cells.map((c) => c.key)).size).toBe(close.cells.length);
    const inside = stageGrid(stageView({ focus: [58000, 0, 0], range: 9000 }), frame);
    expect(inside.coarse).toBe(SECTOR / 10);
    expect(inside.lines.some((l) => l.weight === 2)).toBe(true); // (the sector's edge at x = 60,000)
    expect(inside.lines.some((l) => l.weight === 1)).toBe(true);
    const wide = stageGrid(stageView({ range: 3000000 }), frame);
    expect(wide.cells).toEqual([]);
    expect(wide.lines.length).toBeGreaterThan(0);
  });
  it('says where the horizon is and which way is north', () => {
    const frame = stageFrame({ w: 1000, h: 700 });
    expect(horizonAt(stageView({ pitch: 0 }), frame)).toBeNull();
    expect(horizonAt(stageView({}), frame)).toBeLessThan(0); // (above the stage at the tilt it opens at)
    expect(horizonAt(stageView({ pitch: CAMERA.pitchMax }), frame)).toBeGreaterThan(0); // (in sight, tipped right over)
    expect(northOf(stageView({}))).toEqual([0, -1]);
    const [x, y] = northOf(stageView({ yaw: Math.PI / 2 }));
    expect(x).toBeCloseTo(1, 12);
    expect(y).toBeCloseTo(0, 12);
  });
  it('strews stars through space round the plane: fixed in the world, the same every time, thinning with the light', () => {
    const frame = stageFrame({ w: 1000, h: 700 });
    const view = stageView({ focus: [20000, 0, -10000], range: 150000 });
    const dust = stageDust(view, frame);
    expect(dust.length).toBeGreaterThan(150);
    expect(dust.length).toBeLessThan(6000);
    expect(stageDust(view, frame)).toEqual(dust);
    for (const d of dust) {
      expect(d.x >= 0 && d.x <= frame.w && d.y >= 0 && d.y <= frame.h).toBe(true);
      expect(d.alpha).toBeGreaterThan(0);
      expect(d.alpha).toBeLessThanOrEqual(1);
      expect(d.r).toBeGreaterThan(0);
      expect(d.r).toBeLessThan(3); // (points, never a place's light)
    }
    // (fixed in the world: the chart moved a little, most are the same stars, moved with it)
    const moved = stageDust({ ...view, focus: [20000 + 1500, 0, -10000] }, frame);
    const shift = dust[0].x - moved.find((d) => Math.abs(d.y - dust[0].y) < 0.01 && Math.abs(d.r - dust[0].r) < 0.05)?.x;
    expect(shift).toBeGreaterThan(0);
    expect(shift).toBeLessThan(20);
    // every zoom has them, from a system to everything
    for (const range of [300, 4000, 60000, 1200000, 3000000, 48000000]) {
      const n = stageDust(stageView({ range }), frame).length;
      expect(n).toBeGreaterThan(100);
      expect(n).toBeLessThan(6000);
    }
  });
});
