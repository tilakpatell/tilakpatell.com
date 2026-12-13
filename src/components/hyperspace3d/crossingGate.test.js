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

  it('makes the far side and the ring only where they show (the mouth small, most of the screen is neither)', () => {
    expect(GATE_FRAG).toMatch(/if \(inMouth > 0\.0\) far = /);
    expect(GATE_FRAG).toMatch(/if \(q > 0\.86 && q < 1\.9\)/);
  });

  it('swells the map’s gate’s ring in the pull, not a mouth on fire: hull, pylons, nodes, crackle and running lights', () => {
    const pull = GATE_FRAG.slice(GATE_FRAG.indexOf('// the gate’s ring round the mouth'), GATE_FRAG.lastIndexOf('// the way out'));
    for (const part of ['float hull', 'float pylon', 'float node', 'float arc', 'float blink']) expect(pull).toContain(part);
    expect(pull).not.toMatch(/flame|corona/);
    // (its numbers the map’s ring’s: galaxy/gateRing.js)
    expect(pull).toMatch(/step\(q, 1\.42\)/);
    expect(pull).toMatch(/step\(q, 1\.84\)/);
  });

  it('writes its colour premultiplied, as the overlay blends it', () => {
    expect(GATE_FRAG).toMatch(/gl_FragColor = col \* uJoin;/);
  });
});
