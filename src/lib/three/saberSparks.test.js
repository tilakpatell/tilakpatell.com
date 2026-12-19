import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { seeded } from '../seeded';
import { BURST, createSaberSparks, stepSpark, STREAK, streakTexture } from './saberSparks';

describe('the sparks', () => {
  it('fall, slow, bounce once off the floor and die', () => {
    const rng = seeded(4);
    const s = { p: [0, 1, 0], v: [1, 0, 0], life: 1, span: 4, bounced: false };
    const states = [];
    let peak = 0;
    for (let i = 0; i < 240; i++) {
      const was = Math.hypot(s.v[0], s.v[2]);
      const st = stepSpark(s, 1 / 120, rng);
      states.push(st);
      if (st === 'dead') break;
      if (st === 'live' && !s.bounced) expect(Math.hypot(s.v[0], s.v[2])).toBeLessThan(was); // drag
      expect(s.p[1]).toBeGreaterThanOrEqual(0.004 - 1e-9);
      if (s.bounced) peak = Math.max(peak, s.p[1]);
    }
    expect(states.filter((x) => x === 'bounced')).toHaveLength(1);
    // (from 1 m, a bounce of at most 45% of the speed: well under 0.25 m back up)
    expect(peak).toBeLessThan(0.25);
    expect(BURST.gravity).toBeCloseTo(9.81);
  });

  it('die on time', () => {
    const s = { p: [0, 5, 0], v: [0, 0, 0], life: 1, span: 0.5, bounced: false };
    let t = 0;
    while (stepSpark(s, 1 / 120, () => 0.5) !== 'dead') t += 1 / 120;
    expect(t).toBeCloseTo(0.5, 1);
  });

  it('are thrown, kept within their count, and gone with it', () => {
    const scene = new T.Scene();
    const fx = createSaberSparks(scene, { level: 'low', seed: 2 });
    fx.emit(new T.Vector3(0, 1, 0), new T.Vector3(0, 1, 0), 700, 4);
    expect(fx.live()).toBe(500);
    fx.fire(new T.Vector3(0, 1, 0), new T.Color(1, 1, 1), 9, 0.2);
    fx.clashFlash(new T.Vector3(0, 1.4, 0), new T.Color(1, 0.96, 0.85), 0.45, 0.16);
    fx.update(0.05, new T.PerspectiveCamera(50));
    expect(fx.live()).toBeGreaterThan(0);
    for (let i = 0; i < 400; i++) fx.update(1 / 60, null);
    expect(fx.live()).toBe(0);
    fx.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('lays a level streak beside a clash’s starburst, white along its middle row and dark at its ends', () => {
    const tex = streakTexture(64, 9);
    const at = (x, y) => tex.image.data[(y * 64 + x) * 4 + 3];
    expect(at(31, 4)).toBeGreaterThan(200);
    expect(at(31, 0)).toBeLessThan(at(31, 4) / 4);
    expect(at(0, 4)).toBeLessThan(10);
    expect(at(10, 4)).toBeLessThan(at(31, 4));
    tex.dispose();
    const scene = new T.Scene();
    const fx = createSaberSparks(scene, { level: 'low', seed: 4 });
    fx.clashFlash(new T.Vector3(0, 1.2, 0), new T.Color(1, 0.96, 0.85), 0.5, 0.16);
    const streaks = scene.children.filter((o) => o.isSprite && o.visible && o.scale.x > o.scale.y * 4);
    expect(streaks).toHaveLength(1);
    expect(streaks[0].scale.x).toBeCloseTo(0.5 * STREAK.wide, 5);
    expect(streaks[0].position.y).toBeCloseTo(1.2, 5);
    const wide = streaks[0].scale.y;
    fx.update(0.08, null);
    expect(streaks[0].scale.y).toBeLessThan(wide);
    for (let i = 0; i < 30; i++) fx.update(1 / 60, null);
    expect(streaks[0].visible).toBe(false);
    fx.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
