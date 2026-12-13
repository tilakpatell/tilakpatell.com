import { describe, expect, it } from 'vitest';
import { createChaseRings } from './chaseRings';
import { COURSE, newChase } from './games/chase';

const shown = (r) => r.rings.map((m) => r.group.visible && m.visible);

describe('the chase’s rings over the street', () => {
  it('stands each ring where the course has it, turned to its way through, a see-through glow kept out of the ink', () => {
    const r = createChaseRings();
    expect(r.rings).toHaveLength(COURSE.length);
    for (const [i, m] of r.rings.entries()) {
      expect(m.position.toArray()).toEqual([COURSE[i].x, COURSE[i].y, COURSE[i].z]);
      expect(m.rotation.y).toBe(COURSE[i].yaw);
      expect(m.material.transparent).toBe(true);
      expect(m.material.depthWrite).toBe(false);
      expect(r.noInk).toContain(m);
    }
  });

  it('shows nothing on foot', () => {
    const r = createChaseRings();
    r.update(0, newChase(), false);
    expect(shown(r).some(Boolean)).toBe(false);
  });

  it('lights the first ring while flying with no run, and the rest faint', () => {
    const r = createChaseRings();
    r.update(0.3, newChase(), true);
    expect(shown(r).every(Boolean)).toBe(true);
    const [first, ...rest] = r.rings.map((m) => m.material.opacity);
    expect(first).toBeGreaterThan(0.5);
    for (const o of rest) expect(o).toBe(0.25);
  });

  it('hides the rings flown, mid-run', () => {
    const r = createChaseRings();
    r.update(0, { ...newChase(), phase: 'run', next: 2 }, true);
    expect(shown(r)).toEqual([false, false, true, true, true, true]);
    expect(r.rings[2].material.opacity).toBeGreaterThan(0.5);
    expect(r.rings[3].material.opacity).toBe(0.25);
  });

  it('frees its one ring shape once, and each ring’s glow', () => {
    const r = createChaseRings();
    let freed = 0;
    r.rings[0].geometry.addEventListener('dispose', () => (freed += 1));
    let glows = 0;
    for (const m of r.rings) m.material.addEventListener('dispose', () => (glows += 1));
    r.dispose();
    expect(freed).toBe(1);
    expect(glows).toBe(COURSE.length);
  });

  it('flies the best run’s ghost at the run’s own clock, read at the start, and hides it otherwise', () => {
    let reads = 0;
    const path = [
      [0, 10, 0],
      [0, 10, 2],
      [0, 10, 4],
    ];
    const r = createChaseRings(COURSE, { ghost: () => (reads++, { t: 0.2, path }) });
    const run = { ...newChase(), phase: 'run', next: 1 };
    r.update(0, { ...run, t: 0.1 }, true);
    expect(reads).toBe(1);
    expect(r.ghost.visible).toBe(true);
    expect(r.ghost.position.toArray()).toEqual([0, 10, 2]);
    expect(r.ghost.rotation.y).toBe(0);
    r.update(0, { ...run, t: 0.15 }, true);
    expect(reads).toBe(1); // (once a run)
    expect(r.ghost.position.z).toBeCloseTo(3, 9);
    // past its end, gone; no run, gone; on foot, gone
    r.update(0, { ...run, t: 0.5 }, true);
    expect(r.ghost.visible).toBe(false);
    r.update(0, newChase(), true);
    expect(r.ghost.visible).toBe(false);
    r.update(0, { ...run, t: 0.1 }, false);
    expect(r.ghost.visible).toBe(false);
    // the next run reads it again
    r.update(0, { ...run, t: 0.1 }, true);
    expect(reads).toBe(2);
    // with none kept, no ghost
    const none = createChaseRings(COURSE, { ghost: () => null });
    none.update(0, { ...run, t: 0.1 }, true);
    expect(none.ghost.visible).toBe(false);
    for (const m of r.ghost.children) expect(r.noInk).toContain(m);
  });
});
