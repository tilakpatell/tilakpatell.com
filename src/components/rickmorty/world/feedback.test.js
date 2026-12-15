import { describe, expect, it, vi } from 'vitest';
import { FEEDBACK, STRIDE, feedback, stepsOver } from './feedback';
import * as gameAudio from '../../games/gameAudio';
import { createFeel } from '../../../lib/three/feel';

describe('what each thing feels like', () => {
  it('names only sounds gameAudio already has', () => {
    for (const [kind, f] of Object.entries(FEEDBACK)) if (f.sound) expect(typeof gameAudio[f.sound], kind).toBe('function');
  });
  it('steps with a soft footstep of its own, not the clock’s tick, and makes no noise with no sound to make it', () => {
    expect(FEEDBACK.step.sound).toBe('footstep');
    expect(FEEDBACK.step.sound).not.toBe('tick');
    expect(() => gameAudio.footstep()).not.toThrow();
  });
  it('gives a patrol’s fall a hitstop and an FOV punch, and nothing else one', () => {
    expect(FEEDBACK.down.hitstop).toBeGreaterThan(0);
    expect(FEEDBACK.down.punch).toBeGreaterThan(0);
    for (const [kind, f] of Object.entries(FEEDBACK)) if (kind !== 'down') expect(f.hitstop ?? 0, kind).toBe(0);
  });
});

describe('footsteps', () => {
  it('fall one a stride, the distance between kept for the next', () => {
    let r = stepsOver(0, 0.5, STRIDE.walk);
    expect(r.n).toBe(0);
    r = stepsOver(r.carried, STRIDE.walk, STRIDE.walk);
    expect(r.n).toBe(1);
    expect(r.carried).toBeCloseTo(0.5, 12);
    expect(stepsOver(0, STRIDE.run * 3 + 0.1, STRIDE.run).n).toBe(3);
  });
  it('come no more than a few a second, walking or running', () => {
    expect(3.6 / STRIDE.walk).toBeLessThan(4);
    expect(7 / STRIDE.run).toBeLessThan(5);
  });
});

describe('feedback(kind)', () => {
  it('plays the sound, shakes, stops and punches through the world, rumbles a pad and buzzes a tablet', () => {
    const sound = vi.fn();
    const api = { shake: vi.fn(), hitstop: vi.fn(), punch: vi.fn() };
    const playEffect = vi.fn();
    const vibrate = vi.fn();
    feedback('down', { sound, api, pads: [{ connected: true, vibrationActuator: { playEffect } }], vibrate, touch: true });
    expect(sound).toHaveBeenCalledWith(FEEDBACK.down.sound);
    expect(api.hitstop).toHaveBeenCalledWith(FEEDBACK.down.hitstop);
    expect(api.punch).toHaveBeenCalledWith(FEEDBACK.down.punch);
    expect(playEffect).toHaveBeenCalledWith('dual-rumble', expect.objectContaining({ duration: FEEDBACK.down.rumble[2] }));
    expect(vibrate).toHaveBeenCalledWith(FEEDBACK.down.vibrate);
  });
  it('buzzes only on touch, and does nothing for a kind it doesn’t know, or with nothing to play it on', () => {
    const vibrate = vi.fn();
    feedback('hit', { sound: () => {}, api: null, pads: [], vibrate, touch: false });
    expect(vibrate).not.toHaveBeenCalled();
    expect(() => feedback('nonsense', {})).not.toThrow();
    expect(() => feedback('hit', {})).not.toThrow();
  });
});

describe('a patrol’s fall through the world’s feel', () => {
  const camera = () => ({ fov: 60, position: { x: 0, y: 0, z: 0 }, rotation: { z: 0 }, updateProjectionMatrix() {} });
  it('slows the sim for its hitstop and no longer: the slowed time is capped at the hitstop', () => {
    const feel = createFeel({ calm: false });
    feel.hitstop(FEEDBACK.down.hitstop);
    let slowed = 0;
    let frames = 0;
    for (let i = 0; i < 60; i++) {
      const k = feel.timeScale(1 / 60);
      if (k < 1) slowed += 1 / 60;
      frames++;
    }
    expect(slowed).toBeLessThanOrEqual(FEEDBACK.down.hitstop / 1000 + 1e-9);
    expect(slowed).toBeGreaterThan(0);
    expect(feel.timeScale(1 / 60)).toBe(1);
    expect(frames).toBe(60);
  });
  it('under reduced motion, a hitstop and a punch change no pixels: the camera stays where it was', () => {
    const feel = createFeel({ calm: true });
    const cam = camera();
    feel.hitstop(FEEDBACK.down.hitstop);
    feel.punch(FEEDBACK.down.punch);
    feel.trauma(FEEDBACK.down.shake);
    for (let i = 0; i < 30; i++) feel.update(1 / 60, cam);
    expect(cam).toMatchObject({ fov: 60, position: { x: 0, y: 0, z: 0 }, rotation: { z: 0 } });
  });
});

describe('the ground underfoot', () => {
  it('is soft only at places the dial or the map has', async () => {
    const { SOFT_GROUND } = await import('./feedback');
    const { DESTINATIONS } = await import('./dimensions/destinations');
    const ids = new Set(DESTINATIONS.map((d) => d.id));
    for (const id of SOFT_GROUND) expect(ids.has(id), id).toBe(true);
    expect(SOFT_GROUND.has('garage')).toBe(false);
  });
});
