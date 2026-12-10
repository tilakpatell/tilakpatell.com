import { describe, expect, it } from 'vitest';
import { REALITIES, RIFT_FRAG } from './crossingRift';
import { BUBBLE_PALETTES } from '../curve/bubbles';

const UNIFORMS = ['uView', 'uTime', 'uMouth', 'uJoin', 'uIn', 'uOut', 'uHome', 'uSeed'];

describe('the Rick and Morty crossings’ picture', () => {
  it('paints the Curve’s realities as its wall does', () => {
    expect(REALITIES).toEqual(BUBBLE_PALETTES.map((p) => [p.a, p.b, p.rim]));
  });

  it('takes every uniform the crossing’s scene sets', () => {
    for (const u of UNIFORMS) expect(RIFT_FRAG).toMatch(new RegExp(`uniform \\w+ ${u};`));
  });

  it('has each reality’s colours written into it', () => {
    // (sRGB to the shader's linear, three places each)
    expect(RIFT_FRAG.match(/if \(i < \d\.5\) return vec3/g)).toHaveLength(REALITIES.length * 3);
  });
});
