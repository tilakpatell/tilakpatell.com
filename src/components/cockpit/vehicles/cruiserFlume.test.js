import { describe, expect, it } from 'vitest';
import { FLUME, GOO_LIGHT, flumeAt, flumeLook } from './cruiserFlume';
import { plan } from '../timeline';

const P = plan('cruiser');
const fresh = () => ({ in: 0, cut: null });

describe('the cruiser’s way through its portal', () => {
  it('with no cruise, dives at the launch’s own time and never goes into the flume', () => {
    const s = fresh();
    for (const lt of [0, 1500, 2900, 3200, 3300]) expect(flumeAt(s, { launching: true, lt, plan: P })).toEqual({ at: lt, through: false, exit: 0 });
    expect(flumeAt(s, { launching: false, lt: 0, plan: P }).through).toBe(false);
  });

  it('in a cruise, dives on at the launch’s pace from where its time stands, then is through', () => {
    const s = fresh();
    const span = P.peak - P.cruise;
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: 0 })).toEqual({ at: P.cruise, through: false, exit: 0 });
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: span / 2 }).at).toBe(P.cruise + span / 2);
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: span }).through).toBe(true);
    // (and stays through, the far mouth still far)
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: 9000 })).toEqual({ at: P.peak, through: true, exit: 0 });
  });

  it('after a cruise it was through, brings the far mouth in from nothing to all of it at the flash', () => {
    const s = fresh();
    flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: 5000 });
    const at = (lt) => flumeAt(s, { launching: true, lt, plan: P, cruised: true });
    expect(at(P.cruise).exit).toBe(0);
    expect(at((P.cruise + P.peak) / 2).exit).toBeCloseTo(0.5);
    expect(at(P.peak)).toEqual({ at: P.peak, through: true, exit: 1 });
  });

  it('after a cruise over before it got through, finishes the dive from where it got to, with no jump back', () => {
    const s = fresh();
    const span = P.peak - P.cruise;
    flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: span / 4 });
    const at = (lt) => flumeAt(s, { launching: true, lt, plan: P, cruised: true });
    expect(at(P.cruise)).toEqual({ at: P.cruise + span / 4, through: false, exit: 0 });
    expect(at(P.peak).at).toBe(P.peak);
    // a launch begun again starts clean
    flumeAt(s, { launching: false, lt: 0, plan: P });
    expect(s).toEqual({ in: 0, cut: null });
  });
});

describe('the cruiser’s portal as the Curve’s loading', () => {
  it('the cruise it always flies takes it through the portal and down the flume, then the far mouth out', () => {
    const s = fresh();
    const span = P.peak - P.cruise;
    // in the flume once through, with most of its least still to fly there
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: span }).through).toBe(true);
    expect(P.least - span).toBeGreaterThanOrEqual(800);
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: P.least })).toEqual({ at: P.peak, through: true, exit: 0 });
    // over, it stays in the flume while the far mouth comes in for the flash: no cut back to the street
    const at = (lt) => flumeAt(s, { launching: true, lt, plan: P, cruised: true });
    for (const lt of [P.cruise, (P.cruise + P.peak) / 2, P.peak]) expect(at(lt).through).toBe(true);
    expect(at(P.peak).exit).toBe(1);
  });
});

describe('the flume’s goo', () => {
  it('is the show’s greens, from the dark emerald of its pockets to the chartreuse of its crests', () => {
    const hex = (c) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
    expect(hex(FLUME.GOO.pocket)).toBe('#08240c');
    expect(hex(FLUME.GOO.emerald)).toBe('#558022');
    expect(hex(FLUME.GOO.lime)).toBe('#97ce4c');
    expect(hex(FLUME.GOO.crest)).toBe('#ccff00');
    expect(GOO_LIGHT.lime.getHexString()).toBe('97ce4c');
    expect(GOO_LIGHT.crest.getHexString()).toBe('ccff00');
  });

  it('is drawn as light with no flat band and no line: every edge the gas thinning out', () => {
    const { tube, sparks, disc } = flumeLook();
    const frag = tube.fragmentShader;
    expect(frag).not.toMatch(/\bstep\(/);
    expect(frag).not.toContain('fwidth');
    expect(frag).toContain('smoothstep');
    expect(Object.keys(tube.uniforms).sort()).toEqual(['fade', 't']);
    expect(Object.keys(sparks.uniforms).sort()).toEqual(['fade', 'px', 't']);
    for (const m of [tube, sparks, disc.mesh.material]) m.dispose();
    disc.mesh.geometry.dispose();
  });
});
