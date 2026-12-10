import { describe, expect, it, vi } from 'vitest';
import { ACT_BUFFER, FIRE_BUFFER, FIRE_GAP, canFire, footInput, stepPresses } from './presses';
import { arrive, newSim } from './sim';
import { LINKS } from './rules';

const step = (s, dt, fns) => {
  s.t += dt;
  stepPresses(s, dt, fns);
};
const run = (s, secs, fns, dt = 1 / 60) => {
  for (let t = 0; t < secs - 1e-9; t += dt) step(s, dt, fns);
};

describe('a key held through a door', () => {
  it('walks on once he’s out the other side', () => {
    const s = newSim();
    s.keys.add('up');
    expect(footInput(s.keys, s.stick, null, s.fading).fwd).toBe(1);
    s.fading = true;
    expect(footInput(s.keys, s.stick, null, s.fading).fwd).toBe(0);
    const door = LINKS.find((l) => l.id === 'house-door');
    arrive(s, door);
    s.fading = false;
    expect(s.area).toBe(door.to);
    expect(s.keys.has('up')).toBe(true);
    expect(footInput(s.keys, s.stick, null, s.fading).fwd).toBe(1);
  });
  it('keeps Shift’s run, and the stick and the pad add to the keys', () => {
    const s = newSim();
    s.keys.add('run').add('right');
    expect(footInput(s.keys, s.stick, null, false)).toEqual({ fwd: 0, side: 1, run: true });
    expect(footInput(new Set(), { x: 0, y: -1 }, null, false)).toEqual({ fwd: 1, side: 0, run: true });
    expect(footInput(new Set(), { x: 0, y: 0 }, { lx: 0.5, ly: 0, rb: false, lb: true }, false)).toEqual({ fwd: 0, side: 0.5, run: true });
  });
  it('puts him where the link says, the camera behind him', () => {
    const s = newSim();
    const portal = LINKS.find((l) => l.id === 'garage-portal');
    arrive(s, portal);
    expect(s.m.x).toBe(portal.arrive.x);
    expect(s.m.z).toBe(portal.arrive.z);
    expect(s.dragAt).toBe(s.t); // (out of a portal, the camera off to one side)
  });
});

describe('E pressed during a fade', () => {
  it('acts once, as the fade ends', () => {
    const s = newSim();
    const act = vi.fn();
    s.fading = true;
    s.presses.act.press();
    run(s, 0.26, { act, fire: () => {} });
    expect(act).not.toHaveBeenCalled();
    s.fading = false;
    step(s, 1 / 60, { act, fire: () => {} });
    expect(act).toHaveBeenCalledTimes(1);
    run(s, 1, { act, fire: () => {} });
    expect(act).toHaveBeenCalledTimes(1);
  });
  it('waits through the slower fade down a hatch', () => {
    const s = newSim();
    const act = vi.fn();
    s.fading = true;
    s.presses.act.press();
    run(s, 0.48, { act, fire: () => {} });
    s.fading = false;
    step(s, 1 / 60, { act, fire: () => {} });
    expect(act).toHaveBeenCalledTimes(1);
  });
  it('is let go if the fade outlasts the buffer (a slow load)', () => {
    const s = newSim();
    const act = vi.fn();
    s.fading = true;
    s.presses.act.press();
    run(s, ACT_BUFFER + 0.1, { act, fire: () => {} });
    s.fading = false;
    run(s, 0.5, { act, fire: () => {} });
    expect(act).not.toHaveBeenCalled();
  });
  it('waits while the cruiser sets down, too', () => {
    const s = newSim();
    const act = vi.fn();
    s.landing = true;
    s.presses.act.press();
    run(s, 0.2, { act, fire: () => {} });
    expect(act).not.toHaveBeenCalled();
    s.landing = false;
    step(s, 1 / 60, { act, fire: () => {} });
    expect(act).toHaveBeenCalledTimes(1);
  });
});

describe('F in a duel', () => {
  const duel = () => ({ ...newSim(), duel: { hp: 3, max: 3 }, firedAt: 0 });
  it('is ready once the gap since the last shot has passed', () => {
    const s = duel();
    s.t = FIRE_GAP - 0.01;
    expect(canFire(s)).toBe(false);
    s.t = FIRE_GAP;
    expect(canFire(s)).toBe(true);
    expect(canFire({ ...s, fading: true })).toBe(false);
    expect(canFire({ ...s, duel: null })).toBe(false);
  });
  it('pressed during the gap fires as it ends, once', () => {
    const s = duel();
    const fire = vi.fn(() => {
      s.firedAt = s.t;
    });
    s.t = FIRE_GAP - FIRE_BUFFER / 2;
    s.presses.fire.press();
    run(s, FIRE_BUFFER, { act: () => {}, fire });
    expect(fire).toHaveBeenCalledTimes(1);
    expect(s.firedAt).toBeGreaterThanOrEqual(FIRE_GAP);
    run(s, 1, { act: () => {}, fire });
    expect(fire).toHaveBeenCalledTimes(1);
  });
  it('pressed long before the gap ends is let go', () => {
    const s = duel();
    const fire = vi.fn();
    s.t = 0.05;
    s.presses.fire.press();
    run(s, 1, { act: () => {}, fire });
    expect(fire).not.toHaveBeenCalled();
  });
});
