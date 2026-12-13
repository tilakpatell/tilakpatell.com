// A menu owns the controller until its held buttons and sticks return to rest.
const BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'start', 'back', 'l3', 'r3', 'up', 'down', 'left', 'right'];

export function createInsidePadGate() {
  const held = new Set();
  const axes = new Set();
  return (snap, panel) => {
    const p = snap?.pad;
    if (!p) { held.clear(); axes.clear(); return snap; }
    for (const key of BUTTONS) {
      if (panel && p[key]) held.add(key);
      else if (!p[key]) held.delete(key);
    }
    for (const key of ['lx', 'ly', 'rx', 'ry']) {
      if (panel && p[key]) axes.add(key);
      else if (!p[key]) axes.delete(key);
    }
    if (panel) return { ...snap, pad: null, tapped: {} };
    const pad = { ...p }, tapped = { ...snap.tapped };
    for (const key of held) { pad[key] = false; delete tapped[key]; }
    for (const key of axes) pad[key] = 0;
    if (held.has('lt')) pad.ltv = 0;
    if (held.has('rt')) pad.rtv = 0;
    return { ...snap, pad, tapped };
  };
}
