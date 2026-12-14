import { describe, expect, it } from 'vitest';
import { PHASE } from '../../../lib/three/phase';
import { RING, RING_FRAG, RING_VERT, createRingMaterial } from './ringLook';

describe('a generated planet’s ring', () => {
  it('is one program for every ring: its colours, its size and its star are uniforms', () => {
    const a = createRingMaterial({ colours: ['#ffffff', '#886655'], inner: 150, outer: 260, radius: 100, seed: 0.3 });
    const b = createRingMaterial({ colours: ['#aaccee', '#334455'], inner: 90, outer: 120, radius: 60, seed: 0.9 });
    expect(a.fragmentShader).toBe(b.fragmentShader);
    expect(a.fragmentShader).toBe(RING_FRAG);
    expect(a.vertexShader).toBe(RING_VERT);
    expect(a.uniforms.uInner.value).toBe(150);
    expect(a.uniforms.uRadius.value).toBe(100);
    // (a ring is whole and banded: the belt's dust is the same program at other numbers)
    expect([a.uniforms.uDim.value, a.uniforms.uBand.value]).toEqual([1, 1]);
    expect(a.uniforms.uSun.value.length()).toBeCloseTo(1, 9);
    expect(a.transparent).toBe(true);
    expect(a.depthWrite).toBe(false);
  });
  it('cuts no band with floor alone: each is smooth noise, the finer gone before a pixel holds one', () => {
    expect(RING_FRAG).toContain('dFdx(u)');
    // (the radius is taken at each pixel from where it is on the ring's plane: taken at the corners it kinks at every segment)
    expect(RING_FRAG).toContain('length(vAt)');
    expect(RING_VERT).not.toContain('length(position.xy)');
    for (const k of ['mid', 'fine']) expect(RING_FRAG, k).toContain(`smoothstep(0.04, 0.2, px * ${RING[k].toFixed(1)})`);
    expect(RING.fine).toBeGreaterThan(RING.mid);
    expect(RING.mid).toBeGreaterThan(RING.broad);
  });
  it('takes its planet’s shadow, and no side of its star’s', () => {
    expect(RING_FRAG).toContain('uRadius');
    expect(RING_FRAG).toContain('dot(rel, uSun)');
    expect(RING.shadow).toBeLessThan(0.2);
    // (and takes no side: its star is in its own plane, and the sign of which face it lights was noise, drawn as dashes)
    expect(RING_FRAG).not.toContain('step(0.0, dot(');
    expect(RING_VERT).not.toContain('vUp');
  });
  it('brightens towards its star and dims with it behind, by the phase’s lobe; a belt’s dust by the way to its middle', () => {
    expect(RING_FRAG).toContain('float hgPhase(float c, float g)');
    expect(RING_FRAG).toContain(`phaseLift(dot(-v, toSun), ${PHASE.ring.g}, ${PHASE.ring.weight} * ${RING.scatter} * (1.0 - 0.6 * b))`);
    expect(RING_FRAG).toContain('dot(uSun, uSun) > 0.0 ? uSun : normalize(vMid - vW');
    expect(RING_FRAG).not.toContain('pow(max(dot(-v, uSun)');
  });
});
