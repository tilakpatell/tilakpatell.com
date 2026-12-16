import { describe, expect, it, vi } from 'vitest';

const made = vi.hoisted(() => ({ sizes: [] }));
vi.mock('three', async (orig) => {
  const three = await orig();
  class PMREMGenerator {
    fromScene(scene, sigma, near, far, options = {}) {
      made.sizes.push(options.size ?? 256);
      return { texture: {}, dispose() {} };
    }
    dispose() {}
  }
  return { ...three, PMREMGenerator };
});

describe('the environment space is made into', () => {
  it('is made at the size it is given, and at fromScene’s own 256 when none is', async () => {
    const { createSpaceEnvironment } = await import('./spaceEnvironment');
    createSpaceEnvironment({}, null).make();
    const ultra = createSpaceEnvironment({}, null, { joined: true, size: 512 });
    ultra.make();
    ultra.again();
    expect(made.sizes).toEqual([256, 512, 512]);
  });
});
