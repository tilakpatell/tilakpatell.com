import { describe, expect, it } from 'vitest';
import { COLLIDERS, DOORS, FILES, LEAVES } from './layout';
import { EXITS, PICTURES, PLATES, WALL, WALL_THINGS, faults, hang } from './signs';

describe('the signs and pictures on the walls', () => {
  it('each hang whole on a wall, clear of doorways, glass, corners, open doors and each other', () => {
    const wrong = WALL_THINGS.map((t) => [t.id, faults(t, WALL_THINGS)]).filter(([, why]) => why.length);
    expect(wrong).toEqual([]);
  });

  it('have an id each, used once', () => {
    const ids = WALL_THINGS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('stand clear of the furniture against the walls (filing cabinets and the boxes on them, the fridge, shelves)', () => {
    // (./set.js stacks a ream box and storage boxes on every filing cabinet)
    const tall = COLLIDERS.filter((c) => c.kind === 'box' && c.top != null && c.top < 2.6).map((c) => (FILES.includes(c) ? { ...c, top: c.top + 0.3 } : c));
    const hits = [];
    for (const t of WALL_THINGS) {
      const h = hang(t);
      // the strip of floor in front of it, a hand's depth out from the wall
      const a = h.line + (h.along === 'x' ? h.out.z : h.out.x) * (WALL / 2);
      const b = a + (h.along === 'x' ? h.out.z : h.out.x) * 0.15;
      const [p0, p1] = [Math.min(a, b), Math.max(a, b)];
      for (const c of tall) {
        const [cx0, cx1, cz0, cz1] = [c.x - c.w / 2, c.x + c.w / 2, c.z - c.d / 2, c.z + c.d / 2];
        const over = h.along === 'x' ? cx0 < h.hi && cx1 > h.lo && cz0 < p1 && cz1 > p0 : cz0 < h.hi && cz1 > h.lo && cx0 < p1 && cx1 > p0;
        if (over && h.bottom < c.top) hits.push(t.id);
      }
    }
    expect(hits).toEqual([]);
  });

  it('name the rooms by their doors: each plate within reach of a doorway', () => {
    for (const id of ['men', 'women', 'ryan', 'stairs', 'michael', 'conference', 'darryl', 'supplies', 'breakroom']) {
      const h = hang(PLATES.find((p) => p.id === id));
      const d = Math.min(...DOORS.map((o) => Math.hypot(o.x - h.x, o.z - h.z)));
      expect(d, id).toBeLessThan(0.9);
    }
  });

  it('light the EXITs over doorways, above the frame', () => {
    for (const e of EXITS) {
      const h = hang(e);
      const d = Math.min(...DOORS.map((o) => Math.hypot(o.x - h.x, o.z - h.z)));
      expect(d, e.id).toBeLessThan(0.05);
      expect(h.bottom, e.id).toBeGreaterThan(2.21);
    }
  });

  it('catch a thing hung across a doorway, off a wall, or behind an open door', () => {
    // the restrooms' old plates hung in the middle of their doorways
    expect(faults({ id: 'a', px: 542, py: 252, y: 1.62, face: 'n', w: 0.42, h: 0.11 })).toContain('not all on a wall');
    // the poster that hung a hand in front of the supply room's wall
    expect(faults({ id: 'b', px: 205, py: 376, y: 1.6, face: 'n', w: 0.56, h: 0.7 })).toContain('not all on a wall');
    // the lobby's name, across the suite's door
    expect(faults({ id: 'c', px: 142, py: 22, y: 1.85, face: 'w', w: 2.0, h: 0.58 }).length).toBeGreaterThan(0);
    // a plate behind Ryan's door, folded back against the hallway wall
    const ryan = LEAVES.find((l) => l.flat);
    expect(faults({ id: 'd', px: 470 + ryan.x / 0.032, py: 252, y: 1.5, face: 'n', w: 0.2, h: 0.1 })).toContain('behind a door standing open');
    // and the pictures all have a kind to draw
    for (const p of PICTURES) expect(p.kind, p.id).toBeTruthy();
  });
});
