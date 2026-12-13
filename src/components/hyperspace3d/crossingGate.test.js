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

  it('makes the far side and the fire only where they show (the mouth small, most of the screen is neither)', () => {
    expect(GATE_FRAG).toMatch(/if \(inMouth > 0\.0\) far = /);
    expect(GATE_FRAG).toMatch(/if \(abs\(r - uMouth\) < 4\.0 \* w\)/);
    expect(GATE_FRAG).toMatch(/if \(r >= uMouth && r - uMouth < 7\.0 \* reach\) flame = /);
  });

  it('writes its colour premultiplied, as the overlay blends it', () => {
    expect(GATE_FRAG).toMatch(/gl_FragColor = col \* uJoin;/);
  });
});
