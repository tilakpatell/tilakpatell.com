import { describe, expect, it } from 'vitest';
import { GATE_FRAG } from './crossingGate';

const UNIFORMS = ['uView', 'uTime', 'uMouth', 'uShot', 'uJoin', 'uIn', 'uOut', 'uHome', 'uSeed'];

describe('the Star Wars gates’ crossings’ picture', () => {
  it('takes every uniform the crossing’s scene sets', () => {
    for (const u of UNIFORMS) expect(GATE_FRAG).toMatch(new RegExp(`uniform \\w+ ${u};`));
  });

  it('draws the matching hyperspace mouth inside the gate, never galaxyAhead', () => {
    expect(GATE_FRAG).toMatch(/hyperspaceMouth\(/);
    expect(GATE_FRAG).not.toMatch(/galaxyAhead\(/);
    expect(GATE_FRAG).toMatch(/pull = clamp\(\(uMouth - uShot\) \/ 1\.4/);
  });

  it('makes the far side and the ring only where they show (the mouth small, most of the screen is neither)', () => {
    expect(GATE_FRAG).toMatch(/if \(inMouth > 0\.0\) far = /);
    expect(GATE_FRAG).toMatch(/if \(q > 0\.86 && q < 1\.9\)/);
  });

  it('swells the map’s gate’s ring with antialiased edges, flowing plasma and restrained HDR', () => {
    const pull = GATE_FRAG.slice(GATE_FRAG.indexOf('// the gate’s ring round the mouth'), GATE_FRAG.indexOf('void main()'));
    for (const part of ['float hull', 'float pylon', 'float node', 'float arc', 'float blink']) expect(pull).toContain(part);
    expect(pull).not.toMatch(/flame|corona|floor\(uTime/);
    // (antialiased pixel-width smoothstep edges at the ring's outer rim 1.42 and pylon tip 1.84)
    expect(pull).toMatch(/smoothstep\(1\.42 \+ px, 1\.42 - px, q\)/);
    expect(pull).toMatch(/smoothstep\(1\.84 \+ px, 1\.84 - px, q\)/);
    expect(GATE_FRAG).not.toMatch(/K = 150/);
  });

  it('writes its colour premultiplied, as the overlay blends it', () => {
    expect(GATE_FRAG).toMatch(/gl_FragColor = col \* uJoin;/);
  });
});
