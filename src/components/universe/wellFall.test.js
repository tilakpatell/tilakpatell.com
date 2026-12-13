import { describe, expect, it } from 'vitest';
import { MAW, wellOf } from './maw';
import { fallShape, pullFrom, wellStep } from './wellFall';

const [cx, cy, cz] = MAW.at;
const body = (d) => ({ pos: { x: cx + d, y: cy, z: cz }, vel: { x: 0, y: 0, z: 0 } });
const away = (b, at = MAW.at) => Math.hypot(b.pos.x - at[0], b.pos.y - at[1], b.pos.z - at[2]);

describe('what else a black hole takes', () => {
  const wellAt = pullFrom();

  it('leaves alone what is out of its reach', () => {
    const b = body(MAW.reach + 10);
    expect(wellStep(b, wellAt, 1 / 60)).toBeNull();
    expect(b.pos.x).toBe(cx + MAW.reach + 10);
  });

  it('carries in what is within it, and it flies on', () => {
    const b = body(MAW.capture * 1.3);
    const d0 = away(b);
    expect(wellStep(b, wellAt, 0.5)).toBe('pulled');
    expect(away(b)).toBeLessThan(d0);
    expect(b.falling).toBeUndefined();
  });

  it('past its point of no return it falls: round and in, stretched, fading at the horizon, then gone', () => {
    const b = body(MAW.capture - 1);
    expect(wellStep(b, wellAt, 1 / 60)).toBe('falling');
    let fate = 'falling';
    let t = 0;
    let closest = Infinity;
    let stretched = 0;
    let fastest = 0;
    for (; fate === 'falling' && t < 10; t += 1 / 30) {
      fate = wellStep(b, wellAt, 1 / 30);
      fastest = Math.max(fastest, Math.hypot(b.vel.x, b.vel.y, b.vel.z));
      closest = Math.min(closest, away(b));
      stretched = Math.max(stretched, fallShape(b.falling).stretch);
    }
    expect(fate).toBe('gone');
    expect(t).toBeGreaterThan(MAW.horizon - 0.1); // (as long as yours takes)
    expect(t).toBeLessThan(MAW.horizon + 0.2);
    expect(closest).toBeLessThan(MAW.shadow * 1.2); // (down to the shadow's edge)
    expect(closest).toBeGreaterThan(MAW.shadow); // (never through it, seen from outside)
    expect(stretched).toBeGreaterThan(4);
    expect(fallShape(b.falling).shrink).toBeLessThan(0.25);
    // (its nose along the way it's going: faster and faster as it closes, as yours does)
    expect(fastest).toBeGreaterThan(MAW.pull);
  });

  it('finds a generated black hole\'s pull as the Maw\'s, by its own size', () => {
    const at = [MAW.at[0] + 50000, MAW.at[1], MAW.at[2]];
    const well = wellOf({ id: 'h1', at, r: 40, axis: [0, 1, 0] });
    const near = pullFrom(() => [well]);
    const b = { pos: { x: at[0] + well.capture - 1, y: at[1], z: at[2] }, vel: { x: 0, y: 0, z: 0 } };
    expect(pullFrom()(b.pos.x, b.pos.y, b.pos.z)).toBeNull(); // (the Maw's is nowhere near)
    expect(wellStep(b, near, 1 / 60)).toBe('falling');
    expect(b.falling.fall.well).toBe(well);
  });
});
