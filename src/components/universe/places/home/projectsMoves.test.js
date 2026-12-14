import { describe, expect, it } from 'vitest';
import { projects } from '../../../../data/projects';
import { buildLayout } from '../../../../lib/rooms/layout';
import { homeInteriorOf, homeThingsOf } from '../homePlan';
import { lampNow, lampsOf, lightProblems } from '../homeLights';
import station, { SET } from './projects';
import { ARM, BELT, CRANE, armAt, armTip, beltAt, craneAt, pressAt, printAt, targetAt } from './projectsMoves';

const plan = homeInteriorOf('projects');
const layout = buildLayout(plan);
const things = homeThingsOf('projects', plan);
const hall = layout.rooms.get('hall').box;

describe('the foundry’s plan', () => {
  it('is a hall at least twice the old workshop’s floor, no deeper than it was, with two to four wings', () => {
    const { w, d } = station.hall;
    expect(w * d).toBeGreaterThanOrEqual(2 * 24 * 20);
    // (the walk from the ship to the screen is down the hall’s depth: no longer than it was)
    expect(d).toBeLessThanOrEqual(20);
    const wings = [...layout.rooms.keys()].filter((id) => !['bay', 'lobby', 'hall', 'screen'].includes(id));
    expect(wings.length).toBeGreaterThanOrEqual(2);
    expect(wings.length).toBeLessThanOrEqual(4);
  });

  it('keeps the way from the lobby’s door to the screen’s straight and clear', () => {
    for (const s of things.solids.filter((x) => x.room === 'hall')) {
      const [x0, x1] = s.box ? [s.box.x0, s.box.x1] : [s.circle.x - s.circle.r, s.circle.x + s.circle.r];
      expect(x0 > 2 || x1 < -2, JSON.stringify(s)).toBe(true);
    }
  });

  it('gives every project a bench of its own, each with a different model on it, the Game Boy the arcade’s console', () => {
    const benches = things.spots.filter((s) => /^(project|other)\d+$/.test(s.slot));
    expect(benches).toHaveLength(projects.length - 1);
    const desks = things.props.filter((p) => p.piece === 'projects/desk' && p.room === 'hall');
    const on = desks.map((d) => things.props.find((p) => p.y > 0.5 && Math.hypot(p.x - d.x, p.z - d.z) < 0.01)?.piece);
    expect(on.every(Boolean)).toBe(true);
    expect(new Set(on).size).toBe(desks.length);
    expect(things.spots.find((s) => s.slot === 'console').room).toBe('arcade');
  });

  it('stands the set pieces on the floor, inside the hall, where nobody reads', () => {
    const c = SET.conveyor;
    expect(c.x0).toBeGreaterThan(hall.x0);
    expect(c.z - c.w / 2).toBeGreaterThan(hall.z0);
    for (const a of SET.arms) expect(a.x > hall.x0 && a.x < hall.x1 && a.z > hall.z0 && a.z < hall.z1).toBe(true);
    // (no exhibit’s standing place inside a set piece’s ground)
    for (const spot of things.spots.filter((s) => s.room === 'hall')) {
      for (const a of SET.arms) expect(Math.hypot(spot.x - a.x, spot.z - a.z), spot.id).toBeGreaterThan(1.2);
      expect(Math.hypot(spot.x - SET.cell.x, spot.z - SET.cell.z), spot.id).toBeGreaterThan(SET.cell.r + 0.5);
    }
    // (the hook comes down clear of the catwalk)
    expect(SET.crane.pick[1] - 0.5).toBeGreaterThan(SET.catwalk.z1);
  });
});

describe('the foundry’s light', () => {
  it('is rows the light system takes: every lamp in its room, under its roof', () => {
    expect(lightProblems(station, plan, things)).toEqual([]);
  });

  it('puts a spot on every project’s bench and on each big machine, cold, with the welders’ orange at the cell', () => {
    const lamps = lampsOf(station, plan, things);
    const spots = lamps.filter((l) => l.kind === 'spot' && l.room === 'hall');
    for (const s of things.spots.filter((x) => /^(project|other)\d+$/.test(x.slot))) expect(spots.some((l) => Math.hypot(l.focus.x - s.px, l.focus.z - s.pz) < 0.5), s.slot).toBe(true);
    for (const m of [SET.cell, SET.stack, SET.press]) expect(spots.some((l) => Math.hypot(l.focus.x - m.x, l.focus.z - m.z) < 1)).toBe(true);
    expect(lamps.filter((l) => l.kind === 'point' && Math.hypot(l.at[0] - SET.cell.x, l.at[2] - SET.cell.z) < SET.cell.r)).toHaveLength(2);
    for (const room of ['range', 'arcade', 'fab']) expect(lamps.some((l) => l.room === room), room).toBe(true);
  });
});

describe('the gantry crane', () => {
  it('goes round in a loop, never off its rails, never jumping', () => {
    const a = craneAt(0);
    const b = craneAt(CRANE.cycle);
    expect(b.x).toBeCloseTo(a.x);
    expect(b.z).toBeCloseTo(a.z);
    let last = a;
    for (let t = 0; t <= CRANE.cycle; t += 0.05) {
      const p = craneAt(t);
      expect(p.x).toBeGreaterThanOrEqual(SET.crane.x0);
      expect(p.x).toBeLessThanOrEqual(SET.crane.x1);
      expect(p.z).toBeGreaterThanOrEqual(SET.crane.z0);
      expect(p.z).toBeLessThanOrEqual(SET.crane.z1);
      expect(p.drop).toBeGreaterThanOrEqual(0);
      expect(p.drop).toBeLessThanOrEqual(1);
      expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeLessThan(0.4);
      expect(Math.abs(p.drop - last.drop)).toBeLessThan(0.08);
      last = p;
    }
  });

  it('takes a crate at the belt’s end and sets it down on the stack, travelling only with its hook up', () => {
    let took = null;
    let left = null;
    let was = craneAt(0);
    for (let t = 0.05; t <= CRANE.cycle; t += 0.05) {
      const p = craneAt(t);
      if (p.loaded && !was.loaded) took = p;
      if (!p.loaded && was.loaded) left = p;
      if (Math.hypot(p.x - was.x, p.z - was.z) > 1e-6) expect(p.drop).toBeLessThan(0.02);
      was = p;
    }
    expect([took.x, took.z].map((v) => +v.toFixed(2))).toEqual(SET.crane.pick);
    expect([left.x, left.z].map((v) => +v.toFixed(2))).toEqual(SET.crane.drop);
    expect(took.drop).toBeGreaterThan(0.95);
    expect(left.drop).toBeGreaterThan(0.95);
  });
});

describe('the conveyor', () => {
  it('carries its prototypes east, evenly apart, always on the belt', () => {
    const c = SET.conveyor;
    for (const t of [0, 1.3, 7.7, 100.2]) {
      const xs = Array.from({ length: BELT.count }, (_, i) => beltAt(t, i)).sort((p, q) => p - q);
      for (const x of xs) expect(x >= c.x0 && x < c.x1).toBe(true);
      for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeCloseTo((c.x1 - c.x0) / BELT.count);
    }
    expect(beltAt(1, 0)).toBeGreaterThan(beltAt(0, 0));
  });
});

describe('the robot arms', () => {
  it('keep every joint within its stops', () => {
    for (let i = 0; i < SET.arms.length; i++)
      for (let t = 0; t < 40; t += 0.1) {
        const p = armAt(t, i, SET.arms[i].job);
        expect(Math.abs(p.turn)).toBeLessThanOrEqual(ARM.turn);
        expect(p.lift).toBeGreaterThanOrEqual(-0.3);
        expect(p.lift).toBeLessThanOrEqual(1);
        expect(p.bend).toBeGreaterThanOrEqual(0.6);
        expect(p.bend).toBeLessThanOrEqual(2.2);
        expect(p.spark).toBeGreaterThanOrEqual(0);
        expect(p.spark).toBeLessThanOrEqual(1);
      }
  });

  it('reach the belt at a prototype’s height, and the rover on the turntable', () => {
    const c = SET.conveyor;
    SET.arms.forEach((a, i) => {
      let low = { y: Infinity };
      for (let t = 0; t < 40; t += 0.05) {
        const tip = armTip(a, armAt(t, i, a.job));
        if (tip.y < low.y) low = tip;
      }
      if (a.job === 'belt') {
        expect(Math.abs(low.z - c.z)).toBeLessThan(0.3);
        expect(low.y).toBeGreaterThan(c.y + 0.3);
        expect(low.y).toBeLessThan(c.y + 0.8);
      } else {
        const d = Math.hypot(low.x - SET.cell.x, low.z - SET.cell.z);
        expect(d).toBeLessThan(SET.cell.r);
        expect(low.y).toBeGreaterThan(1);
      }
    });
  });

  it('weld only while the tool is at the work', () => {
    SET.arms.forEach((a, i) => {
      if (a.job !== 'weld') return;
      for (let t = 0; t < 40; t += 0.05) {
        const p = armAt(t, i, a.job);
        if (p.spark > 0) expect(armTip(a, p).y).toBeLessThan(2.4);
      }
    });
  });
});

describe('the range’s targets and the printer', () => {
  it('slide each target along its own lane’s stretch of rail', () => {
    for (let lane = 0; lane < SET.range.lanes.length; lane++)
      for (let t = 0; t < 30; t += 0.25) {
        const p = targetAt(t, lane);
        expect(Math.abs(p.x - SET.range.lanes[lane])).toBeLessThanOrEqual(1.5);
        expect(p.hit).toBeGreaterThanOrEqual(0);
        expect(p.hit).toBeLessThanOrEqual(1);
      }
  });

  it('brings the press’s ram down and lets it up, never past its stops, a whole stroke a round', () => {
    let top = 0;
    let last = pressAt(0);
    expect(last).toBe(0);
    for (let t = 0; t < 12; t += 0.02) {
      const d = pressAt(t);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(1);
      expect(Math.abs(d - last)).toBeLessThan(0.12);
      last = d;
      top = Math.max(top, d);
    }
    expect(top).toBeGreaterThan(0.99);
  });

  it('prints from nothing to the whole, its head inside its frame, then starts again', () => {
    const f = SET.fab;
    expect(printAt(0).done).toBe(0);
    let last = 0;
    let top = 0;
    for (let t = 0; t < 60; t += 0.1) {
      const p = printAt(t);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(f.w / 2 - 0.6);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(f.d / 2 - 0.6);
      expect(p.done).toBeGreaterThanOrEqual(0);
      expect(p.done).toBeLessThanOrEqual(1);
      if (p.done < last) expect(last).toBeGreaterThan(0.98);
      last = p.done;
      top = Math.max(top, p.done);
    }
    expect(top).toBeGreaterThan(0.99);
  });
});

describe('the foundry’s lamps that move', () => {
  const lamps = lampsOf('projects');
  const hall = homeInteriorOf('projects').rooms.find((r) => r.id === 'hall');
  it('the crane’s lamp goes where the scene says its lens is, and stays in the hall over its whole round', () => {
    const crane = lamps.find((l) => l.kind === 'spot' && l.path);
    expect(crane.fitting).toBe(false);
    for (let t = 0; t < CRANE.cycle; t += 0.5) {
      const p = craneAt(t);
      const lens = [p.x + 0.55, SET.crane.y - 0.7, p.z + 0.5];
      const n = lampNow(crane, t, { crane: lens });
      expect(n.at).toEqual(lens);
      n.to.forEach((v, i) => expect(v).toBeCloseTo([lens[0], 0, lens[2]][i], 9));
      expect(Math.abs(n.at[0] - hall.x)).toBeLessThan(hall.w / 2);
      expect(Math.abs(n.at[2] - hall.z)).toBeLessThan(hall.d / 2);
      expect(n.at[1]).toBeLessThan(hall.h);
    }
  });
  it('each welder’s light is at its arc, as strong as its arc, flickering', () => {
    const welds = lamps.filter((l) => l.kind === 'point' && l.path);
    expect(welds).toHaveLength(SET.arms.filter((a) => a.job === 'weld').length);
    const arcs = welds.map((_, j) => ({ at: [1, 1.2 + j, 2], k: 0 }));
    expect(lampNow(welds[0], 1, { arcs }).shine).toBe(0);
    arcs[1].k = 1;
    const lit = lampNow(welds[1], 1, { arcs });
    expect(lit.at).toEqual([1, 2.2, 2]);
    expect(lit.shine).toBeGreaterThan(0);
    const seen = new Set(Array.from({ length: 30 }, (_, i) => lampNow(welds[1], i * 0.05, { arcs }).shine.toFixed(1)));
    expect(seen.size).toBeGreaterThan(10);
    // (held at its own while less motion is asked for)
    expect(lampNow(welds[1], 0.3, { arcs }, true).shine).toBe(welds[1].strength);
  });
});
