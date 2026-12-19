import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TUNNEL_FRAG, TUNNEL_LOOK, tunnelUniforms } from './tunnel';

// Hyperspace’s own tunnel (tunnel.js): the films’ shades and the shader’s
// uniforms. The owner, 2026-12-10: “Improve the actual tunnel research how
// it looks and the shades of color etc”.

const shine = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe('hyperspace’s tunnel', () => {
  it('takes every uniform it is given, the look’s numbers and colours as they are', () => {
    const u = tunnelUniforms(TUNNEL_LOOK, new THREE.Vector2(1920, 1080));
    for (const name of Object.keys(u)) expect(TUNNEL_FRAG).toMatch(new RegExp(`uniform \\w+ ${name};`));
    expect(u.uRound.value).toBe(TUNNEL_LOOK.round);
    expect(u.uDeep.value.toArray()).toEqual(TUNNEL_LOOK.deep);
    expect(u.uViolet.value.toArray()).toEqual(TUNNEL_LOOK.violet);
    expect(u.uAmount.value).toBe(0);
    expect(u.uHole.value).toBe(0);
  });

  it('runs from near-black navy through ultramarine and azure to pale blue and a white heart, as the films’ do', () => {
    const { deep, mid, azure, pale, core } = TUNNEL_LOOK;
    const ramp = [deep, mid, azure, pale, core].map(shine);
    for (let i = 1; i < ramp.length; i++) expect(ramp[i]).toBeGreaterThan(ramp[i - 1]);
    expect(shine(deep)).toBeLessThan(0.02);
    // (blue throughout: Jedi's ultramarine, A New Hope's cool blue, bluest in the body)
    for (const c of [deep, mid, azure, pale]) {
      expect(c[2]).toBeGreaterThan(c[1]);
      expect(c[1]).toBeGreaterThanOrEqual(c[0]);
    }
    expect(mid[2] / (mid[0] + mid[1] + mid[2])).toBeGreaterThan(0.7);
  });

  it('has the odd lavender in it, Attack of the Clones’, red over green but still blue', () => {
    const [r, g, b] = TUNNEL_LOOK.violet;
    expect(r).toBeGreaterThan(g);
    expect(b).toBeGreaterThan(r);
  });

  it('wraps its foil round with no seam: a whole number of facets round it', () => {
    expect(Number.isInteger(TUNNEL_LOOK.round)).toBe(true);
    expect(TUNNEL_FRAG).toMatch(/mod\(i\.x \+ g\.x, n\)/);
  });

  it('turns slowly with minimal center wind and dissolves its far end organically on the way out', () => {
    expect(TUNNEL_LOOK.wind).toBe(0.025);
    expect(TUNNEL_LOOK.turn).toBeGreaterThan(0);
    expect(TUNNEL_LOOK.turn).toBeLessThan(1); // (Jedi's full turn in three seconds, 2.1 rad/s, is dizzying on a screen)
    expect(TUNNEL_LOOK.flow).toBeGreaterThan(0);
    expect(TUNNEL_FRAG).toMatch(/float open = uHole > 0\.0/);
    expect(TUNNEL_FRAG).toMatch(/smoothstep\(uHole - 0\.18, uHole \+ 0\.36, r \+ wave\)/);
    expect(TUNNEL_FRAG).toMatch(/if \(uVolOn <= 0\.5\)/);
  });
});
