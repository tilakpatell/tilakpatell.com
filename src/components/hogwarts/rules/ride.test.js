import { describe, expect, it } from 'vitest';
import { DISMOUNT_T, MOUNT, MOUNT_T, newRide, partOf, partsOf, poseOf, stepRide } from './ride';

// the ride stepped a frame at a time for t seconds, its poses gathered
function run(r, t, dt = 1 / 60) {
  const poses = [];
  for (let s = 0; s < t - 1e-9; s += dt) {
    r = stepRide(r, dt);
    poses.push(poseOf(r));
  }
  return { r, poses };
}
const KEYS = ['hand', 'astride', 'lift', 'lay', 'crouch'];

describe('getting on and off a broom', () => {
  it('a mount ends riding, a dismount off, each in its own time', () => {
    expect(run(newRide('mount'), MOUNT_T - 0.05).r.phase).toBe('mount');
    expect(run(newRide('mount'), MOUNT_T + 0.02).r.phase).toBe('ride');
    expect(run(newRide('dismount'), DISMOUNT_T - 0.05).r.phase).toBe('dismount');
    expect(run(newRide('dismount'), DISMOUNT_T + 0.02).r.phase).toBe('off');
    // riding and off stay as they are
    expect(stepRide(newRide('ride'), 5).phase).toBe('ride');
    expect(stepRide(newRide('off'), 5).phase).toBe('off');
  });
  it('under a second and a quarter each way: getting on is no cutscene', () => {
    expect(MOUNT_T).toBeLessThanOrEqual(1.25);
    expect(DISMOUNT_T).toBeLessThanOrEqual(1.25);
  });
  it('every part stays in 0…1, the keys held until you are up', () => {
    for (const phase of ['mount', 'dismount']) {
      for (const p of run(newRide(phase), 1.5).poses) for (const k of KEYS) {
        expect(p[k]).toBeGreaterThanOrEqual(0);
        expect(p[k]).toBeLessThanOrEqual(1);
      }
    }
    expect(poseOf(newRide('mount')).held).toBe(true);
    expect(poseOf(newRide('ride')).held).toBe(false);
  });
  it('on: the broom to your hand first, then astride, then up; never up before astride', () => {
    const { poses } = run(newRide('mount'), MOUNT_T);
    let last = { hand: 0, astride: 0, lift: 0 };
    for (const p of poses) {
      // (each only ever rises, in its turn)
      expect(p.hand).toBeGreaterThanOrEqual(last.hand - 1e-12);
      expect(p.astride).toBeGreaterThanOrEqual(last.astride - 1e-12);
      expect(p.lift).toBeGreaterThanOrEqual(last.lift - 1e-12);
      if (p.astride > 0) expect(p.hand).toBe(1);
      if (p.lift > 0) expect(p.astride).toBe(1);
      last = p;
    }
    // it begins standing with the broom where it lay, and ends riding
    expect(poseOf(newRide('mount'))).toMatchObject({ hand: 0, astride: 0, lift: 0 });
    expect(poseOf(stepRide(newRide('mount'), MOUNT_T))).toMatchObject({ hand: 1, astride: 1, lift: 1, held: false });
  });
  it('the push off crouches first and is straight again by the time it is up', () => {
    const at = (t) => poseOf({ phase: 'mount', t });
    const b = MOUNT.hand + MOUNT.astride;
    expect(at(b - 0.01).crouch).toBe(0);
    expect(at(b + MOUNT.lift * 0.22).crouch).toBeGreaterThan(0.9);
    expect(at(b + MOUNT.lift * 0.5).crouch).toBe(0);
  });
  it('off: feet down, stand, the broom out to your hand, then laid down, in that order', () => {
    const { poses } = run(newRide('dismount'), DISMOUNT_T);
    let last = { lift: 1, astride: 1, hand: 1, lay: 0 };
    for (const p of poses) {
      expect(p.lift).toBeLessThanOrEqual(last.lift + 1e-12);
      expect(p.astride).toBeLessThanOrEqual(last.astride + 1e-12);
      expect(p.hand).toBeLessThanOrEqual(last.hand + 1e-12);
      expect(p.lay).toBeGreaterThanOrEqual(last.lay - 1e-12);
      if (p.astride < 1) expect(p.lift).toBe(0);
      if (p.hand < 1) expect(p.astride).toBe(0);
      if (p.lay > 0) expect(p.hand).toBe(0);
      last = p;
    }
    expect(poseOf(newRide('dismount'))).toMatchObject({ lift: 1, astride: 1, hand: 1, lay: 0 });
  });
  it('a part, eased: nothing before it, all of it after, half way at its middle', () => {
    expect(partOf(0, 1, 2)).toBe(0);
    expect(partOf(3, 1, 2)).toBe(1);
    expect(partOf(1.5, 1, 2)).toBeCloseTo(0.5);
    // a part of no length is a step
    expect(partOf(1, 1, 1)).toBe(1);
    expect(partOf(0.9, 1, 1)).toBe(0);
  });
});

describe('what the drawing moves', () => {
  it('riding: the broom under you in both hands, the feet up; standing off it, none of it', () => {
    expect(partsOf(newRide('ride'))).toEqual({ held: 1, under: 1, astride: 1, lift: 1, crouch: 0, left: 1, right: 1 });
    expect(partsOf(newRide('mount'))).toMatchObject({ held: 0, under: 0, astride: 0, lift: 0, left: 0, right: 0 });
  });
  it('the broom goes lying → hand → under you getting on, and back the same way getting off', () => {
    for (const phase of ['mount', 'dismount']) {
      const { poses } = run(newRide(phase), phase === 'mount' ? MOUNT_T : DISMOUNT_T);
      const parts = [];
      for (let t = 0; t < (phase === 'mount' ? MOUNT_T : DISMOUNT_T); t += 1 / 60) parts.push(partsOf({ phase, t }));
      expect(poses.length).toBeGreaterThan(0);
      for (const p of parts) {
        // (never under you unless it is in your hand)
        if (p.under > 0) expect(p.held).toBe(1);
        // (the right hand holds it all the while it is in your hand; the left only once it is under you)
        expect(p.right).toBe(p.held);
        expect(p.left).toBeLessThanOrEqual(p.under + 1e-12);
      }
    }
    // getting off ends with it laid down and out of your hands
    expect(partsOf({ phase: 'dismount', t: DISMOUNT_T - 1e-6 })).toMatchObject({ under: 0, left: 0, astride: 0, lift: 0 });
    expect(partsOf({ phase: 'dismount', t: DISMOUNT_T - 1e-6 }).held).toBeLessThan(0.01);
  });
});
