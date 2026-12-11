import { createPadRest } from '../../../lib/padRest';

// A second stick points at the very same objects as a mouse. NDC origin is
// the centre. Looking around uses the existing pointer-drag camera.
export function createBookPointer() {
  const ready = createPadRest();
  let x = 0;
  let y = 0;
  let shown = false;
  return (raw, taps, blocked, dt, world, cursor) => {
    const pad = ready(raw, blocked);
    if (!pad) {
      if (shown) {
        cursor(null);
        world.hover(null);
        shown = false;
      }
      return;
    }
    const time = Math.min(0.1, Math.max(0, dt));
    if (pad.rx || pad.ry) {
      if (pad.lt || pad.ltv >= 0.5) {
        world.drag(pad.rx * time * 450, pad.ry * time * 450);
      } else {
        x = Math.max(-1, Math.min(1, x + pad.rx * time * 1.35));
        y = Math.max(-1, Math.min(1, y - pad.ry * time * 1.65));
        world.hover(x, y);
      }
      shown = true;
      cursor({ x, y });
    }
    if (taps?.rt) {
      cursor({ x, y });
      shown = true;
      world.tap(x, y);
    }
    if (taps?.lb) world.turn(-1);
    if (taps?.rb) world.turn(1);
  };
}
