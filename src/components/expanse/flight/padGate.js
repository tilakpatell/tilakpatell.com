// A panel owns the pad; buttons and sticks used in it must return to rest
// before they can affect the flight or walker again.
export function createFlightPadGate() {
  const blocked = new Set();
  const axes = new Set();
  return (snap, panel) => {
    const p = snap?.pad;
    if (!p) { blocked.clear(); axes.clear(); return snap; }
    for (const [key, value] of Object.entries(p)) {
      if (typeof value === 'boolean') {
        if (panel && value) blocked.add(key);
        else if (!value) blocked.delete(key);
      }
    }
    for (const key of ['lx', 'ly', 'rx', 'ry']) {
      if (panel && p[key]) axes.add(key);
      else if (!p[key]) axes.delete(key);
    }
    if (panel) return { ...snap, pad: null, tapped: {} };
    const pad = { ...p }, tapped = { ...snap.tapped };
    for (const key of blocked) { pad[key] = false; delete tapped[key]; }
    for (const key of axes) pad[key] = 0;
    if (blocked.has('lt')) pad.ltv = 0;
    if (blocked.has('rt')) pad.rtv = 0;
    return { ...snap, pad, tapped };
  };
}

// Start and View each toggle their own panel, never another dialog.
export function flightPadUi(type, { menu = false, map = false, other = false } = {}) {
  if (type === 'pad-menu' && menu) return 'closeMenu';
  if (type === 'pad-map' && map) return 'closeMap';
  if (menu || map || other) return null;
  if (type === 'pad-menu') return 'openMenu';
  if (type === 'pad-map') return 'openMap';
  return null;
}
