// The first connected gamepad, read once a frame, with a dead zone so a
// resting stick reads as zero. Standard mapping: A/Cross 0, B/Circle 1,
// X/Square 2, Y/Triangle 3, LB 4, RB 5, LT 6, RT 7, Back/View 8, Start 9.

import { padFamily } from '../../lib/input/caps.js';
import { shapeAxis } from '../../lib/input/padShape.js';
import { PAD_KEY, loadPadSettings, onPadSettingsChange } from '../../lib/input/store.js';

export { padFamily };

// Default flight stick profile when no custom `tp-pad` setting has been saved:
// a tighter 0.10 radial dead zone with a smooth 1.7 response curve for fine aim.
export const FLIGHT_PAD_DEFAULTS = Object.freeze({ layout: 'default', dead: 0.1, curve: 1.7, trigger: 0.5 });

let cachedStorage = undefined;
let cachedSettings = FLIGHT_PAD_DEFAULTS;
let subscribed = false;

function readStorage() {
  try {
    return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

function getPadSettings() {
  if (!subscribed) {
    subscribed = true;
    onPadSettingsChange((next) => {
      cachedSettings = next;
    });
  }
  const storage = readStorage();
  if (storage !== cachedStorage) {
    cachedStorage = storage;
    try {
      cachedSettings = storage?.getItem(PAD_KEY) ? loadPadSettings(storage) : FLIGHT_PAD_DEFAULTS;
    } catch {
      cachedSettings = FLIGHT_PAD_DEFAULTS;
    }
  }
  return cachedSettings;
}

export function resetPadSettingsCache() {
  cachedStorage = undefined;
  cachedSettings = FLIGHT_PAD_DEFAULTS;
}

const axis = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);

// Radial dead zone and response curve built on padShape.js's shapeAxis so
// diagonal stick moves stay isotropic. At full cardinal throw (> 0.9), a minor
// axis inside the dead zone snaps cleanly to zero so a straight push never drifts.
export function shapeRadialStick(x, y, settings = FLIGHT_PAD_DEFAULTS) {
  let sx = axis(x);
  let sy = axis(y);
  const dead = settings.dead ?? FLIGHT_PAD_DEFAULTS.dead;
  let mag = Math.hypot(sx, sy);
  if (mag > 0.9) {
    if (Math.abs(sx) <= dead) sx = 0;
    if (Math.abs(sy) <= dead) sy = 0;
    mag = Math.hypot(sx, sy);
  }
  if (mag < 1e-9 || mag <= dead) return [0, 0];
  const shaped = shapeAxis(mag > 1 ? 1 : mag, settings);
  if (shaped === 0) return [0, 0];
  const scale = shaped / mag;
  return [sx * scale, sy * scale];
}

// (read every frame by every world: the list is walked as it is, where two
// copies of it a frame were garbage with no pad in sight; a pad's own
// reading stays a new object, since the worlds keep the last one to find
// presses with edges())
export function readNavigationPad() {
  let pads = null;
  try {
    pads = navigator.getGamepads?.() ?? null;
  } catch {
    return null; // blocked by a permissions policy
  }
  if (!pads) return null;
  let p = null;
  for (let i = 0; i < pads.length; i++) {
    const g = pads[i];
    if (!g || !g.connected) continue;
    if (g.mapping === 'standard') {
      p = g;
      break;
    }
    p ??= g;
  }
  if (!p) return null;
  const settings = getPadSettings();
  const swap = settings.layout === 'swapped';
  const rawLx = axis(p.axes?.[0]);
  const rawLy = axis(p.axes?.[1]);
  const rawRx = axis(p.axes?.[2]);
  const rawRy = axis(p.axes?.[3]);
  const [lx, ly] = shapeRadialStick(swap ? rawRx : rawLx, swap ? rawRy : rawLy, settings);
  const [rx, ry] = shapeRadialStick(swap ? rawLx : rawRx, swap ? rawLy : rawRy, settings);
  const b = (i) => Boolean(p.buttons?.[i]?.pressed);
  const trigger = (i) => {
    const value = p.buttons?.[i]?.value;
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : Number(b(i));
  };
  return {
    family: padFamily(p.id),
    mapping: p.mapping,
    index: p.index,
    lx,
    ly,
    rx,
    ry,
    a: b(0),
    b: b(1),
    x: b(2),
    y: b(3),
    lb: b(4),
    rb: b(5),
    lt: b(6),
    rt: b(7),
    // how far each trigger is pulled, 0…1 (1 or 0 on a pad whose triggers only click)
    ltv: trigger(6),
    rtv: trigger(7),
    trigger: settings.trigger,
    start: b(9),
    back: b(8),
    l3: b(10),
    r3: b(11),
    left: b(14),
    right: b(15),
    up: b(12),
    down: b(13),
  };
}

// Gameplay and page focus share the device. The page polls the raw reader
// while it owns input; gameplay resumes after the switching press is up.
let pageOwnsPad = false;
let waitForRelease = false;
export const pageHasPad = () => pageOwnsPad;
export function setPagePadOwner(owns) {
  if (pageOwnsPad && !owns) waitForRelease = true;
  pageOwnsPad = owns;
}
export function readPad() {
  if (pageOwnsPad) return null;
  const pad = readNavigationPad();
  if (waitForRelease && pad) {
    if (Object.values(pad).some(v => v === true) || pad.lx || pad.ly || pad.rx || pad.ry || pad.ltv > 0.15 || pad.rtv > 0.15) return null;
    waitForRelease = false;
  }
  return pad;
}

// Presses (not holds) since the last frame, for buttons that act once.
export function edges(now, before) {
  const out = {};
  if (!now) return out;
  for (const k of Object.keys(now)) if (typeof now[k] === 'boolean' && now[k] && !before?.[k]) out[k] = true;
  return out;
}

// A press since the last frame, or a stick off rest: the pad's first move
// (an episode's card goes at it, as at a key: rickmorty/adventure/EpisodeCard.jsx)
export const stirs = (now, before) => Boolean(now) && (Object.keys(edges(now, before)).length > 0 || Boolean(now.lx || now.ly || now.rx || now.ry));

// Whether a key press belongs to a text field (where the game keeps out).
export const typing = (t) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
