import { describe, expect, it } from 'vitest';
import { GATE_FRAG } from './crossingGate';

const UNIFORMS = ['uView', 'uTime', 'uMouth', 'uJoin', 'uIn', 'uOut', 'uHome', 'uSeed'];

describe('the Star Wars gates’ crossings’ picture', () => {
  it('takes every uniform the crossing’s scene sets', () => {
    for (const u of UNIFORMS) expect(GATE_FRAG).toMatch(new RegExp(`uniform \\w+ ${u};`));
  });

  it('draws the galaxy ahead going in, and the map’s gate ahead going home', () => {
    expect(GATE_FRAG).toMatch(/galaxyAhead\(/);
    expect(GATE_FRAG).toMatch(/galaxyBelow\(/);
    expect(GATE_FRAG).toMatch(/mapGate\(/);
  });

  it('writes its colour premultiplied, as the overlay blends it', () => {
    expect(GATE_FRAG).toMatch(/gl_FragColor = col \* uJoin;/);
  });
});
