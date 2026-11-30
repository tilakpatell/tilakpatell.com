import { describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address';
import { CAMERA } from './camera';
import { project, toFrame } from './projection';
import { STAGE, discOf, gridStep, stageFrame, stageGrid, stageRings, stageView } from './stage';

const inFrame = (f, [x, y]) => x >= 0 && x <= f.w && y >= 0 && y <= f.h;

describe('the nav map’s stage', () => {
  it('opens through the camera, at the stage’s tilt', () => {
    expect(stageView({ focus: [1, 2, 3], range: 5000, follow: true })).toEqual({ focus: [1, 2, 3], range: 5000, yaw: 0, pitch: STAGE.pitch, follow: true, lens: 'camera' });
    expect(stageView({ pitch: 9 }).pitch).toBe(CAMERA.pitchMax);
    expect(stageView({ pitch: 0 }).pitch).toBe(0);
  });
  it('fits the disc to what the panels leave clear', () => {
    const frame = stageFrame({ w: 1220, h: 880 }, { top: 110, right: 340 });
    expect(frame).toMatchObject({ w: 1220, h: 880, shape: 'box', box: { x0: 0, y0: 110, x1: 880, y1: 880 } });
    expect(frame.cx).toBe(440);
    const view = stageView({ range: 120000 });
    for (const p of discOf(view, frame, view.range)) {
      expect(p[0]).toBeGreaterThanOrEqual(frame.box.x0);
      expect(p[0]).toBeLessThanOrEqual(frame.box.x1);
      expect(p[1]).toBeGreaterThanOrEqual(frame.box.y0);
      expect(p[1]).toBeLessThanOrEqual(frame.box.y1);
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
  it('draws the grid a sector square close to the neighbourhood, finer in and coarser out', () => {
    expect(gridStep(120000)).toEqual({ step: SECTOR, sectors: 1 });
    expect(gridStep(3000).step).toBe(SECTOR / 100);
    expect(gridStep(300).step).toBe(SECTOR / 1000);
    expect(gridStep(3000000).step).toBe(SECTOR * 5);
    for (const range of [300, 2000, 9000, 60000, 250000, 1200000, 3000000]) expect((2 * STAGE.light * range) / gridStep(range).step).toBeLessThanOrEqual(STAGE.lines);
  });
  it('lays the sectors’ edges on the plane, bright by the focus and gone by the dark', () => {
    const frame = stageFrame({ w: 1000, h: 700 });
    const view = stageView({ focus: [20000, 0, -10000], range: 150000 });
    const { step, lines, cells } = stageGrid(view, frame);
    expect(step).toBe(SECTOR);
    expect(lines.length).toBeGreaterThan(20);
    for (const l of lines) {
      expect(l.alpha).toBeGreaterThan(0);
      expect(l.alpha).toBeLessThanOrEqual(1);
      expect([l.x0, l.y0, l.x1, l.y1].every(Number.isFinite)).toBe(true);
      expect(l.major).toBe(true); // (at a sector a square, every line is a sector's edge)
    }
    // the focus's sector is among the named, and first; its corners are a sector's
    expect(cells[0]).toMatchObject({ at: [0, 0, 0], here: true, key: 'E:0,0' });
    expect(cells.filter((c) => c.here)).toHaveLength(1);
    expect(new Set(cells.map((c) => c.key)).size).toBe(cells.length);
    const corner = project(view, [-SECTOR / 2, 0, -SECTOR / 2]);
    const { x, y } = toFrame(frame, [corner.u, corner.v]);
    expect(cells[0].corners[0][0]).toBeCloseTo(x, 9);
    expect(cells[0].corners[0][1]).toBeCloseTo(y, 9);
    expect(cells.length).toBeLessThanOrEqual(STAGE.cells);
  });
  it('marks a sector’s edges among the finer lines, and names no sector too small to read', () => {
    const frame = stageFrame({ w: 1000, h: 700 });
    const close = stageGrid(stageView({ focus: [58000, 0, 0], range: 9000 }), frame);
    expect(close.step).toBe(SECTOR / 10);
    expect(close.lines.some((l) => l.major)).toBe(true); // (the edge at x = 60,000)
    expect(close.lines.some((l) => !l.major)).toBe(true);
    const wide = stageGrid(stageView({ range: 3000000 }), frame);
    expect(wide.cells).toEqual([]);
    expect(wide.lines.length).toBeGreaterThan(0);
  });
  it('rings the focus in round ship-lengths, the rim ticked and its north said', () => {
    const frame = stageFrame({ w: 1000, h: 700 });
    const view = stageView({ range: 120000 });
    const rings = stageRings(view, frame, { unit: 0.26 });
    const rim = rings.at(-1);
    expect(rim).toMatchObject({ r: 120000, rim: true });
    expect(rim.ticks).toHaveLength(72);
    expect(rim.ticks.filter((t) => t[4])).toHaveLength(12);
    expect(rim.north[1]).toBeLessThan(frame.cy); // (north is up the page before a turn)
    for (const ring of rings.slice(0, -1)) {
      expect(ring.ticks).toBeUndefined();
      const lengths = ring.r / 0.26;
      expect([1, 2, 5]).toContain(Math.round(lengths / 10 ** Math.floor(Math.log10(lengths) + 1e-9)));
      expect(ring.label[1]).toBeGreaterThan(frame.cy); // (written at its foot)
      expect(ring.points.every((p) => inFrame(frame, p))).toBe(true);
    }
    // turned a quarter, north is to the side
    const turned = stageRings(stageView({ range: 120000, yaw: Math.PI / 2 }), frame).at(-1);
    expect(Math.abs(turned.north[0] - frame.cx)).toBeGreaterThan(100);
  });
});
