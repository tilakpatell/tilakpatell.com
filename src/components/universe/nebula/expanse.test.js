import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { spaceColourAt } from '../../../lib/space/gas';
import { expanseNebulae, nebulaOf } from './expanse';
import { checkDesc } from './rules';

const W = { id: 'E:5,0:w0', kind: 'nebula', at: [400000, 0, -20000], size: 400, seed: 1n };

describe('the Expanse’s nebulae', () => {
  it('describes a wonder as a nebula at its own absolute place', () => {
    const d = nebulaOf(W);
    expect(d).toMatchObject({ id: 'E:5,0:w0', at: [400000, 0, -20000], r: 400, seed: 1n, form: 'cloud' });
    expect(d.colors[0]).toBe('#b48cff');
    expect(d.colors[1]).toMatch(/^#[0-9a-f]{6}$/);
    expect(nebulaOf(W)).toEqual(d);
    expect(() => checkDesc(d)).not.toThrow();
  });
  it('wears the colour of the space it lies in, whatever its seed; in the Core a hue of its own', () => {
    const field = spaceColourAt(W.at[0], W.at[2]);
    expect(field.glow).toBeGreaterThan(0.02);
    const d = nebulaOf(W);
    const hsl = (c) => c.getHSL({ h: 0, s: 0, l: 0 });
    const second = hsl(new THREE.Color(d.colors[1]));
    expect(second.h).toBeCloseTo(hsl(new THREE.Color().setRGB(...field.colour)).h, 2);
    expect(second.s).toBeCloseTo(0.7, 1);
    expect(nebulaOf({ ...W, seed: 2n }).colors[1]).toBe(d.colors[1]);
    // (somewhere else, another colour: a place of another kind's light)
    const kinds = new Set();
    for (let i = 1; i < 12; i++) kinds.add(nebulaOf({ ...W, at: [i * 400000, 0, i * -250000] }).colors[1]);
    expect(kinds.size).toBeGreaterThan(3);
    const core = { ...W, at: [20000, 0, 10000] };
    expect(spaceColourAt(20000, 10000).glow).toBe(0);
    expect(nebulaOf(core).colors[1]).not.toBe(nebulaOf({ ...core, seed: 2n }).colors[1]);
  });
  it('hands each to the renderer and takes it back once', () => {
    let h = 0;
    const nebulae = { add: vi.fn(() => ++h), remove: vi.fn() };
    const draw = expanseNebulae(nebulae);
    const a = draw(W);
    expect(nebulae.add).toHaveBeenCalledWith(nebulaOf(W));
    expect(a.object.isObject3D).toBe(true);
    expect(a.object.children).toHaveLength(0);
    a.dispose();
    expect(nebulae.remove).toHaveBeenCalledWith(1);
  });
});
