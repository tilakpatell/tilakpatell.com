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
