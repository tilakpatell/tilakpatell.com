// Minecraft's one-shot controller actions. The screen owns B while open;
// in the world B remains the held sneak control.
const BUTTON = { inventory: 'y', pause: 'start', view: 'r3' };

export const padPressed = (snap, name) => Boolean(snap?.tapped?.[BUTTON[name]]);
export const hotbarStep = (snap) => Number(Boolean(snap?.tapped?.rb)) - Number(Boolean(snap?.tapped?.lb));
export const hotbarAfter = (selected, step) => (selected + step + 9) % 9;

// A is handled by the shared focus navigator as a regular button click.
// X splits or places one; RB quick-moves a stack between inventories.
export function slotPadAction(tapped, slot) {
  if (!slot || !['grid', 'result', 'chest', 'furnace', 'inv'].includes(slot.area) || !Number.isInteger(slot.index) || slot.index < 0) return null;
  if (tapped?.x) return { ...slot, button: 'right', shift: false };
  if (tapped?.rb) return { ...slot, button: 'left', shift: true };
  return null;
}

const GAME_BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'start', 'back', 'l3', 'r3', 'up', 'down', 'left', 'right'];

// Keep inputs used on a screen from leaking into the world on its close.
export function createGameplayPadGate() {
  const held = new Set();
  let left = false, right = false;
  return (snap, blocked, hide = false) => {
    const p = snap?.pad;
    if (!p) { held.clear(); left = right = false; return snap; }
    if (blocked) {
      for (const key of GAME_BUTTONS) if (p[key]) held.add(key);
      left ||= Boolean(p.lx || p.ly);
      right ||= Boolean(p.rx || p.ry);
      return hide ? { ...snap, pad: null, tapped: {} } : snap;
    }
    const pad = { ...p }, tapped = { ...snap.tapped };
    for (const key of held) {
      if (!p[key]) held.delete(key);
      else { pad[key] = false; delete tapped[key]; }
    }
    if (left) {
      if (!p.lx && !p.ly) left = false;
      else pad.lx = pad.ly = 0;
    }
    if (right) {
      if (!p.rx && !p.ry) right = false;
      else pad.rx = pad.ry = 0;
    }
    return { ...snap, pad, tapped };
  };
}
