import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import * as tsl from 'three/tsl';
import { SHADOW_LEVELS, createShadowNodes } from './shadownodes.js';

describe('the terrain\u2019s shadow as nodes', () => {
  it('gives the engine terrainSun and heightNode as nodes', () => {
    const sh = createShadowNodes({ THREE, tsl }, { level: 'low', spanM: 32000 });
    expect(sh.terrainSun(tsl.positionWorld).isNode).toBe(true);
    expect(sh.heightNode(tsl.positionWorld).isNode).toBe(true);
    expect(sh.targets.heights.width).toBe(SHADOW_LEVELS.low.size);
    sh.dispose();
  });

  it('every level marches the same way: Low draws a coarser field, never none', () => {
    expect(SHADOW_LEVELS.low.size).toBeGreaterThanOrEqual(256);
    expect(SHADOW_LEVELS.low.size).toBeLessThanOrEqual(SHADOW_LEVELS.ultra.size);
  });
});
