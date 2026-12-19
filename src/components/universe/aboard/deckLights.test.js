import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { DECK, FIXTURES, H, LEVELS } from './destroyer';
import { createDeckLights, distanceTo, nearestOf } from './deckLights';

const layout = buildLayout(DECK);

describe('the deck’s lamps as panels of light', () => {
  it('are the kit’s own: a tall panel at each wall light, a strip along each room’s roof, inside their rooms', () => {
    const walls = FIXTURES.filter((f) => f.kind === 'wall');
    const roofs = FIXTURES.filter((f) => f.kind === 'roof');
    expect(walls.length).toBe(20 + 2 * 8 + 2 * 6);
    for (const r of DECK.rooms.filter((r) => r.kind === 'compartment')) expect(walls.filter((f) => f.room === r.id)).toHaveLength(r.depth > 3 ? 4 : 2);
    expect(roofs.map((f) => f.room).sort()).toEqual(DECK.rooms.map((r) => r.id).sort());
    for (const f of FIXTURES) {
      expect(layout.roomAt(f.at[0], 1, f.at[2]), `${f.kind} in ${f.room}`).toBe(f.room);
      expect(f.at[1]).toBeGreaterThan(0);
      expect(f.at[1]).toBeLessThanOrEqual(H);
      expect(Math.hypot(...f.face)).toBeCloseTo(1);
      expect(f.strength).toBeGreaterThan(0);
    }
    // (a wall light faces into its room; a roof strip straight down)
    for (const f of walls) expect(layout.roomAt(f.at[0] + f.face[0] * 0.5, 1, f.at[2] + f.face[2] * 0.5)).toBe(f.room);
    for (const f of roofs) expect(f.face).toEqual([0, -1, 0]);
  });

  it('measure to a strip’s nearest point, not its middle', () => {
    const strip = { at: [0, 2.4, 0], along: 'x', long: 8 };
    expect(distanceTo(strip, { x: 3, z: 0 })).toBe(0);
    expect(distanceTo(strip, { x: 6, z: 0 })).toBe(2);
    expect(distanceTo(strip, { x: 0, z: 1.5 })).toBe(1.5);
    expect(distanceTo({ at: [1, 1.5, 2] }, { x: 4, z: 6 })).toBe(5);
  });

  it('hand the pool to the nearest, the last of them dark as it is swapped', () => {
    const row = Array.from({ length: 10 }, (_, i) => ({ id: i, at: [i * 3, 1.5, 0] }));
    const at = (x) => nearestOf(row, { x, z: 0 }, 4);
    const here = at(9);
    expect(here).toHaveLength(4);
    expect(here[0].fixture.id).toBe(3);
    expect(here[0].k).toBeCloseTo(1);
    // walking on: whichever fixture leaves the four is at nothing when it does, and the one that joins comes from nothing
    let was = new Map(here.map((g) => [g.fixture.id, g.k]));
    for (let x = 9; x <= 21; x += 0.05) {
      const now = new Map(at(x).map((g) => [g.fixture.id, g.k]));
      for (const [id, k] of was) if (!now.has(id)) expect(k, `left at ${x.toFixed(2)}`).toBeLessThan(0.08);
      for (const [id, k] of now) if (!was.has(id)) expect(k, `joined at ${x.toFixed(2)}`).toBeLessThan(0.08);
      for (const [id, k] of now) if (was.has(id)) expect(Math.abs(k - was.get(id))).toBeLessThan(0.12);
      was = now;
    }
    expect(nearestOf(row, null, 4)).toEqual([]);
    expect(nearestOf(row, { x: 0, z: 0 }, 0)).toEqual([]);
    // (fewer fixtures than the pool: all lit)
    for (const g of nearestOf(row.slice(0, 2), { x: 0, z: 0 }, 4)) expect(g.k).toBeGreaterThan(0.2);
  });

  it('make a fixed pool by the level, lit only in the rooms in sight', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) expect(LEVELS[tier].panels).toBeGreaterThanOrEqual(2);
    expect(LEVELS.low.panels).toBeLessThan(LEVELS.ultra.panels);
    const lights = createDeckLights(FIXTURES, { count: LEVELS.high.panels });
    expect(lights.root.children).toHaveLength(LEVELS.high.panels);
    const pad = DECK.starts.rebel;
    lights.update({ x: pad.x, z: pad.z }, (room) => room === 'lift');
    const lit = lights.root.children.filter((l) => l.intensity > 0);
    expect(lit.length).toBeGreaterThan(0);
    for (const l of lit) expect(layout.roomAt(l.position.x, 1, l.position.z)).toBe('lift');
    lights.update(null);
    expect(lights.root.children.every((l) => l.intensity === 0)).toBe(true);
    lights.dispose();
  });

  it('hand the pool out again only when you have moved or the rooms in sight have changed', () => {
    const lights = createDeckLights(FIXTURES, { count: LEVELS.high.panels });
    const pad = DECK.starts.rebel;
    const lift = (room) => room === 'lift';
    expect(lights.update({ x: pad.x, z: pad.z }, lift)).toBe(true);
    const held = lights.root.children.map((l) => [l.intensity, ...l.position.toArray()]);
    // (standing still, the same rooms in sight, however they are asked about: nothing sorted)
    expect(lights.update({ x: pad.x, z: pad.z }, lift)).toBe(false);
    expect(lights.update({ x: pad.x, z: pad.z }, (room) => room === 'lift')).toBe(false);
    expect(lights.root.children.map((l) => [l.intensity, ...l.position.toArray()])).toEqual(held);
    expect(lights.update({ x: pad.x + 0.5, z: pad.z }, lift)).toBe(true);
    expect(lights.update({ x: pad.x + 0.5, z: pad.z }, () => true)).toBe(true);
    expect(lights.update(null)).toBe(true);
    expect(lights.update(null)).toBe(false);
    expect(lights.update({ x: pad.x + 0.5, z: pad.z }, () => true)).toBe(true);
    lights.dispose();
  });
});
