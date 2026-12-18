import { describe, expect, it } from 'vitest';
import { NOISE, REST, applyRestProbe, causes, hullMask, hullOnly, restOff, restProbes, share } from './shimmer-survey.mjs';

const frame = (w, h, at = {}) => {
  const data = new Uint8Array(w * h * 3);
  for (const [i, v] of Object.entries(at)) data.fill(v, 3 * i, 3 * i + 3);
  return { width: w, height: h, data };
};
const row = (excess, visible = 0.3) => ({ excess, measurable: true, hull: 0.2, moved: { ratio: excess, visible }, still: { ratio: 0 } });

describe('shimmer-survey', () => {
  it('takes for the hull the pixels drawn green, and a rim round them', () => {
    const green = frame(9, 9, { 0: 200 }); // a white star in the corner
    green.data.set([10, 180, 20], 3 * 40); // one hull pixel in the middle
    const mask = hullMask(green, { rim: 1 });
    expect(share(mask)).toBeCloseTo(9 / 81);
    expect(mask[40]).toBe(1);
    expect(mask[0]).toBe(0);
    const only = hullOnly(frame(9, 9, { 0: 200, 40: 90 }), mask);
    expect(only.data[0]).toBe(0); // the star is gone
    expect(only.data[3 * 40]).toBe(90);
  });
  it('leaves out a green too dim to be the hull', () => {
    const dim = frame(4, 4);
    dim.data.set([0, 40, 0], 15);
    expect(share(hullMask(dim))).toBe(0);
  });
  it('names the mesh where the bare mesh keeps half the shimmer or more', () => {
    const [r] = causes({ views: { sun: { base: row(0.4), nospec: row(0.405), nonormal: row(0.41), nobloom: row(0.41), geometry: row(0.29), sky: row(0.5, 0.1) } } });
    expect(r.cause).toBe('mesh edges');
    expect(r.mesh).toBe(0.29);
    expect(r.maps).toBeCloseTo(0.11);
    expect(r.sky).toEqual({ excess: 0.5, still: 0, visible: 0.1 });
  });
  it('else names the thing whose taking away dropped the shimmer most, past the noise', () => {
    const [r] = causes({ views: { plates: { base: row(0.4), nospec: row(0.15), nonormal: row(0.38), geometry: row(0.05) } } });
    expect(r.cause).toBe('specular');
    expect(r.drops.map((d) => d.cause)).toEqual(['specular', 'normal maps']);
    expect(causes({ views: { plates: { base: row(0.4), nospec: row(0.4 - NOISE / 2), geometry: row(0.05) } } })[0].cause).toBe('not placed');
    expect(causes({ views: { plates: { base: row(0.4), nospec: row(0.3) } } })[0]).toMatchObject({ mesh: null, maps: null, cause: 'specular' });
  });
  it('parses --rest flags and expands none to every toggle', () => {
    expect(restProbes(undefined)).toEqual([]);
    expect(restProbes(false)).toEqual([]);
    expect(restProbes(true)).toEqual(REST);
    expect(restProbes('as,nosun,bogus,none')).toEqual(['as', 'nosun', 'none']);
    expect(restOff('as')).toEqual([]);
    expect(restOff('nosun')).toEqual(['nosun']);
    expect(restOff('none')).toEqual(['notemporal', 'noshafts', 'nosun', 'noflare', 'nobloom', 'nodrives']);
  });
  it('hides sun, flare and drives so per-frame visibility resets cannot bring them back, and restores each', () => {
    const node = (extra = {}, children = []) => ({
      visible: true,
      isMesh: false,
      children,
      userData: {},
      ...extra,
      traverse(fn) {
        fn(this);
        for (const c of this.children) c.traverse(fn);
      },
    });
    const sunSurfaceMat = { visible: true, uniforms: { uHeat: { value: 1 }, uMap: { value: null } } };
    const coronaMat = { visible: true, uniforms: {} };
    const sunSurface = node({ isMesh: true, material: sunSurfaceMat });
    const corona = node({ isMesh: true, material: coronaMat });
    const sunGroup = node({}, [sunSurface, corona]);
    sunSurface.parent = sunGroup;
    corona.parent = sunGroup;

    const cmeMat = { visible: true, uniforms: { uHeat: { value: 1 } } };
    const cmeShell = node({ isMesh: true, material: cmeMat });
    const cmeGroup = node({}, [cmeShell]);
    cmeShell.parent = cmeGroup;

    const enginesMat = { visible: true };
    const exhaustsMat = { visible: true };
    const engines = node({ isMesh: true, name: 'engines', material: enginesMat });
    const exhausts = node({ isMesh: true, name: 'exhausts', material: exhaustsMat });

    const flareMesh = node({ isMesh: true, material: { visible: true } });
    const flareGroup = node({ name: 'flare' }, [flareMesh]);

    const nozzle = node({ isMesh: true, name: 'exhaust_nozzle', material: { name: 'glow' } });
    const hull = node({ isMesh: true, name: 'hull_plate', material: { name: 'steel' } });

    const calls = [];
    const target = {
      __universeDebug: {
        scene: node({}, [sunGroup, cmeGroup, engines, exhausts]),
        camera: node({}, [flareGroup]),
        state: { model: { group: node({}, [nozzle, hull]) } },
        post: { holdTemporal: (v) => calls.push(['temporal', v]), glowing: (v) => calls.push(['glow', v]) },
        dust: (v) => calls.push(['dust', v]),
      },
    };

    applyRestProbe(restOff('nosun'), target);
    expect([sunSurfaceMat.visible, coronaMat.visible, cmeMat.visible]).toEqual([false, false, true]);
    expect([sunGroup.visible, corona.visible]).toEqual([true, true]);
    applyRestProbe(restOff('noflare'), target);
    expect([sunSurfaceMat.visible, coronaMat.visible]).toEqual([true, true]);
    expect([flareGroup.visible, flareMesh.visible]).toEqual([true, false]);
    applyRestProbe(restOff('nodrives'), target);
    expect([flareMesh.visible, nozzle.visible, hull.visible, enginesMat.visible, exhaustsMat.visible]).toEqual([true, false, true, false, false]);
    applyRestProbe(restOff('none'), target);
    expect([sunSurfaceMat.visible, coronaMat.visible, cmeMat.visible, flareMesh.visible, nozzle.visible, hull.visible, enginesMat.visible, exhaustsMat.visible]).toEqual([false, false, true, false, false, true, false, false]);
    expect(calls).toEqual([['temporal', true], ['dust', 0], ['glow', false]]);
    applyRestProbe([], target);
    expect([sunSurfaceMat.visible, coronaMat.visible, flareMesh.visible, nozzle.visible, enginesMat.visible, exhaustsMat.visible]).toEqual([true, true, true, true, true, true]);
    expect(calls.slice(3)).toEqual([['temporal', false], ['dust', null], ['glow', true]]);
  });
});
