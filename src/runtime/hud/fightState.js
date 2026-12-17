// The fight's one state (./presence.js's `state`), for the scenes to read a frame: the flight HUD's writer
// (flight/flightHud.js) sets it where it marks data-state, and a map reads it for the film's vignette while the
// fight is critical (lib/feel/film.js). Pure: a value; set only to a state from the closed list.
//
//   fightState() → 'calm' | 'alert' | 'fight' | 'critical' | 'down'; setFightState(state)

import { STATES } from './presence.js';

let now = 'calm';

export const fightState = () => now;
export function setFightState(s) {
  if (STATES.includes(s)) now = s;
}
