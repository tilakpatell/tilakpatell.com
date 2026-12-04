import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createSpeedFeel } from '../flight/speedFeel';
import { createSpeedFx } from './speedFx';
import { createBoostBurst, engineMiddle } from './boostBurst';

const DRIVE = { cruise: 3.3, boost: 12, top: 900 };

describe('how fast feels, drawn', () => {
  it('shows nothing at rest, the streaks at the boost and the lines only at super speed', () => {
    const fx = createSpeedFx({ rand: () => 0.5 });
    const feel = createSpeedFeel();
    const at = (speed) => {
      feel.reset();
      for (let i = 0; i < 240; i++) fx.update(1 / 60, feel.step({ ...DRIVE, speed, pressing: true, dt: 1 / 60 }));
      return { streaks: fx.streaks.lines.visible, lines: fx.lines.busy };
    };
    expect(at(0)).toEqual({ streaks: false, lines: false });
    expect(at(12)).toEqual({ streaks: true, lines: false });
    expect(at(900)).toEqual({ streaks: true, lines: true });
    expect(fx.busy).toBe(true);
    fx.dispose();
  });
  it('goes as the look says it isn’t shown (the map view, a jump)', () => {
    const fx = createSpeedFx();
    const feel = createSpeedFeel();
    const look = feel.step({ ...DRIVE, speed: 900, pressing: true, dt: 0.1 });
    fx.update(0.1, look);
    expect(fx.busy).toBe(true);
    fx.update(0.1, look, { shown: false });
    expect(fx.busy).toBe(false);
  });
  it('is one group for the camera, the streaks tinted by the ship', () => {
    const fx = createSpeedFx();
    const camera = new THREE.PerspectiveCamera();
    camera.add(fx.group);
    expect(fx.group.children).toHaveLength(2);
    fx.setTint('#8dff5a');
    const c = fx.streaks.lines.material.uniforms.uColor.value;
    expect(c.g).toBeGreaterThan(c.b);
    fx.dispose();
    expect(camera.children).toHaveLength(0);
  });
});

describe('the burst as a boost lights', () => {
  it('fires at the engines’ middle, a little behind them, and is gone in half a second', () => {
    const at = engineMiddle([{ at: new THREE.Vector3(-0.1, 0, 0.1) }, { at: new THREE.Vector3(0.1, 0, 0.1) }]);
    expect(at.toArray()).toEqual([0, 0, expect.closeTo(0.12, 9)]);
    const burst = createBoostBurst();
    const pivot = new THREE.Group();
    burst.fire(pivot, at, '#8dff5a', 1);
    expect(burst.mesh.parent).toBe(pivot);
    expect(burst.update(0.3)).toBe(true);
    expect(burst.update(0.3)).toBe(false);
    expect(burst.mesh.parent).toBe(null);
    burst.dispose();
  });
});
