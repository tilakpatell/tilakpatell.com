import { describe, expect, it } from 'vitest';
import { BRIDGES, CLOCK, DOORS, LAMPS, PLAN, floorAt, floors, footprints, partById, spans } from './plan';
import { PARTS } from './parts';
import { clearOf } from '../../rules/airspace';
import { CASTLE_FLOOR, placeById } from '../../rules/places';
import { heightAt } from '../terrain';

const topOf = (p) => (p.base ?? CASTLE_FLOOR) + (p.h ?? 0) + (p.cone?.h ?? p.spire ?? 0);

describe('the castle’s plan', () => {
  it('is made of the kit’s parts, each with an id of its own', () => {
    const ids = new Set();
    for (const p of PLAN) {
      expect(typeof PARTS[p.kind]).toBe('function');
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);
    }
    expect(partById('great-hall').kind).toBe('hall');
    expect(partById('nothing')).toBeNull();
  });

  it('stands the Astronomy Tower highest of all, the Great Hall long along the cliff', () => {
    const astronomy = topOf(partById('astronomy'));
    for (const p of PLAN) if (p.id !== 'astronomy') expect(topOf(p)).toBeLessThan(astronomy);
    const hall = partById('great-hall');
    expect(hall.len).toBeGreaterThan(3 * hall.w);
    // (its south wall within reach of the cliff’s edge: the lake under its windows)
    expect(heightAt(hall.at[0], hall.at[1] + hall.w / 2 + 30)).toBeLessThan(CASTLE_FLOOR - 10);
  });

  it('stands a skyline of clearly different heights, the Astronomy Tower well clear of the rest', () => {
    const tops = PLAN.filter((p) => ['tower', 'square', 'hall'].includes(p.kind) && p.id !== 'owlery').map((p) => ({ id: p.id, top: topOf(p) + (p.kind === 'hall' ? p.roof.h : 0) }));
    tops.sort((a, b) => b.top - a.top);
    expect(tops[0].id).toBe('astronomy');
    // (the highest a fifth again over the next: from across the lake it is the one tower that leads)
    expect(tops[0].top - CASTLE_FLOOR).toBeGreaterThan(1.2 * (tops[1].top - CASTLE_FLOOR));
    // (and off the middle: west of the Great Hall’s west end, not over the hall)
    const hall = partById('great-hall');
    expect(partById('astronomy').at[0]).toBeLessThan(hall.at[0] - hall.len / 2);
    // (the rest in steps, not a row of equals: the eight highest at least four metres apart, one to the next)
    for (let i = 1; i < 8; i++) expect(tops[i - 1].top - tops[i].top, tops[i].id).toBeGreaterThanOrEqual(4);
    // (and of different girths: a squat drum and a needle among the great towers)
    const radii = PLAN.filter((p) => p.kind === 'tower' && p.r >= 5).map((p) => p.r);
    expect(Math.max(...radii) / Math.min(...radii)).toBeGreaterThan(1.4);
  });

  it('steps down the rock: wings rooted below the floor, their feet on the cliff', () => {
    const low = PLAN.filter((p) => ['tower', 'square', 'wall'].includes(p.kind) && p.base != null && p.base < CASTLE_FLOOR - 4);
    expect(low.length).toBeGreaterThanOrEqual(4);
    for (const p of low) {
      const [x, z] = p.at ?? [(p.from[0] + p.to[0]) / 2, (p.from[1] + p.to[1]) / 2];
      // (the ground falls away under it: a plinth of rubble runs down from its base)
      let lo = Infinity;
      for (let a = 0; a < 8; a++) lo = Math.min(lo, heightAt(x + Math.sin(a) * 6, z + Math.cos(a) * 6));
      expect(lo, p.id).toBeLessThan(p.base);
      // (and it rises above the floor: seen from the lake, it is part of the castle, not of the rock)
      expect(p.base + p.h, p.id).toBeGreaterThan(CASTLE_FLOOR);
    }
  });

  it('builds every standing part on the crag’s top, none buried', () => {
    for (const p of PLAN) {
      if (!['tower', 'square', 'hall'].includes(p.kind) || p.base != null) continue;
      expect(heightAt(p.at[0], p.at[1])).toBeLessThanOrEqual(CASTLE_FLOOR + 0.01);
      expect(heightAt(p.at[0], p.at[1])).toBeGreaterThan(CASTLE_FLOOR - 12);
    }
    const owlery = partById('owlery');
    expect(heightAt(...owlery.at)).toBeCloseTo(owlery.base, 0);
  });

  it('keeps a clock tower with its faces and its pendulum’s bay below them', () => {
    expect(partById('clock-tower')).toMatchObject({ clock: CLOCK.face, bay: CLOCK.bay });
    expect(CLOCK.bay.y + CLOCK.bay.h).toBeLessThan(CLOCK.face.y - CLOCK.face.r);
  });

  it('runs the bridges from their gates to the far side, ending on the land there', () => {
    for (const { from, to } of Object.values(BRIDGES)) {
      expect(from[1]).toBe(CASTLE_FLOOR);
      expect(Math.abs(heightAt(to[0], to[2]) - to[1])).toBeLessThan(3);
    }
    const [vx, , vz] = BRIDGES.viaduct.from;
    const [wx, , wz] = BRIDGES.viaduct.to;
    // (the ravine well under its middle: a viaduct, not a causeway)
    expect(heightAt((vx + wx) / 2, (vz + wz) / 2)).toBeLessThan(CASTLE_FLOOR - 15);
  });

  it('puts each door at its named place, facing out of the castle', () => {
    for (const d of DOORS) {
      const place = placeById(d.place);
      expect(place).not.toBeNull();
      expect(Math.hypot(d.at[0] - place.at[0], d.at[1] - place.at[1])).toBeLessThan(place.r + 2);
      expect(d.name).toBe(place.door);
      expect(['room', 'gate']).toContain(d.kind);
      if (d.kind === 'room') expect(typeof d.room).toBe('string');
    }
  });

  it('gives the walk an outline for every standing part and a floor for every deck and stair', () => {
    const outlines = footprints();
    for (const f of outlines) {
      if (f.kind === 'circle') expect(f.r).toBeGreaterThan(0);
      else expect(f.w * f.d).toBeGreaterThan(0);
    }
    expect(outlines.filter((f) => f.id === 'great-hall')).toHaveLength(1);
    const decks = floors();
    expect(decks.map((f) => f.id)).toEqual(expect.arrayContaining(['viaduct', 'boathouse-stair', 'covered-bridge']));
  });

  it('stands you on the viaduct’s deck at its height, and under it in the ravine', () => {
    const decks = floors();
    const { from, to } = BRIDGES.viaduct;
    const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
    expect(floorAt(decks, mid[0], mid[2], mid[1])).toBeCloseTo(mid[1], 3);
    expect(floorAt(decks, mid[0], mid[2], heightAt(mid[0], mid[2]))).toBeNull();
    expect(floorAt(decks, mid[0] + 30, mid[2], mid[1])).toBeNull();
  });

  it('hangs a lantern at each door and gate, clear of the way through it and of every wall', () => {
    const doors = new Set(LAMPS.map((l) => l.door));
    for (const id of ['great-doors', 'courtyard-door', 'viaduct-gate', 'bridge-gate', 'boathouse']) expect(doors.has(id), id).toBe(true);
    expect(doors.has('greenhouse-door')).toBe(false);
    // (only the ones by the doors you go in at light their stone: the shader pays for each)
    expect(LAMPS.filter((l) => l.pool).length).toBeLessThanOrEqual(6);
    const feet = footprints();
    const inside = ([x, , z]) =>
      feet.some((f) => {
        if (f.kind === 'circle') return Math.hypot(x - f.at[0], z - f.at[1]) < f.r - 0.3;
        const c = Math.cos(f.turn);
        const s = Math.sin(f.turn);
        const dx = x - f.at[0];
        const dz = z - f.at[1];
        return Math.abs(dx * c - dz * s) < f.w / 2 - 0.3 && Math.abs(dx * s + dz * c) < f.d / 2 - 0.3;
      });
    for (const l of LAMPS) {
      const d = DOORS.find((o) => o.id === l.door);
      const fx = Math.sin(d.faces);
      const fz = Math.cos(d.faces);
      // (beside the opening, never in front of it)
      const across = Math.abs((l.at[0] - d.at[0]) * -fz + (l.at[2] - d.at[1]) * fx);
      expect(across, l.id).toBeGreaterThan(d.w / 2 + 0.3);
      if (l.kind === 'post') {
        expect(inside(l.foot), l.id).toBe(false);
        expect(l.at[1] - l.foot[1]).toBeGreaterThan(2.5);
      } else expect(l.foot[1]).toBeGreaterThan(l.at[1]);
    }
  });

  it('gives a broom the bridges’ solids: the viaduct’s piers to its deck, the covered bridge’s roof over its way', () => {
    const all = spans();
    const piers = all.filter((s) => s.id.startsWith('viaduct:pier'));
    const roof = all.filter((s) => s.id.startsWith('covered-bridge:roof'));
    expect(piers.length).toBeGreaterThan(8);
    expect(roof.length).toBe(6);
    const deck = floors().find((f) => f.id === 'viaduct');
    for (const s of piers) {
      // (under the deck, never through it: you walk the deck and fly the arches)
      const h = floorAt([deck], s.x, s.z, s.y1 + 1.3);
      expect(h).not.toBeNull();
      expect(s.y1).toBeLessThan(h - 1);
      expect(s.y0).toBe(-Infinity);
    }
    // (and the airspace takes them as it takes its own: a pier is solid, the arch beside it open)
    const [a, b] = [piers[2], piers[3]];
    const mid = [(a.x + b.x) / 2, a.y1 - 3, (a.z + b.z) / 2];
    expect(clearOf(all, [a.x, a.y1 - 3, a.z], 0.5)).toBe(false);
    expect(clearOf(all, mid, 0.5)).toBe(true);
    const way = floors().find((f) => f.id === 'covered-bridge');
    for (const s of roof) {
      const h = floorAt([way], s.x, s.z, s.y0 - 2.5);
      // (the walk under it clear: a figure 1.8 m tall stands under its roof)
      expect(s.y0 - h).toBeGreaterThan(2.4);
      expect(s.y1).toBeGreaterThan(s.y0 + 1.5);
      expect(clearOf(all, [s.x, s.y0 + 0.8, s.z], 0.4)).toBe(false);
      expect(clearOf(all, [s.x, s.y0 - 1.4, s.z], 0.4)).toBe(true);
    }
  });
});
