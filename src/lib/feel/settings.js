// The visitor's settings for what a fight feels like (./events.js's `settings`:
// how much of each channel, 0 to 1) and the fight accessibility options read by
// the sight and menus (contrast, colour-blind safe palette, HUD scale, audio
// and visual cues, radio captions; combat UI design §10). Kept under `tp-feel`
// and cached in memory so feelSettings() inside a frame loop reads zero
// storage and allocates nothing. Reduced motion is not stored here: each scene
// passes its own, and effectiveFeelSettings() shows the clamped view.
//
//   feelSettings() → { shake, flash, pause, rumble }
//   accessibilitySettings() → { contrast, palette, scale, cues, visualCues, captions }
//   loadFeelSettings(storage), loadAccessibilitySettings(storage)
//   saveFeelSettings(storage, patch), resetFeelSettings(storage), onFeelSettingsChange(fn)
//   effectiveFeelSettings(feel, reduced)

export const FEEL_KEY = 'tp-feel';
export const FEEL_EVENT = 'tp:feel';
export const FEEL_DEFAULTS = Object.freeze({ shake: 1, flash: 1, pause: 1, rumble: 1 });
export const FEEL_PALETTES = Object.freeze(['default', 'protan', 'deutan', 'tritan']);
export const SIGHT_SCALE_LIMITS = Object.freeze([0.85, 1.5]);
export const ACCESSIBILITY_DEFAULTS = Object.freeze({
  contrast: false,
  palette: 'default',
  scale: 1,
  cues: true,
  visualCues: true,
  captions: true,
});

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const unit = (v, fallback = 1) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 1) : fallback);
const plain = (o) => Boolean(o) && typeof o === 'object' && !Array.isArray(o);

export function readFeelSettings(raw) {
  if (!plain(raw)) return FEEL_DEFAULTS;
  return Object.freeze({
    shake: unit(raw.shake, FEEL_DEFAULTS.shake),
    flash: unit(raw.flash, FEEL_DEFAULTS.flash),
    pause: unit(raw.pause, FEEL_DEFAULTS.pause),
    rumble: unit(raw.rumble, FEEL_DEFAULTS.rumble),
  });
}

export function readAccessibilitySettings(raw) {
  if (!plain(raw)) return ACCESSIBILITY_DEFAULTS;
  const scale = typeof raw.scale === 'number' && Number.isFinite(raw.scale)
    ? Math.round(clamp(raw.scale, SIGHT_SCALE_LIMITS[0], SIGHT_SCALE_LIMITS[1]) * 100) / 100
    : ACCESSIBILITY_DEFAULTS.scale;
  return Object.freeze({
    contrast: typeof raw.contrast === 'boolean' ? raw.contrast : ACCESSIBILITY_DEFAULTS.contrast,
    palette: FEEL_PALETTES.includes(raw.palette) ? raw.palette : ACCESSIBILITY_DEFAULTS.palette,
    scale,
    cues: typeof raw.cues === 'boolean' ? raw.cues : ACCESSIBILITY_DEFAULTS.cues,
    visualCues: typeof raw.visualCues === 'boolean' ? raw.visualCues : ACCESSIBILITY_DEFAULTS.visualCues,
    captions: typeof raw.captions === 'boolean' ? raw.captions : ACCESSIBILITY_DEFAULTS.captions,
  });
}

function defaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function readRaw(storage) {
  try {
    const raw = storage?.getItem(FEEL_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

let cachedFeel = readFeelSettings(readRaw(defaultStorage()));
let cachedAccess = readAccessibilitySettings(readRaw(defaultStorage()));
const listeners = new Set();

function notify(detail) {
  for (const fn of listeners) {
    try {
      fn(detail);
    } catch {
      // keep notifying remaining subscribers
    }
  }
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent(FEEL_EVENT, { detail }));
    }
  } catch {
    // ignore dispatch errors outside a browser window
  }
}

export const feelSettings = () => cachedFeel;
export const accessibilitySettings = () => cachedAccess;

export const loadFeelSettings = (storage = defaultStorage()) => readFeelSettings(readRaw(storage));
export const loadAccessibilitySettings = (storage = defaultStorage()) => readAccessibilitySettings(readRaw(storage));

export function saveFeelSettings(storage, patch = {}) {
  const raw = readRaw(storage);
  const feel = readFeelSettings({ ...(raw ?? cachedFeel), ...(plain(patch) ? patch : {}) });
  const accessibility = readAccessibilitySettings({ ...(raw ?? cachedAccess), ...(plain(patch) ? patch : {}) });
  const detail = { feel, accessibility };
  cachedFeel = feel;
  cachedAccess = accessibility;
  let saved = false;
  try {
    if (storage) {
      storage.setItem(FEEL_KEY, JSON.stringify({ v: 1, ...feel, ...accessibility }));
      saved = true;
    }
  } catch {
    saved = false;
  }
  notify(detail);
  return { saved, feel, accessibility };
}

export function resetFeelSettings(storage) {
  return saveFeelSettings(storage, { ...FEEL_DEFAULTS, ...ACCESSIBILITY_DEFAULTS });
}

export function onFeelSettingsChange(fn) {
  listeners.add(fn);
  const onStorage = (e) => {
    if (e.key !== FEEL_KEY) return;
    const raw = readRaw(e.storageArea ?? defaultStorage());
    cachedFeel = readFeelSettings(raw);
    cachedAccess = readAccessibilitySettings(raw);
    fn({ feel: cachedFeel, accessibility: cachedAccess });
  };
  const hasWindow = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
  if (hasWindow) window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    if (hasWindow) window.removeEventListener('storage', onStorage);
  };
}

export const effectiveFeelSettings = (feel = feelSettings(), reduced = false) =>
  Object.freeze(reduced ? { ...readFeelSettings(feel), shake: 0 } : { ...readFeelSettings(feel) });
