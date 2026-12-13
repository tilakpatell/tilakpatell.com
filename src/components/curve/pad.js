// The Curve's pad and panel ownership. A control used in a panel must be
// released (or centred) before it can fly the ship again.
export function createCurvePad() {
  let before = null;
  const held = new Set();
  let left = false, right = false, lt = false, rt = false;
  return (raw, blocked, menuOpen = false) => {
    if (!raw) { before = null; held.clear(); left = right = lt = rt = false; return { pad: null, presses: {} }; }
    const fresh = before && before.index === raw.index;
    const edge = (key) => Boolean(fresh && raw[key] && !before[key]);
    const presses = {};
    if (edge('start') && (!blocked || menuOpen)) presses.menu = true;
    if (!blocked) {
      if (edge('x') && !held.has('x')) presses.land = true;
      if (edge('up') && !held.has('up')) presses.picker = true;
      if (edge('down') && !held.has('down')) presses.home = true;
    }
    if (blocked) {
      for (const key of Object.keys(raw)) if (typeof raw[key] === 'boolean' && raw[key]) held.add(key);
      left ||= Boolean(raw.lx || raw.ly);
      right ||= Boolean(raw.rx || raw.ry);
      lt ||= (raw.ltv ?? 0) > 0.05;
      rt ||= (raw.rtv ?? 0) > 0.05;
      before = raw;
      return { pad: null, presses };
    }
    const pad = { ...raw };
    for (const key of held) {
      if (!raw[key]) held.delete(key);
      else pad[key] = false;
    }
    if (left) { if (!raw.lx && !raw.ly) left = false; else pad.lx = pad.ly = 0; }
    if (right) { if (!raw.rx && !raw.ry) right = false; else pad.rx = pad.ry = 0; }
    if (lt) { if ((raw.ltv ?? 0) <= 0.05) lt = false; else pad.ltv = 0; }
    if (rt) { if ((raw.rtv ?? 0) <= 0.05) rt = false; else pad.rtv = 0; }
    before = raw;
    return { pad, presses };
  };
}
