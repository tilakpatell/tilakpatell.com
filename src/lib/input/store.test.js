import { describe, expect, it, vi } from 'vitest';
import { HANDS_EVENT, HANDS_KEY, PAD_EVENT, PAD_KEY, loadHands, loadPadSettings, onHandsChange, onPadSettingsChange, saveHands, savePadSettings } from './store';
import { PAD_DEFAULTS } from './padShape';
import { STORE_VERSION, rebind } from './remap';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

describe('the hands kept between visits', () => {
  it('are nothing changed when nothing is kept, or the store cannot be read', () => {
    expect(loadHands(memory())).toEqual({});
    expect(loadHands(memory({ [HANDS_KEY]: '{not json' }))).toEqual({});
    expect(loadHands(null)).toEqual({});
    const throws = { getItem: () => { throw new Error('blocked'); } };
    expect(loadHands(throws)).toEqual({});
  });

  it('read back what was kept, in remap.js’s stored form', () => {
    const s = memory();
    const changes = rebind({}, 'flight', 'boost', 'toggle', true);
    expect(saveHands(s, changes)).toBe(true);
    expect(JSON.parse(s.m.get(HANDS_KEY)).v).toBe(STORE_VERSION);
    expect(loadHands(s)).toEqual(changes);
  });

  it('notify subscribers and dispatch tp:hands on save', () => {
    const s = memory();
    const seen = [];
    const events = [];
    const listener = (e) => events.push({ type: e.type, detail: e.detail });
    vi.stubGlobal('window', {
      dispatchEvent: listener,
      addEventListener() {},
      removeEventListener() {},
    });
    const off = onHandsChange((next) => seen.push(next));
    const changes = rebind({}, 'flight', 'fire', 'keys', ['KeyG']);
    saveHands(s, changes);
    off();
    saveHands(s, {});
    vi.unstubAllGlobals();
    expect(seen).toEqual([changes]);
    expect(events[0]).toEqual({ type: HANDS_EVENT, detail: changes });
  });

  it('say so when they cannot be kept', () => {
    expect(saveHands({ setItem: () => { throw new Error('full'); } }, {})).toBe(false);
    expect(saveHands(null, {})).toBe(false);
  });
});

describe('controller shaping settings kept under tp-pad', () => {
  it('fall back to defaults when missing or corrupt, and clamp saved values', () => {
    expect(loadPadSettings(memory())).toEqual(PAD_DEFAULTS);
    expect(loadPadSettings(memory({ [PAD_KEY]: '{bad' }))).toEqual(PAD_DEFAULTS);
    const s = memory();
    expect(savePadSettings(s, { layout: 'swapped', dead: 0.9, curve: 1.5, trigger: 0.01 })).toBe(true);
    expect(loadPadSettings(s)).toEqual({ layout: 'swapped', dead: 0.5, curve: 1.5, trigger: 0.05 });
  });

  it('notify subscribers and dispatch tp:pad on save', () => {
    const s = memory();
    const seen = [];
    const events = [];
    vi.stubGlobal('window', {
      dispatchEvent: (e) => events.push({ type: e.type, detail: e.detail }),
      addEventListener() {},
      removeEventListener() {},
    });
    const off = onPadSettingsChange((next) => seen.push(next));
    savePadSettings(s, { layout: 'swapped', dead: 0.25, curve: 1.4, trigger: 0.6 });
    off();
    vi.unstubAllGlobals();
    expect(seen).toEqual([{ layout: 'swapped', dead: 0.25, curve: 1.4, trigger: 0.6 }]);
    expect(events[0]).toEqual({ type: PAD_EVENT, detail: { layout: 'swapped', dead: 0.25, curve: 1.4, trigger: 0.6 } });
  });
});
