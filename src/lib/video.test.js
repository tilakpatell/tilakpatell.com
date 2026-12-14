import { describe, expect, it, vi } from 'vitest';
import { CONTROLS, EVENT, PRESETS, anisotropyOf, hdrWanted, presetValues, read, resolve, samplesFor, textureTier, write } from './video.js';

const fakeStore = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), dump: () => Object.fromEntries(m) };
};

describe('the schema', () => {
  it('every control has a default for every preset, among its own values', () => {
    for (const c of CONTROLS) {
      for (const p of PRESETS) {
        expect(c.defaults, c.id).toHaveProperty(p);
        const v = c.defaults[p];
        if (c.kind === 'choice') expect(c.values.map(([x]) => x), `${c.id} ${p}`).toContain(v);
        else expect(v >= c.values.min && v <= c.values.max, `${c.id} ${p}`).toBe(true);
      }
      expect(typeof c.live).toBe('boolean');
      expect(typeof c.cost(c.defaults.ultra)).toBe('number');
    }
  });

  it('gives every preset every feature, the lower ones at their own smaller amounts', () => {
    // (the owner, 2026-12-14: "every iteration has the same as the best but mid and low is just more performant")
    for (const p of PRESETS) expect(presetValues(p).aa, p).toBe('traa');
    expect(presetValues('ultra')).toMatchObject({ shadows: 'ultra', shadowDistance: 140, gi: 'high', reflections: 'half', volumetric: 'high', fogQuality: 'high', godRays: 'on', lensFlare: 'on' });
    expect(presetValues('high')).toMatchObject({ shadows: 'medium', shadowDistance: 30, gi: 'medium', reflections: 'half', volumetric: 'low', fogQuality: 'low' });
    expect(presetValues('mid')).toMatchObject({ shadows: 'low', gi: 'low', reflections: 'third', volumetric: 'less', fogQuality: 'less', anisotropy: '4' });
    expect(presetValues('low')).toMatchObject({ shadows: 'least', gi: 'least', reflections: 'quarter', volumetric: 'least', fogQuality: 'least', filmGrain: 'off', anisotropy: '1' });
  });

  it('turns nothing off on any preset: a pass, a shadow, a glow or a blur is on at every level', () => {
    const ON = { contactShadows: 'on', cloudShadows: 'on', bloom: 'on', lensFlare: 'on', godRays: 'on', depthOfField: 'on', motionBlur: 'full', aberration: 'on' };
    for (const p of PRESETS) {
      const row = presetValues(p);
      expect(row, p).toMatchObject(ON);
      for (const id of ['aa', 'shadows', 'gi', 'volumetric']) expect(row[id], `${p}.${id}`).not.toBe('off');
      expect(row.reflections, p).not.toBe('probes');
      expect(row.gi, p).not.toBe('ssao');
    }
  });

  it('lists each control’s values cheapest first, so a lower preset’s is never dearer than a higher one’s', () => {
    for (const c of CONTROLS.filter((x) => x.kind === 'choice')) {
      const costs = PRESETS.map((p) => c.cost(c.defaults[p]));
      for (let i = 1; i < costs.length; i++) expect(costs[i], `${c.id}: ${PRESETS[i]}`).toBeGreaterThanOrEqual(costs[i - 1]);
    }
    const values = (id) => CONTROLS.find((c) => c.id === id).values.map(([v]) => v);
    expect(values('shadows')).toEqual(['off', 'least', 'low', 'medium', 'high', 'ultra']);
    expect(values('gi')).toEqual(['off', 'ssao', 'least', 'low', 'medium', 'high']);
    expect(values('reflections')).toEqual(['probes', 'quarter', 'third', 'half', 'full']);
    expect(values('volumetric')).toEqual(['off', 'least', 'less', 'low', 'high']);
    expect(values('fogQuality')).toEqual(['least', 'less', 'low', 'high']);
  });
});

describe('resolve', () => {
  it('an override above the ceiling is held at the ceiling and named', () => {
    const out = resolve({ preset: 'mid', overrides: { gi: 'high' } }, { ceiling: 'mid' });
    expect(out.values.gi).toBe('low');
    expect(out.held).toEqual({ gi: 'high' });
  });

  it('an override under the ceiling stands, and marks the picture custom', () => {
    const out = resolve({ preset: 'high', overrides: { gi: 'low' } }, { ceiling: 'ultra' });
    expect(out.values.gi).toBe('low');
    expect(out.custom).toBe(true);
    expect(out.held).toEqual({});
    expect(out.overridden).toEqual({ gi: 'low' });
  });

  it('an override equal to the preset is not custom', () => {
    const out = resolve({ preset: 'high', overrides: { gi: 'medium' } });
    expect(out.custom).toBe(false);
    expect(out.overridden).toEqual({});
  });

  it('no preset reads as high', () => {
    expect(resolve({ preset: null, overrides: {} }).values).toEqual(presetValues('high'));
  });

  it('a value a control does not know is the preset’s', () => {
    expect(resolve({ preset: 'ultra', overrides: { gi: 'blurry', shadowDistance: 9000 } }).values).toMatchObject({ gi: 'high', shadowDistance: 140 });
  });
});

describe('the store', () => {
  it('reads an empty store as no preset and no overrides', () => {
    expect(read(fakeStore())).toEqual({ preset: null, overrides: {} });
  });

  it('reads the preset from tp-quality and the overrides from tp-video; a level given (the address’s pin, Auto’s pick) is the preset instead', () => {
    const s = fakeStore({ 'tp-quality': 'high', 'tp-video': JSON.stringify({ v: 1, gi: 'low' }) });
    expect(read(s)).toEqual({ preset: 'high', overrides: { gi: 'low' } });
    expect(read(s, 'mid').preset).toBe('mid');
    expect(read(s, 'nonsense').preset).toBe('high');
  });

  it('a change of preset drops the overrides; a change of a control keeps the rest', () => {
    const s = fakeStore({ 'tp-quality': 'high', 'tp-video': JSON.stringify({ v: 1, gi: 'low', bloom: 'off' }) });
    write({ gi: 'high' }, s);
    expect(read(s).overrides).toEqual({ gi: 'high', bloom: 'off' });
    write({ preset: 'ultra' }, s);
    expect(read(s)).toEqual({ preset: 'ultra', overrides: {} });
    expect(s.getItem('tp-quality')).toBe('ultra');
  });

  it('writing a control back to its preset value removes the override', () => {
    const s = fakeStore({ 'tp-quality': 'high', 'tp-video': JSON.stringify({ v: 1, gi: 'low' }) });
    write({ gi: 'medium' }, s);
    expect(read(s).overrides).toEqual({});
  });

  it('keeps the universe graphics preferences even on the lowest preset', () => {
    const s = fakeStore();
    const choices = { universeResolution: 'fixed', universeBlur: 'low', universeDefocus: 'low', universeBloom: 'off' };
    write(choices, s);
    const state = read(s, 'low');
    expect(state.overrides).toEqual(choices);
    expect(resolve(state, { ceiling: 'low' })).toMatchObject({ values: choices, custom: true, held: {} });
    write({ preset: 'mid' }, s);
    expect(read(s).overrides).toEqual({});
    expect(presetValues('mid')).toMatchObject({ universeResolution: 'adaptive', universeBlur: 'full', universeDefocus: 'off', universeBloom: 'normal' });
  });

  it('keeps live choices for the page when local storage is blocked', () => {
    const win = { dispatchEvent: vi.fn() };
    Object.defineProperty(win, 'localStorage', { configurable: true, get: () => { throw new Error('blocked'); } });
    vi.stubGlobal('window', win);
    vi.stubGlobal('CustomEvent', class {
      constructor(type, { detail }) {
        this.type = type;
        this.detail = detail;
      }
    });
    try {
      write({ universeBlur: 'low' });
      write({ universeBloom: 'high' });
      expect(read().overrides).toEqual({ universeBlur: 'low', universeBloom: 'high' });
      write({ universeBlur: 'off' });
      expect(resolve(read()).values.universeBlur).toBe('off');
      expect(win.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: EVENT }));
    } finally {
      Object.defineProperty(win, 'localStorage', { value: fakeStore() });
      write({ preset: null });
      vi.unstubAllGlobals();
    }
  });

  it('names its event', () => {
    expect(EVENT).toBe('tp:video');
  });
});

describe('the small readers', () => {
  it('textureTier is the control’s, else the level’s', () => {
    expect(textureTier('high', { textures: 'mid' })).toBe('mid');
    expect(textureTier('high', {})).toBe('high');
    expect(textureTier('low', null)).toBe('low');
  });

  it('samplesFor and anisotropyOf read their fields as numbers', () => {
    expect(samplesFor({ msaa: '4' })).toBe(4);
    expect(samplesFor({})).toBe(null);
    expect(anisotropyOf({ anisotropy: 16 })).toBe(16);
    expect(anisotropyOf(undefined)).toBe(null);
  });
});

describe('HDR output (lane H1)', () => {
  it('is off in every preset, shown on an HDR display only, and wanted when on there', () => {
    const hdr = CONTROLS.find((c) => c.id === 'hdr');
    for (const p of PRESETS) expect(hdr.defaults[p]).toBe('off');
    const high = { matchMedia: () => ({ matches: true }) };
    const low = { matchMedia: () => ({ matches: false }) };
    expect(hdr.shown(high)).toBe(true);
    expect(hdr.shown(low)).toBe(false);
    expect(hdr.shown({})).toBe(false);
    expect(hdrWanted({ hdr: 'on' }, high)).toBe(true);
    expect(hdrWanted({ hdr: 'on' }, low)).toBe(false);
    expect(hdrWanted({ hdr: 'off' }, high)).toBe(false);
  });
});
