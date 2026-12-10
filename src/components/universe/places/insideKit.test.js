import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { interiorOf, SIZES } from './interior';
import { piecesOf } from './insideBuild';
import { BASE, DECK, DEPTH, footprint, kitOf, PAD, PROPS, TALL, UPPER } from './insideKit';

const FAMILIES = ['own', 'rm', 'sw'];
const TYPES = ['mining', 'industry', 'farming', 'research', 'military', 'frontier', 'haven', 'grave'];
const layoutOf = (o) => buildLayout(interiorOf(o));
const inBox = (f, b, slack = 0.05) => f.x0 >= b.x0 - slack && f.x1 <= b.x1 + slack && f.z0 >= b.z0 - slack && f.z1 <= b.z1 + slack;
const overlap = (a, b) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6;
const inside = (box, x, z, r = 0) => x > box.x0 - r && x < box.x1 + r && z > box.z0 - r && z < box.z1 + r;

describe("a station's inside, dressed in its kit", () => {
  for (const family of FAMILIES)
    for (const size of SIZES)
      it(`stands every piece and prop in its own room (${family}, ${size})`, () => {
        for (let seed = 0; seed < 12; seed++) {
          const layout = layoutOf({ seed, type: TYPES[seed % TYPES.length], family, size });
          const { items } = kitOf(layout, { seed, family });
          expect(items.length).toBeGreaterThan(20);
          for (const it of items) {
            const room = layout.rooms.get(it.room);
            expect(room, it.piece).toBeTruthy();
            // (a doorway's surround and a pad stand over their edges a little: the rest inside)
            if (it.piece !== 'doorway') expect(inBox(footprint(it), room.box), `${it.piece} in ${it.room}`).toBe(true);
            expect(it.y + (it.h ?? 0)).toBeLessThanOrEqual(room.y + room.h + 1e-6);
            expect(Number.isFinite(it.x) && Number.isFinite(it.z) && Number.isFinite(it.yaw)).toBe(true);
          }
        }
      });

  it('gives every door a surround on both its faces, each facing into its room', () => {
    const layout = layoutOf({ seed: 3, type: 'frontier', family: 'own', size: 'big' });
    const { items } = kitOf(layout, { family: 'own' });
    for (const door of layout.doors.values()) {
      const mine = items.filter((it) => it.piece === 'doorway' && Math.hypot(it.x - door.x, it.z - door.z) < 1);
      expect(mine.map((it) => it.room).sort()).toEqual([door.a, door.b].sort());
      for (const it of mine) {
        const room = layout.rooms.get(it.room);
        const mid = { x: (room.box.x0 + room.box.x1) / 2, z: (room.box.z0 + room.box.z1) / 2 };
        // (its face, turned by yaw, points from the door toward its room's middle)
        expect(Math.sin(it.yaw) * (mid.x - door.x) + Math.cos(it.yaw) * (mid.z - door.z)).toBeGreaterThan(0);
        expect(it.w).toBeGreaterThan(door.w); // (its hole the door's width)
      }
    }
  });

  it("tucks one pillar into each of a room's corners", () => {
    const layout = layoutOf({ seed: 5, type: 'mining', family: 'sw', size: 'middle' });
    const { items } = kitOf(layout, { family: 'sw', tier: 'low' });
    const lobby = layout.rooms.get('lobby');
    const pillars = items.filter((it) => it.piece === 'pillar' && it.room === 'lobby');
    expect(pillars).toHaveLength(4);
    const corners = [[lobby.box.x0, lobby.box.z0], [lobby.box.x1, lobby.box.z0], [lobby.box.x0, lobby.box.z1], [lobby.box.x1, lobby.box.z1]];
    for (const [cx, cz] of corners) expect(pillars.some((p) => Math.hypot(p.x - cx, p.z - cz) < 1.2)).toBe(true);
  });

  it('puts a row of panels over eye level and, in a tall room, ribs to its ceiling; neither on the low tier', () => {
    const layout = layoutOf({ seed: 1, type: 'frontier', family: 'own', size: 'big' });
    const high = kitOf(layout, { tier: 'high' }).items;
    const low = kitOf(layout, { tier: 'low' }).items;
    const bay = layout.rooms.get('bay');
    const units = high.filter((it) => it.piece === 'wall' && it.room === 'bay');
    const panels = high.filter((it) => it.piece === 'panel' && it.room === 'bay');
    expect(panels).toHaveLength(units.length); // (one row, over each unit)
    for (const p of panels) expect(p.y + p.h).toBeLessThanOrEqual(BASE + UPPER + 1e-6);
    // (the bay is tall: pillars between its units as well as in its corners, to its ceiling)
    const pillars = high.filter((it) => it.piece === 'pillar' && it.room === 'bay');
    expect(bay.h).toBeGreaterThan(TALL);
    expect(new Set(pillars.map((it) => `${it.x.toFixed(2)},${it.z.toFixed(2)}`)).size).toBeGreaterThan(4);
    expect(Math.max(...pillars.map((it) => it.y + it.h))).toBeCloseTo(bay.h, 5);
    // (a low room has its corners' alone)
    const lobby = high.filter((it) => it.piece === 'pillar' && it.room === 'lobby');
    expect(new Set(lobby.map((it) => `${it.x.toFixed(2)},${it.z.toFixed(2)}`)).size).toBeLessThanOrEqual(4);
    expect(low.filter((it) => it.piece === 'panel')).toHaveLength(0);
    expect(low.filter((it) => it.piece === 'pillar' && it.room === 'bay').length).toBeLessThanOrEqual(4);
  });

  it("puts windows, the sky's panes and a rail on an observation deck's walls to space", () => {
    const layout = layoutOf({ seed: 2, type: 'research', family: 'rm', size: 'big' });
    const { items, panes } = kitOf(layout, { family: 'rm' });
    const deck = items.filter((it) => it.room === 'observation');
    expect(deck.filter((it) => it.piece === 'window').length).toBeGreaterThan(2);
    expect(deck.filter((it) => it.piece === 'rail').length).toBeGreaterThan(0);
    expect(deck.filter((it) => it.piece === 'wall').length).toBeGreaterThan(0); // (its wall on the concourse)
    expect(panes.length).toBeGreaterThan(0);
    // the build leaves the slab out below each pane's top, and its skirting
    const cut = piecesOf(layout, { panes });
    const whole = piecesOf(layout);
    expect(cut.walls.length).toBe(whole.walls.length);
    for (const p of panes) {
      const slab = cut.walls.find((w) => w.room === p.room && w.y0 >= p.y1 - 1e-6 && inside({ x0: Math.min(p.x0, p.x1) - 0.3, x1: Math.max(p.x0, p.x1) + 0.3, z0: Math.min(p.z0, p.z1) - 0.3, z1: Math.max(p.z0, p.z1) + 0.3 }, (w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2));
      expect(slab).toBeTruthy();
    }
    expect(cut.skirts.length).toBe(whole.skirts.length - panes.length);
  });

  it("furnishes each room with its kind's props, clear of its doors and of each other", () => {
    let seen = 0;
    for (const family of FAMILIES)
      for (let seed = 0; seed < 8; seed++) {
        const layout = layoutOf({ seed, type: TYPES[seed], family, size: 'big' });
        const { items } = kitOf(layout, { seed, family });
        const props = items.filter((it) => it.fit === 'contain');
        for (const it of props) expect((PROPS[layout.rooms.get(it.room).kind] ?? []).map(([p]) => p)).toContain(it.piece);
        for (let i = 0; i < props.length; i++)
          for (let j = i + 1; j < props.length; j++) expect(overlap(footprint(props[i]), footprint(props[j]))).toBe(false);
        for (const door of layout.doors.values()) for (const it of props) expect(inside(footprint(it), door.x, door.z, door.w / 2 + 1.5)).toBe(false);
        const pad = items.find((it) => it.piece === 'pad');
        for (const it of props) expect(overlap(footprint(it), footprint(pad))).toBe(false);
        expect(props.some((it) => it.piece === 'bar')).toBe(true); // (every station has its bar)
        seen += props.length;
      }
    expect(seen).toBeGreaterThan(200);
  });

  it('keeps the walker out of what stands out, and the ways through the doors and off the pad clear', () => {
    for (const family of FAMILIES) {
      const layout = layoutOf({ seed: 4, type: 'frontier', family, size: 'big' });
      const { solids } = kitOf(layout, { seed: 4, family });
      expect(solids.length).toBeGreaterThan(30);
      for (const s of solids) expect(s.box.y1 - s.box.y0).toBeGreaterThan(1);
      // a step through each door, either side, is clear
      for (const door of layout.doors.values()) {
        const [ax, az] = door.axis === 'x' ? [0, 1] : [1, 0];
        for (const k of [-1.2, 0, 1.2]) for (const s of solids) expect(inside(s.box, door.x + ax * k, door.z + az * k, 0.35), `${door.id} at ${k}`).toBe(false);
      }
      // where you step out of the ship, both sides (dockScene.js's STEP_OUT, 11 m from the pad's middle)
      const pad = layout.station.starts.rebel;
      for (const side of [-1, 1]) for (const s of solids) expect(inside(s.box, pad.x + side * 11, pad.z, 0.35)).toBe(false);
    }
  });

  it('stands the wall pieces on the slab, as deep as their kind', () => {
    const layout = layoutOf({ seed: 0, type: 'mining', family: 'own', size: 'small' });
    const { items } = kitOf(layout);
    for (const it of items.filter((x) => x.piece === 'wall')) expect(it.d).toBe(DEPTH.wall);
    for (const it of items.filter((x) => x.fit === 'fill')) expect(it.w > 0 && it.h > 0 && it.d > 0).toBe(true);
  });

  it('sinks the pad so its deck is just over the floor, in each family', () => {
    for (const family of FAMILIES) {
      const layout = layoutOf({ seed: 6, type: 'mining', family, size: 'middle' });
      const pad = kitOf(layout, { family }).items.find((it) => it.piece === 'pad');
      const deck = pad.y + DECK[family] * pad.h;
      expect(deck).toBeGreaterThan(0);
      expect(deck).toBeLessThan(0.1);
      expect(pad.w).toBeLessThanOrEqual(PAD);
    }
  });

  it('is the same for the same seed', () => {
    const layout = layoutOf({ seed: 9, type: 'haven', family: 'sw', size: 'big' });
    expect(kitOf(layout, { seed: 9, family: 'sw' })).toEqual(kitOf(layout, { seed: 9, family: 'sw' }));
  });
});
