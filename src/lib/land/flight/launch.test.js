import { describe, expect, it } from 'vitest';
import { LAUNCH, launchAt } from './launch';
import { ENTRY, entryAt } from './entry';
import { HULLS } from '../../../data/hulls';
import { holdHeight } from './bigHull';

const fighter = { length: HULLS.tieadvanced.metres };
const ground = (x) => 200 + 100 * Math.sin(x / 700);
const keel = holdHeight(ground, { x: 0, z: 0, heading: 0 }, { length: 1600, beam: 960 });
const carrier = { x: 0, z: 0, heading: 0, keel };

describe('the fighter launching from the hovering hull', () => {
  it('starts in the bay, drops clear of the keel, then lights its engines and hands over', () => {
    const seen = new Set();
    let last = launchAt(0, carrier, fighter);
    expect(last.phase).toBe('bay');
    expect(last.y).toBeGreaterThan(keel);
    for (let t = 0; t <= 20; t += 0.05) {
      const p = launchAt(t, carrier, fighter);
      seen.add(p.phase);
      expect(p.y).toBeLessThanOrEqual(last.y + 1e-9);
      if (p.engines) expect(p.y).toBeLessThanOrEqual(keel - LAUNCH.clear + 1e-6);
      last = p;
    }
    expect([...seen]).toEqual(['bay', 'drop', 'away']);
    expect(last.handOver).toBe(true);
    expect(last.y).toBeLessThan(keel - LAUNCH.clear);
  });

  it('then flies down to touchdown on the ground under it', () => {
    let t = 0;
    while (!launchAt(t, carrier, fighter).handOver) t += 0.1;
    const from = launchAt(t, carrier, fighter);
    const g = ground(from.x);
    const phases = [];
    for (let h = from.y; h >= g; h -= 2) phases.push(entryAt(h, { hull: fighter.length, ground: g }).phase);
    phases.push(entryAt(g, { hull: fighter.length, ground: g }).phase);
    expect(phases).toContain('flare');
    expect(phases.at(-1)).toBe('touchdown');
    expect(from.y - g).toBeLessThan(ENTRY.blue);
  });
});
