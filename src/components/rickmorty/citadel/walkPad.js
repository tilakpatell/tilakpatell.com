import { activePadModal } from '../../games/padModal';
import { createPadRest } from '../../../lib/padRest';

export function readWalkPad(s, raw, covered) {
  s.gateWalkPad ??= createPadRest();
  return s.gateWalkPad(raw, covered || document.hidden || !document.hasFocus() || Boolean(raw && activePadModal()));
}

export function walkPad(s, pad, before, dt, { enter, list, view, wardrobe, emote }) {
  if (!pad) {
    if (s.padWheel) s.wheel.cancel();
    s.padWheel = false;
    return null;
  }
  const pressed = key => pad[key] && !before[key];
  if (pressed('b')) { s.padWheel = true; s.wheel.down(s.t); }
  if (s.padWheel) {
    if (s.wheel.open) s.wheel.aim(pad.rx, pad.ry);
    if (!pad.b) { emote(s.wheel.up(s.t)); s.padWheel = false; }
    return null;
  }
  if (pad.rx) { s.yaw -= pad.rx * dt * 2.4; s.dragAt = s.t; }
  if (pressed('a') && s.near) enter(s.near);
  if (pressed('y')) list();
  if (pressed('up')) view();
  if (pressed('l3')) wardrobe();
  return pad;
}
