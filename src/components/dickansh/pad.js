// Only actions the island actually offers get a controller binding.
import { actsFor } from './ways';

export function padAction(where) {
  const acts = actsFor(where).acts;
  for (const id of ['enter', 'stand', 'sit', 'pc', 'walk']) if (acts.some((a) => a.id === id)) return id;
  return null;
}

export function createWorldPad() {
  let before = null, left = false, right = false;
  const held = new Set();
  return (raw, blocked) => {
    if (!raw) { before = null; held.clear(); left = right = false; return { pad: null, pressed: {} }; }
    const fresh = before && before.index === raw.index;
    if (blocked) {
      for (const key of Object.keys(raw)) if (typeof raw[key] === 'boolean' && raw[key]) held.add(key);
      left ||= Boolean(raw.lx || raw.ly);
      right ||= Boolean(raw.rx || raw.ry);
      before = raw;
      return { pad: null, pressed: {} };
    }
    const pad = { ...raw }, pressed = {};
    for (const key of held) {
      if (!raw[key]) held.delete(key);
      else pad[key] = false;
    }
    for (const key of Object.keys(pad)) if (typeof pad[key] === 'boolean' && pad[key] && fresh && !before[key]) pressed[key] = true;
    if (left) { if (!raw.lx && !raw.ly) left = false; else pad.lx = pad.ly = 0; }
    if (right) { if (!raw.rx && !raw.ry) right = false; else pad.rx = pad.ry = 0; }
    before = raw;
    return { pad, pressed };
  };
}
