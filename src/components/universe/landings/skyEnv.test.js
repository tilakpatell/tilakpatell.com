import { describe, expect, it } from 'vitest';
import { createSkyLight } from './skyEnv';
import { SKY_LIGHT, skyLevel } from './skyLight';

const COLOURS = { zenith: { r: 0.045, g: 0.212, b: 0.672 }, horizon: { r: 0.672, g: 0.791, b: 0.888 }, sun: { r: 1, g: 0.922, b: 0.76 } };
const sky = (over = {}) => ({ day: 1, colours: COLOURS, up: { x: 0, y: 1, z: 0 }, sun: { x: 0, y: 1, z: 0 }, ...over });
const SPACE = { name: 'space' };

function rig() {
  const scene = { environment: SPACE, environmentIntensity: 1 };
  const made = [];
  const make = { make: (state) => (made.push({ state, texture: { name: `sky${made.length}` }, gone: false, dispose() { this.gone = true; } }), made.at(-1)) };
  return { scene, made, light: createSkyLight({ renderer: null, scene, space: () => SPACE, make }) };
}

describe('the sky worn as the environment on foot', () => {
  it('leaves space’s where there is no day sky', () => {
    const { scene, made, light } = rig();
    expect(light.step(null, { key: 2.35 })).toBe(false);
    expect(light.step(sky({ day: SKY_LIGHT.from / 2 }), { key: 2.35 })).toBe(false);
    expect(scene.environment).toBe(SPACE);
    expect(made).toHaveLength(0);
  });
  it('wears the sky by day, at the strength the rule gives', () => {
    const { scene, made, light } = rig();
    expect(light.step(sky(), { key: 2.35, dt: 0.016 })).toBe(true);
    expect(scene.environment).toBe(made[0].texture);
    expect(scene.environmentIntensity).toBeCloseTo(skyLevel(COLOURS, 2.35), 9);
    expect(light.state()).toEqual({ on: true, level: scene.environmentIntensity, made: 1 });
  });
  it('fades with the day without being made again', () => {
    const { scene, made, light } = rig();
    light.step(sky(), { key: 2.35, dt: 0.016 });
    light.step(sky({ day: 0.5 }), { key: 2.35, dt: 5 });
    expect(made).toHaveLength(1);
    expect(scene.environmentIntensity).toBeCloseTo(skyLevel(COLOURS, 2.35) / 2, 9);
  });
  it('is made again as the sky moves, the old one freed, and no more than once in SKY_LIGHT.every', () => {
    const { scene, made, light } = rig();
    light.step(sky(), { key: 2.35, dt: 0.016 });
    const low = sky({ sun: { x: 1, y: 0, z: 0 } });
    light.step(low, { key: 2.35, dt: SKY_LIGHT.every / 2 });
    expect(made).toHaveLength(1);
    light.step(low, { key: 2.35, dt: SKY_LIGHT.every });
    expect(made).toHaveLength(2);
    expect(made[0].gone).toBe(true);
    expect(scene.environment).toBe(made[1].texture);
    // (the ground's light went down with the sun: what it sends up is the dome's alone)
    expect(made[1].state.sun).toEqual([1, 0, 0]);
  });
  it('gives space’s back, at full strength, when the day goes or you leave', () => {
    const { scene, made, light } = rig();
    light.step(sky(), { key: 2.35, dt: 0.016 });
    light.step(null, { key: 2.35, dt: 0.016 });
    expect(scene.environment).toBe(SPACE);
    expect(scene.environmentIntensity).toBe(1);
    light.step(sky(), { key: 2.35, dt: 0.016 });
    light.dispose();
    expect(scene.environment).toBe(SPACE);
    expect(made[0].gone).toBe(true);
  });
});
