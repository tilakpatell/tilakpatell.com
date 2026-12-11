// A dialog owns the controller; inputs held while it is open must return to
// rest before they can steer or activate the plane again.
export function createEarthPadGate() {
  const held = new Set();
  let left = false, right = false, lt = false, rt = false;
  return (input, blocked) => {
    const raw = input?.pad;
    if (!raw) { held.clear(); left = right = lt = rt = false; return input; }
    if (blocked) {
      for (const key of Object.keys(raw)) if (typeof raw[key] === 'boolean' && raw[key]) held.add(key);
      left ||= Boolean(raw.lx || raw.ly);
      right ||= Boolean(raw.rx || raw.ry);
      lt ||= (raw.ltv ?? 0) > 0.05;
      rt ||= (raw.rtv ?? 0) > 0.05;
      return { ...input, pad: null, tapped: {} };
    }
    const pad = { ...raw }, tapped = { ...input.tapped };
    for (const key of held) {
      if (!raw[key]) held.delete(key);
      else { pad[key] = false; delete tapped[key]; }
    }
    if (left) { if (!raw.lx && !raw.ly) left = false; else pad.lx = pad.ly = 0; }
    if (right) { if (!raw.rx && !raw.ry) right = false; else pad.rx = pad.ry = 0; }
    if (lt) { if ((raw.ltv ?? 0) <= 0.05) lt = false; else pad.ltv = 0; }
    if (rt) { if ((raw.rtv ?? 0) <= 0.05) rt = false; else pad.rtv = 0; }
    return { ...input, pad, tapped };
  };
}
