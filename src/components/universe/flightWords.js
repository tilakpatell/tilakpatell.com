// What the flight settings call A and D and the throttle, by the hands flying
// (FlightSettings.jsx): a keyboard's keys, or a touch screen's thumbs, where
// A and D is the slide rocker beside the nose's (the HUD kit's FlightHud) and
// the throttle is the stick's up and down. Pure, tested. The keys are named
// by their caps (`cap(id)`: the hands' legend for a flight action, lib/input/legend.js's
// keyCap on the page), never by a letter in a string.
//   settingWords(touch, c, cap?) → { adLegend, adHint, throttleHint }

const AD_HINT = { roll: 'As in Battlefront: roll over, then pull the nose round', turn: 'Swing the nose left and right, like the arrows', strafe: 'Slide sideways, the nose held where it is' };
const AD_HINT_TOUCH = { ...AD_HINT, strafe: 'Slide sideways with the ◀ ▶ rocker beside the nose’s, the nose held where it is' };
const THROTTLE_HINT = { hold: (k) => `Hold ${k.up} to go, let go to coast to a stop`, set: (k) => `Tap ${k.up} and ${k.down} to set a speed the ship holds; hold ${k.down} at nothing to back off. A controller’s left stick nudges it` };
// (the table's defaults, where no cap is handed in)
const DEFAULT_CAP = { throttleUp: 'W', throttleDown: 'S', rollLeft: 'A', rollRight: 'D' };
const THROTTLE_HINT_TOUCH = { hold: 'Drag up to go, let go to coast to a stop', set: 'Drag up or back to nudge a speed the ship holds once you let go; hold back at nothing to back off' };
// (with Drag up and down on Nose the stick tips the nose, so it has no throttle to set)
const NO_STICK_THROTTLE = 'Drag up and down is on Nose, so the stick sets no speed: Boost to go';

export function settingWords(touch, c, cap = (id) => DEFAULT_CAP[id]) {
  if (!touch) {
    const k = { up: cap('throttleUp'), down: cap('throttleDown') };
    return { adLegend: `${cap('rollLeft')} and ${cap('rollRight')}`, adHint: AD_HINT[c.ad], throttleHint: THROTTLE_HINT[c.throttle]?.(k) };
  }
  return { adLegend: 'Side to side', adHint: AD_HINT_TOUCH[c.ad], throttleHint: c.dragUp === 'pitch' ? NO_STICK_THROTTLE : THROTTLE_HINT_TOUCH[c.throttle] };
}
