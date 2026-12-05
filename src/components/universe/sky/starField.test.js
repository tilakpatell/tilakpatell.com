import { describe, expect, it } from 'vitest';
import { reservedIn } from '../__fixtures__/glsl';
import { SECTOR } from '../../../lib/space/address';
import { STAR_FRAG, STAR_VERT, createStarField, starCount } from './starField';
import { STAR_CELL, STAR_LOOK, starCatalogue } from './stars';

describe('the star field', () => {
  it('is one draw of the catalogue, as many stars as the galaxy’s sky had a tier', () => {
    expect(['low', 'mid', 'high', 'ultra'].map((level) => starCount({ level }))).toEqual([3000, 7000, 12000, 12000]);
    expect(starCount({ small: true, level: 'ultra' })).toBe(3000);
    const f = createStarField({ small: true });
    expect(f.points.isPoints).toBe(true);
    expect(f.count).toBe(3000);
    const g = f.points.geometry;
    expect(g.attributes.position.count).toBe(3000);
    expect(Array.from(g.attributes.position.array.subarray(0, 30))).toEqual(Array.from(starCatalogue(3000).at.subarray(0, 30)));
    expect(g.attributes.aLook.itemSize).toBe(4);
    expect(g.attributes.aKind.itemSize).toBe(2);
    // (over the band, under everything else, never culled: its points are not where its buffer says)
    expect(f.points.renderOrder).toBe(-19);
    expect(f.points.frustumCulled).toBe(false);
    expect(f.points.material.name).toBe('sky.stars');
    expect(f.points.material.depthWrite).toBe(false);
    f.dispose();
  });

  it('is told the place in small numbers, the vantage and the pixels it is drawn at', () => {
    const f = createStarField({ small: true });
    const u = f.points.material.uniforms;
    f.setPlace([STAR_CELL * 2.25, -STAR_CELL * 0.5, 7 * SECTOR + 1e9 * STAR_CELL]);
    expect(u.uCam.value.x).toBeCloseTo(0.25, 6);
    expect(u.uCam.value.y).toBeCloseTo(0.5, 6);
    expect(u.uCell.value.toArray().slice(0, 2)).toEqual([2, -1]);
    for (const v of u.uCam.value.toArray()) expect(v >= 0 && v < 1).toBe(true);
    f.setVantage({ core: [0, 0, 1], near: 0.7, side: 0.2, inside: 0.1 });
    expect(u.uCore.value.toArray()).toEqual([0, 0, 1]);
    expect([u.uNear.value, u.uSide.value, u.uInside.value]).toEqual([0.7, 0.2, 0.1]);
    f.setRatio(0.75);
    expect(u.uDpr.value).toBe(0.75);
    f.dispose();
    f.dispose();
    f.setPlace([0, 0, 0]);
    expect(u.uCam.value.x).toBeCloseTo(0.25, 6);
  });

  it('draws with the numbers the pure half is tested with', () => {
    const d = createStarField({ small: true }).points.material.defines;
    expect(Number(d.STAR_LIGHT)).toBe(STAR_LOOK.light);
    expect([Number(d.STAR_FAR0), Number(d.STAR_FAR1)]).toEqual([...STAR_LOOK.far]);
    expect([Number(d.STAR_NEAR0), Number(d.STAR_NEAR1)]).toEqual([...STAR_LOOK.near]);
    expect([Number(d.STAR_B0), Number(d.STAR_B1), Number(d.STAR_B2)]).toEqual([...STAR_LOOK.bright]);
    expect([Number(d.STAR_S0), Number(d.STAR_S1), Number(d.STAR_S2)]).toEqual([...STAR_LOOK.size]);
    expect([Number(d.STAR_BIG0), Number(d.STAR_BIG1)]).toEqual([...STAR_LOOK.big]);
    // (every define a float in the GLSL: an int there fails to link on a strict driver)
    for (const v of Object.values(d)) expect(String(v)).toMatch(/\./);
    for (const name of Object.keys(d)) expect(STAR_VERT).toContain(name);
  });

  it('never draws a star under three pixels, and dims one too small for them rather than widening it', () => {
    expect(STAR_VERT).toContain('max(vWant, 3.0)');
    expect(STAR_FRAG).toContain('max(natural, 0.55)');
    expect(STAR_FRAG).toContain('natural / 0.55');
    // (and one with no light is put off the screen, not drawn black)
    expect(STAR_VERT).toContain('bright > 0.0 ?');
    for (const s of [STAR_VERT, STAR_FRAG]) expect(reservedIn(s)).toEqual([]);
  });
});
