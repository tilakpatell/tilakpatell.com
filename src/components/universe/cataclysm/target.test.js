import { describe, expect, it } from 'vitest';
import { CONE, bySize, boilTime, feel, liftPoint, offNose, pickTarget, towPoint } from './target';

const body = (id, at, radius, more = {}) => ({ row: { id, radius }, solid: { at }, gone: false, ready: true, ...more });
const NOSE = [0, 0, -1];

describe('the planet powers’ aim', () => {
  it('takes the world the nose is on, and none behind or out of range', () => {
    const near = body('a', [0, 0, -500], 40);
    const off = body('b', [600, 0, -500], 40);
    const behind = body('c', [0, 0, 500], 40);
    const far = body('d', [0, 0, -9000], 40);
    expect(pickTarget([off, behind, far, near], [0, 0, 0], NOSE, 2600)).toBe(near);
    expect(pickTarget([off, behind, far], [0, 0, 0], NOSE, 2600)).toBe(null);
  });

  it('leaves out a world gone or not yet shown', () => {
    expect(pickTarget([body('a', [0, 0, -500], 40, { gone: true })], [0, 0, 0], NOSE, 2600)).toBe(null);
    expect(pickTarget([body('a', [0, 0, -500], 40, { ready: false })], [0, 0, 0], NOSE, 2600)).toBe(null);
  });

  it('counts the nose on a world while it is within the cone of its edge', () => {
    expect(offNose([0, 0, 0], NOSE, [0, 0, -500], 40)).toBe(0);
    const edge = Math.asin(40 / 500);
    const at = [Math.sin(edge + CONE * 0.5) * 500, 0, -Math.cos(edge + CONE * 0.5) * 500];
    expect(offNose([0, 0, 0], NOSE, at, 40)).toBeCloseTo(CONE * 0.5, 2);
    expect(pickTarget([body('a', at, 40)], [0, 0, 0], NOSE, 2600)).not.toBe(null);
  });
});

describe('where a held world goes', () => {
  it('carries Luke’s world ahead of the nose, drawn in but no nearer than its reach', () => {
    expect(liftPoint([0, 0, 0], NOSE, 40, 1000, 0)).toEqual([0, 0, -1000]);
    expect(liftPoint([0, 0, 0], NOSE, 40, 1000, 5)[2]).toBeCloseTo(-800);
    expect(liftPoint([0, 0, 0], NOSE, 40, 1000, 60)[2]).toBeCloseTo(-104);
  });

  it('holds Walt’s world on the line to it, its gap off the RV', () => {
    const p = towPoint([0, 0, 0], [0, 0, 1000], 40, 50);
    expect(p[2]).toBeCloseTo(90);
  });
});

describe('a world’s size', () => {
  it('takes longer to boil the bigger it is, within bounds', () => {
    expect(boilTime(40, 8)).toBe(8);
    expect(boilTime(10, 8)).toBeCloseTo(5.6);
    expect(boilTime(400, 8)).toBe(16);
  });

  it('answers less to a blow the bigger it is', () => {
    expect(bySize(6, 20)).toBe(6);
    expect(bySize(6, 140)).toBeLessThan(3);
    expect(bySize(6, 2, 0.3, 1.5)).toBe(9);
  });

  it('is felt less the further off a blow is', () => {
    const near = feel(200, 40);
    const far = feel(4000, 40);
    expect(near.k).toBeGreaterThan(far.k);
    expect(near.shake).toBeGreaterThan(0.5);
    expect(far.shake).toBe(0);
    expect(feel(50000, 40).k).toBe(0);
  });
});
