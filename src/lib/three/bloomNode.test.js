import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import * as tsl from 'three/tsl';
import { kneeOf, mipTints } from './bloom';
import { houseGlow } from './bloomNode';

const { uniform } = tsl;

// a stand-in with the faces of three's BloomNode that houseGlow touches
const glowNode = ({ threshold = 1, radius = 0.4 } = {}) => ({
  threshold: uniform(threshold),
  radius: uniform(radius),
  strength: uniform(1),
  highPassFn: null,
  bloomTintColors: Array.from({ length: 5 }, () => new THREE.Vector3(1, 1, 1)),
  updateBefore: vi.fn(() => 'drawn'),
});

describe('the house bloom on the node renderer', () => {
  it('gives a bloom node the house’s bright pass, with its knee and peak live', () => {
    const glow = houseGlow(tsl, glowNode({ threshold: 1.2 }));
    expect(typeof glow.highPassFn).toBe('function');
    expect(glow.knee.value).toBeCloseTo(kneeOf({ threshold: 1.2 }), 10);
    expect(glow.peak.value).toBe(4);
    const own = houseGlow(tsl, glowNode(), { knee: 0.25, peak: Infinity });
    expect(own.knee.value).toBe(0.25);
    expect(Number.isFinite(own.peak.value)).toBe(true);
  });

  it('tints its mips to fall away by the radius at once and before each frame, still drawing', () => {
    const node = glowNode({ radius: 0.5 });
    const draw = node.updateBefore;
    const glow = houseGlow(tsl, node);
    glow.bloomTintColors.forEach((t, i) => expect(t.x).toBeCloseTo(mipTints(0.5)[i], 10));
    glow.radius.value = 0.2;
    expect(glow.updateBefore({})).toBe('drawn');
    expect(draw).toHaveBeenCalledOnce();
    glow.bloomTintColors.forEach((t, i) => expect(t.x).toBeCloseTo(mipTints(0.2)[i], 10));
  });

  it('takes a look’s own falloff over the radius’s', () => {
    const glow = houseGlow(tsl, glowNode({ radius: 0 }), { falloff: [1, 0.6, 0.3, 0.12, 0.04] });
    glow.bloomTintColors.forEach((t, i) => expect(t.x).toBeCloseTo(mipTints(0, [1, 0.6, 0.3, 0.12, 0.04])[i], 10));
  });

  it('leaves a node that isn’t a bloom as it is', () => {
    expect(houseGlow(tsl, null)).toBe(null);
    const odd = { threshold: uniform(1) };
    expect(houseGlow(tsl, odd)).toBe(odd);
    expect(odd.highPassFn).toBeUndefined();
  });
});
