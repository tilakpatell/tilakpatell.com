// The courtyard takes the controller only while it has focus and no panel or
// dialog is over it. Button presses are edges; sticks remain analogue.
export function courtyardPad(pad, tapped, { focused, covered, open, near }) {
  if (!pad || !focused || covered || open) return null;
  return {
    move: pad.lx || pad.ly ? { x: pad.lx, y: pad.ly } : null,
    lookX: pad.rx || 0,
    lookY: pad.ry || 0,
    action: tapped.x && near ? 'instrument' : tapped.start ? 'menu' : tapped.b ? 'leave' : null,
  };
}

export const musicAudioStatus = (context) => !context ? 'unavailable' : context.state === 'running' ? 'ready' : 'waiting';

// A menu or blurred window may outlive the frame loop. Controls held while
// it owns input have to return to rest before the courtyard or an instrument
// can read them again.
export function createMusicPadGate() {
  const buttons = new Set(), axes = new Set();
  let rearm = false;
  return (raw, blocked) => {
    if (blocked) rearm = true;
    if (!raw) {
      if (!blocked) { buttons.clear(); axes.clear(); rearm = false; }
      return null;
    }
    const latch = blocked || rearm;
    for (const [key, value] of Object.entries(raw)) {
      if (typeof value !== 'boolean') continue;
      if (latch && value) buttons.add(key);
      else if (!value) buttons.delete(key);
    }
    for (const key of ['lx', 'ly', 'rx', 'ry']) {
      if (latch && raw[key]) axes.add(key);
      else if (!raw[key]) axes.delete(key);
    }
    if (blocked) return null;
    rearm = false;
    const usable = { ...raw };
    for (const key of buttons) usable[key] = false;
    for (const key of axes) usable[key] = 0;
    if (buttons.has('lt')) usable.ltv = 0;
    if (buttons.has('rt')) usable.rtv = 0;
    return usable;
  };
}
