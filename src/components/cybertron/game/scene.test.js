import { describe, expect, it, vi } from 'vitest';
import { DirectionalLight, PCFShadowMap, ShaderLib, VSMShadowMap } from 'three';
import { budget } from '../../../lib/device';
import { createGame } from './scene';
import { cityShadow, platedShader } from './stage/common';

vi.mock('../../../lib/device', async (load) => {
  const actual = await load();
  return { ...actual, budget: vi.fn(actual.budget), device: () => ({ tier: 'high', detail: 'ultra', why: [] }) };
});

vi.mock('three', async (load) => ({
  ...(await load()),
  PMREMGenerator: class {
    fromScene() { return { texture: {}, dispose() {} }; }
    dispose() {}
  },
}));

vi.mock('../../universe/post', () => ({ createPost: () => ({}) }));

describe('Cybertron’s shadows', () => {
  it.each([['low', 'low'], ['mid', 'mid'], ['high', 'ultra'], ['ultra', 'ultra']])('borrows the renderer’s shadow map at %s and restores it', async (tier, level) => {
    budget.mockClear();
    const renderer = { shadowMap: { enabled: false, type: VSMShadowMap } };
    const api = await createGame({ renderer }, { tier });
    expect(budget).toHaveBeenCalledWith(level);
    expect(renderer.shadowMap).toEqual({ enabled: true, type: PCFShadowMap });
    api.dispose();
    expect(renderer.shadowMap).toEqual({ enabled: false, type: VSMShadowMap });
  });

  it.each([['low', 512], ['mid', 1024], ['high', 2048], ['ultra', 4096]])('draws the city’s %s map at its budgeted size', (tier, size) => {
    const moon = new DirectionalLight();
    moon.position.set(-300, 420, -500);
    const direction = moon.position.clone();
    const follow = cityShadow(moon, budget(tier));
    expect(moon.castShadow).toBe(true);
    expect(moon.shadow.mapSize.toArray()).toEqual([size, size]);
    expect(moon.shadow.camera.left).toBe(-120);
    follow({ x: 0, z: -240 });
    expect(moon.target.position.toArray()).toEqual([0, 0, -240]);
    expect(moon.position.clone().sub(moon.target.position)).toEqual(direction);
  });

  it('keeps the live city pass off when the budget disables shadows', () => {
    const moon = new DirectionalLight();
    expect(cityShadow(moon, { shadows: false })).toBeNull();
    expect(moon.castShadow).toBe(false);
  });
});

it('varies the existing standard roughness only for the slits and roads', () => {
  const { fragmentShader } = platedShader(ShaderLib.standard);
  expect(fragmentShader).toMatch(/#include <roughnessmap_fragment>\s+#if defined\(CY_SLITS\) \|\| defined\(CY_ROADS\)/);
  expect(fragmentShader).toContain('roughnessFactor = clamp');
});
