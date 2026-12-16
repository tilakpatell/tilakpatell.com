import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as lighting from './lighting';

// The Sun lights the map once: as its key, which casts the ship's shadow and is what the film is metered for
// (lib/three/filmTone.js's exposureOf). A second light from the same star, with no shadow, fills every shade it
// should leave dark and puts sunlit paint on the film's shoulder (docs/decisions/2026-12-16-the-map-has-one-sun.md).
const scene = readFileSync(new URL('./scene.js', import.meta.url), 'utf8');

describe('the map has one Sun', () => {
  it('makes no point light of its own: the engines’ and the blasts’ are the pool’s (lib/three/light/lightPool.js)', () => {
    expect(scene).not.toMatch(/new THREE\.PointLight\(/);
  });

  it('makes two directional lights and no more: the key and the fill', () => {
    expect(scene.match(/new THREE\.DirectionalLight\(/g)).toHaveLength(2);
  });

  it('keeps no second light of the Sun’s in its rules', () => {
    expect(lighting.SUN_LIGHT).toBeUndefined();
    expect(lighting.STARS.filter((s) => s.id === 'sun')).toHaveLength(1);
  });

  it('meters the film for the key alone: a white face square on to the Sun is under white', async () => {
    const { exposureOf, film, unitOf } = await import('../../lib/three/filmTone');
    const white = film(unitOf(lighting.KEY) * exposureOf(lighting.KEY));
    expect(white).toBeGreaterThan(0.7);
    expect(white).toBeLessThan(0.8);
    // and with the light that stood beside it (1.77 of the same star), that face was past nine tenths
    expect(film(unitOf(lighting.KEY + 890 / 85 ** 1.4) * exposureOf(lighting.KEY))).toBeGreaterThan(0.87);
  });
});
