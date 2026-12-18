import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ACCESSIBILITY_DEFAULTS,
  FEEL_DEFAULTS,
  FEEL_EVENT,
  FEEL_KEY,
  accessibilitySettings,
  effectiveFeelSettings,
  feelSettings,
  loadAccessibilitySettings,
  loadFeelSettings,
  onFeelSettingsChange,
  readAccessibilitySettings,
  readFeelSettings,
  resetFeelSettings,
  saveFeelSettings,
} from './settings.js';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

describe('feel and accessibility settings', () => {
  afterEach(() => {
    resetFeelSettings(null);
    vi.unstubAllGlobals();
  });

  it('start at full feel channels and standard accessibility defaults', () => {
    expect(feelSettings()).toEqual(FEEL_DEFAULTS);
    expect(accessibilitySettings()).toEqual(ACCESSIBILITY_DEFAULTS);
  });

  it('clamp numbers and reject invalid palette or boolean values', () => {
    expect(readFeelSettings({ shake: 4, flash: -1, pause: NaN, rumble: 0.35 })).toEqual({
      shake: 1,
      flash: 0,
      pause: 1,
      rumble: 0.35,
    });
    expect(readAccessibilitySettings({ contrast: 'yes', palette: 'neon', scale: 9, cues: false, visualCues: 1, captions: false })).toEqual({
      contrast: false,
      palette: 'default',
      scale: 1.5,
      cues: false,
      visualCues: true,
      captions: false,
    });
  });

  it('persist merged feel and accessibility settings under tp-feel and fall back on corrupt data', () => {
    const s = memory();
    const out = saveFeelSettings(s, { shake: 0.4, rumble: 0.25, contrast: true, palette: 'deutan', scale: 1.25, captions: false });
    expect(out.saved).toBe(true);
    expect(JSON.parse(s.m.get(FEEL_KEY)).v).toBe(1);
    expect(loadFeelSettings(s)).toEqual({ shake: 0.4, flash: 1, pause: 1, rumble: 0.25 });
    expect(loadAccessibilitySettings(s)).toEqual({ contrast: true, palette: 'deutan', scale: 1.25, cues: true, visualCues: true, captions: false });
    expect(feelSettings()).toEqual({ shake: 0.4, flash: 1, pause: 1, rumble: 0.25 });
    expect(accessibilitySettings().palette).toBe('deutan');
    expect(loadFeelSettings(memory({ [FEEL_KEY]: '{broken' }))).toEqual(FEEL_DEFAULTS);
    expect(loadAccessibilitySettings(memory({ [FEEL_KEY]: '{broken' }))).toEqual(ACCESSIBILITY_DEFAULTS);
  });

  it('notify subscribers and dispatch tp:feel on updates and resets', () => {
    const s = memory();
    const seen = [];
    const events = [];
    vi.stubGlobal('window', {
      dispatchEvent: (e) => events.push({ type: e.type, detail: e.detail }),
      addEventListener() {},
      removeEventListener() {},
    });
    const off = onFeelSettingsChange((detail) => seen.push(detail));
    saveFeelSettings(s, { flash: 0.2, palette: 'tritan' });
    resetFeelSettings(s);
    off();
    expect(seen).toHaveLength(2);
    expect(seen[0].feel.flash).toBe(0.2);
    expect(seen[0].accessibility.palette).toBe('tritan');
    expect(seen[1].feel).toEqual(FEEL_DEFAULTS);
    expect(seen[1].accessibility).toEqual(ACCESSIBILITY_DEFAULTS);
    expect(events[0].type).toBe(FEEL_EVENT);
  });

  it('clamps shake to zero under reduced motion without altering saved values', () => {
    const feel = { shake: 0.8, flash: 0.5, pause: 0.7, rumble: 0.6 };
    expect(effectiveFeelSettings(feel, true)).toEqual({ shake: 0, flash: 0.5, pause: 0.7, rumble: 0.6 });
    expect(effectiveFeelSettings(feel, false)).toEqual(feel);
  });
});
