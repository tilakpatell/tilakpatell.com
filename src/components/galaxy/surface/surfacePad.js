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

// A fresh trigger press can focus an eligible nearby person. Choices own the
// controller until the trigger is released; anything held during that choice
// must be released before gameplay can see it again.
export function createNpcFocus() {
  let previous = null, focus = null, wait = false;
  const held = new Set();
  const axes = new Set();
  return (raw, candidate) => {
    if (!raw) { previous = focus = null; wait = false; held.clear(); axes.clear(); return { focus: null, action: null, gameplay: null }; }
    const tapped = previous ? edges(raw, previous) : {};
    if (!raw.lt) wait = false;
    let exiting = false;
    if (focus && (!raw.lt || candidate?.actor !== focus.actor)) { focus = null; wait = Boolean(raw.lt); exiting = true; }
    let entered = false, action = null, actor = null;
    if (!focus && !wait && tapped.lt && !raw.rt && candidate && (candidate.greet || candidate.quest)) {
      focus = candidate;
      entered = true;
    }
    if (focus && !entered) {
      if (tapped.b) { focus = null; wait = true; }
      else if (tapped.x) { action = focus.quest ? 'quest' : focus.greet ? 'greet' : null; }
      else if (tapped.y && focus.quest && focus.greet) action = 'greet';
      if (action) { actor = focus.actor; focus = null; wait = true; }
    }
    if (focus || entered || exiting || action || (wait && raw.lt)) {
      for (const [key, value] of Object.entries(raw)) if (typeof value === 'boolean' && value) held.add(key);
      for (const key of ['lx', 'ly']) if (raw[key]) axes.add(key);
    }
    for (const key of held) if (!raw[key]) held.delete(key);
    for (const key of axes) if (!raw[key]) axes.delete(key);
    const gameplay = { ...raw };
    for (const key of held) gameplay[key] = false;
    for (const key of axes) gameplay[key] = 0;
    if (held.has('lt')) gameplay.ltv = 0;
    if (held.has('rt')) gameplay.rtv = 0;
    if (focus) { gameplay.lx = gameplay.ly = 0; }
    previous = raw;
    return { focus, action, actor, gameplay };
  };
}

export function surfacePad(now, before) {
  const p = now ?? {};
  const e = edges(now, before);
  return {
    x: p.lx ?? 0, y: p.ly ? -p.ly : 0, lookX: p.rx ?? 0, lookY: p.ry ?? 0,
    run: Boolean(p.l3), crouch: Boolean(p.r3), jumpHeld: Boolean(p.a), fire: Boolean(p.rt), block: Boolean(p.lt), powerHeld: Boolean(p.rb), emoteHeld: Boolean(p.down),
    jump: Boolean(e.a), act: Boolean(e.x), dodge: Boolean(e.b), swap: Boolean(e.y),
    throw: Boolean(e.lb), power: Boolean(e.rb), second: Boolean(e.right), view: Boolean(e.up), lock: Boolean(e.left),
    fireDown: Boolean(e.rt), fireUp: Boolean(before?.rt && !p.rt), blockDown: Boolean(e.lt),
    emoteDown: Boolean(e.down), emoteUp: Boolean(before?.down && !p.down),
  };
}
