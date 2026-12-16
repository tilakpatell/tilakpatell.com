// The new worlds' pictures (./own-world-shots.mjs): where the ship is put for each.
import { describe, expect, it } from 'vitest';
import '../src/lib/space/astraSwitches.js';
import { clearSpot, posesOf } from './own-world-shots.mjs';
import { planetSpecOf } from '../src/lib/land/flight/planetSpec.js';

const spec = planetSpecOf('kelvane', { asAstra: true });
const partsAt = (id) => spec.landmarks.filter((l) => l.at === id).flatMap((l) => l.parts);
const from = (pose, id) => {
  const p = spec.pois.find((q) => q.id === id);
  return Math.hypot(pose.ship.x - p.at[0], pose.ship.z - p.at[1]);
};

describe('where the ship stands for a picture', () => {
  it('finds room among a place laid out by hand, clear of every thing in it', () => {
    const parts = partsAt('cutting-works');
    const at = clearSpot(parts, { from: 0, near: 15, far: 40 });
    expect(at.clear).toBeGreaterThanOrEqual(12);
    const x = Math.sin(at.bearing) * at.back, z = Math.cos(at.bearing) * at.back;
    for (const q of parts) for (const [sx, sz] of q.spots ?? []) expect(Math.hypot(sx - x, sz - z) - q.metres / 2).toBeGreaterThanOrEqual(at.clear - 1e-6);
  });

  it('counts what stands in a place’s middle as a thing', () => {
    const at = clearSpot([{ centre: true, metres: 40 }], { from: 0, near: 5, far: 10 });
    expect(at.clear).toBeLessThan(0);
  });

  it('pictures the camp from inside it, and a station with no room inside it only from outside', () => {
    const names = posesOf(spec, { views: ['near'] }).map((p) => p.name);
    expect(names).toContain('cutting-works-inside');
    expect(names).not.toContain('lantern-station-inside');
  });

  it('stands the ship two widths back from the thing in a place’s middle', () => {
    const poses = posesOf(spec, { views: ['near'] });
    for (const id of ['lantern-station', 'glass-garden']) {
      const middle = Math.max(...partsAt(id).filter((q) => q.centre).map((q) => q.metres));
      expect(from(poses.find((p) => p.name === `${id}-near`), id)).toBeGreaterThanOrEqual(middle * 2);
    }
  });
});
