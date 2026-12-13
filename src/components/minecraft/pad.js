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

// When the world looks again for a menu over it while a pad is in (a query
// of the page, too dear for every step): every quarter second, and every
// step for a quarter second after a press, since a menu opens on one, so
// the pad is still held from the menu's first frames. look(dt, pressed) →
// whether to look now; reset() → look at the next step (play begun again).
export const COVER_EVERY = 0.25;
export function createCoverClock(every = COVER_EVERY) {
  let since = Infinity;
  let hot = 0;
  return {
    look(dt, pressed) {
      since += dt;
      hot = pressed ? every : Math.max(0, hot - dt);
      if (since < every && hot <= 0) return false;
      since = 0;
      return true;
    },
    reset() {
      since = Infinity;
      hot = 0;
    },
  };
}
