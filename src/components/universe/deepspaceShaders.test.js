import { describe, expect, it } from 'vitest';
import { PHASE } from '../../lib/three/phase';
import { RING_FRAG, WORLD_FRAG } from './deepspaceShaders';
import { RING_THROUGH_GLSL } from '../../lib/three/ringShadow';

describe('a hand-made deep-space ring', () => {
  it('is lit by the phase: its thin parts brighter towards its star on either face', () => {
    expect(RING_FRAG).toContain('float hgPhase(float c, float g)');
    expect(RING_FRAG).toContain('float c = dot(-V, L);');
    expect(RING_FRAG).toContain(`phaseLift(c, ${PHASE.deep.g.toFixed(2)}, ${PHASE.deep.weight.toFixed(2)} * (1.0 - band.a))`);
    expect(RING_FRAG).toContain(`(1.0 - band.a) * phaseLift(c, ${PHASE.deep.g.toFixed(2)}, ${PHASE.deep.weight.toFixed(2)})`);
  });

  it('is near dark from its unlit face where it is thick', () => {
    expect(RING_FRAG).toMatch(/: 0\.10 \+ 0\.90 \* \(1\.0 - band\.a\)/);
    expect(RING_FRAG).not.toContain('0.25 + 0.75 * (1.0 - band.a)');
    // (every number written as a float, whatever PHASE holds: a whole one would be an int, which GLSL refuses here)
    expect(RING_FRAG).not.toMatch(/phaseLift\(c, \d+,/);
    // (and keeps its planet's shadow)
    expect(RING_FRAG).toContain('smoothstep(uRadius * 0.98, uRadius * 1.04, dc)');
  });
});

describe('a deep-space giant’s ring’s shadow on it (RING_SHADOW)', () => {
  it('takes the light through the ring by its slant, the same sum as the home worlds’ (lib/three/ringShadow.js)', () => {
    expect(WORLD_FRAG).toContain(RING_THROUGH_GLSL);
    expect(WORLD_FRAG).toContain('col *= ringThrough(textureLod(uRingTex, vec2(u, 0.5), 0.0).a, facing);');
    expect(WORLD_FRAG).not.toContain('.a * 0.8;');
  });
});
