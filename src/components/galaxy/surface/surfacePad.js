// Controller bindings for the surface, separated from its scene so button
// edges, held actions and a disconnected controller behave the same way.
import { edges } from '../../games/pad';

// Inputs used by a panel must return to rest before driving the world again.
export function createSurfacePadGate() {
  const blocked = new Set();
  const axes = new Set();
  return (raw, panel) => {
    if (!raw) { blocked.clear(); axes.clear(); return null; }
    for (const [key, value] of Object.entries(raw)) {
      if (typeof value !== 'boolean') continue;
      if (panel && value) blocked.add(key);
      else if (!value) blocked.delete(key);
    }
    for (const key of ['lx', 'ly', 'rx', 'ry']) {
      if (panel && raw[key]) axes.add(key);
      else if (!raw[key]) axes.delete(key);
    }
    if (panel) return null;
    const usable = { ...raw };
    for (const key of blocked) usable[key] = false;
    for (const key of axes) usable[key] = 0;
    if (blocked.has('lt')) usable.ltv = 0;
    if (blocked.has('rt')) usable.rtv = 0;
    return usable;
  };
}

export function surfacePad(now, before, { social = false } = {}) {
  const p = now ?? {};
  const e = edges(now, before);
  return {
    x: p.lx ?? 0, y: p.ly ? -p.ly : 0, lookX: p.rx ?? 0, lookY: p.ry ?? 0,
    run: Boolean(p.l3), crouch: Boolean(p.r3), jumpHeld: Boolean(p.a), fire: Boolean(p.rt), block: Boolean(p.lt), powerHeld: Boolean(p.rb), emoteHeld: Boolean(p.down),
    jump: Boolean(e.a), act: Boolean(e.x), dodge: Boolean(e.b), swap: Boolean(e.y && !social), social: Boolean(e.y && social),
    throw: Boolean(e.lb), power: Boolean(e.rb), second: Boolean(e.right), view: Boolean(e.up), lock: Boolean(e.left),
    fireDown: Boolean(e.rt), fireUp: Boolean(before?.rt && !p.rt), blockDown: Boolean(e.lt),
    emoteDown: Boolean(e.down), emoteUp: Boolean(before?.down && !p.down),
  };
}
