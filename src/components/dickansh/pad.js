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

// Resolve one party action by context; station and dialog controls have their
// own owner and never reach this function.
export function partyPadAction(pressed, { mode, walking, house, lastRank }) {
  if (mode === 'hero') return pressed.x || pressed.b ? 'skip' : null;
  if (mode !== 'party') return null;
  if (pressed.start) return 'menu';
  // (Up by the manager with no day on: his shelf, as a controller menu, ./tiffin/hud/Manager.jsx; else the party's dock)
  if (pressed.up) return house?.mode === 'walk' && house.near?.id === 'manager' && !house.job ? 'shelf' : 'dock';
  if (pressed.b) return 'back';
  if (pressed.x) return house?.mode === 'walk' && house.near ? 'near' : !walking ? 'walk' : null;
  if (pressed.y && walking) {
    if (house?.mode === 'walk' && house.near?.id === 'manager') {
      if (house.job && !house.job.summary) return 'quit';
      if (!house.job && house.save.rank < lastRank) return 'owner';
    }
    return 'view';
  }
  return null;
}

// While the birthday clip is in its corner (./HeroClip.jsx), the pad's cross
// has it: down its sound on or off, right its next view (side, large, the bar),
// left closed. Nothing
// else of the party's is on the cross's three, so the walk and the rail keep theirs.
export function clipPadAction(pressed, { clip = false } = {}) {
  if (!clip) return null;
  if (pressed.down) return 'clip-sound';
  if (pressed.right) return 'clip-big';
  if (pressed.left) return 'clip-close';
  return null;
}
