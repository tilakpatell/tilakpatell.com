// What a player can do in each fight, and with what: one table, which every
// prompt, the guide and the settings read (the combat UI's design, section 9).
// It is filled from what the code does today, found by reading it, and it
// changes no binding: the scenes still bind their own keys until the hands are
// wired to it (the evidence lists each place: docs/superpowers/evidence/
// combat-ui/2026-12-17-the-hands.md). `actions.test.js` holds it to every
// module that exports its bindings.
//
// An action: { id, name, kind, keys, pad, touch, toggle, change, axis?, sign?, maps? }
//   id      the action's own name, unique in its fight
//   name    what a prompt calls it: two or three words, sentence case
//   kind    'press' (acts once as it goes down), 'hold' (acts while it is
//           down), or 'axis' (one half of an analogue control: `axis` names
//           the control and `sign` the half, so the keys are a stick pushed
//           all the way and a pad's stick or trigger is the stick)
//   keys    KeyboardEvent.code values, as a QWERTY layout types them (the
//           scenes read e.key today: the evidence's first finding)
//   pad     the standard mapping's controls by the names games/pad.js's
//           reading gives them, a stick's half as 'lx-' … 'ry+'
//   touch   the id of the touch control a supported tablet works it with
//           (its class in the HUD), or null where there is none
//   toggle  whether the hold may be made a toggle in the settings
//   change  whether the visitor may change it (the way out, Escape, may not)
//   maps    where it is not on both flight maps: ['universe'] or ['galaxy']
//
// FIGHTS, KINDS, PAD_INPUTS; ACTIONS { fight: [action] }; actionsOf(fight);
// actionOf(fight, id) → the action or null

export const FIGHTS = Object.freeze(['flight', 'gunner', 'helm', 'battery', 'sortie', 'duel', 'foot']);
export const KINDS = Object.freeze(['press', 'hold', 'axis']);
const BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right'];
const HALVES = ['lx-', 'lx+', 'ly-', 'ly+', 'rx-', 'rx+', 'ry-', 'ry+'];
export const PAD_INPUTS = Object.freeze([...BUTTONS, ...HALVES]);

// (one action, frozen to its arrays: the table is read by every surface and changed by none)
function act(id, name, kind, keys, pad, touch = null, more = {}) {
  const a = { id, name, kind, keys: Object.freeze([...keys]), pad: Object.freeze([...pad]), touch, toggle: false, change: true, ...more };
  if (a.maps) a.maps = Object.freeze([...a.maps]);
  return Object.freeze(a);
}
const axis = (id, name, control, sign, keys, pad, touch = null, more = {}) => act(id, name, 'axis', keys, pad, touch, { axis: control, sign, ...more });
// the way out of a fight: the menu (or the seat, the station, the duel's pause), never changed
const out = (name, pad = ['start'], touch = 'hud-menu', more = {}) => act('out', name, 'press', ['Escape'], pad, touch, { change: false, ...more });

// ── Flight, on the universe map and in the galaxy ──
// The held keys are both scenes' `KEYS` (W S the throttle, A D the roll, the
// arrows the nose, Space or Shift the boost, F the guns); the presses are
// each scene's onKeyDown; a pad is controls.js's padAxes and PAD_PRESSES
// (the galaxy's GALAXY_PRESSES), its caps padInUse.js's PAD_CAPS; touch is
// the flight HUD's thumbs (runtime/hud/flight/FlightHud.jsx) and its stick.
const FLIGHT = [
  axis('throttleUp', 'Throttle up', 'throttle', 1, ['KeyW'], ['ly-'], 'hud-stick'),
  axis('throttleDown', 'Throttle down', 'throttle', -1, ['KeyS'], ['ly+', 'lt'], 'hud-stick'),
  axis('rollLeft', 'Roll left', 'roll', -1, ['KeyA'], ['lx-']),
  axis('rollRight', 'Roll right', 'roll', 1, ['KeyD'], ['lx+']),
  axis('turnLeft', 'Turn left', 'turn', -1, ['ArrowLeft'], ['rx-'], 'hud-stick'),
  axis('turnRight', 'Turn right', 'turn', 1, ['ArrowRight'], ['rx+'], 'hud-stick'),
  axis('noseUp', 'Nose up', 'nose', 1, ['ArrowUp'], ['ry-'], 'universe-climb'),
  axis('noseDown', 'Nose down', 'nose', -1, ['ArrowDown'], ['ry+'], 'universe-climb'),
  act('boost', 'Boost', 'hold', ['Space', 'ShiftLeft', 'ShiftRight'], ['a'], 'universe-boost', { toggle: true }),
  act('fire', 'Fire', 'hold', ['KeyF'], ['rt'], 'universe-fire'),
  // (T, the pad's RB, the touch Target: a tap the next target, held what is on you: controls.js's holdTap)
  act('nextTarget', 'Next target', 'press', ['KeyT'], ['rb'], 'universe-target'),
  act('prevTarget', 'Last target', 'press', ['KeyQ'], ['lb']),
  act('weapon', 'Next weapon', 'press', ['KeyR'], ['y'], 'universe-weapon'),
  act('weapon1', 'First weapon', 'press', ['Digit1'], []),
  act('weapon2', 'Second weapon', 'press', ['Digit2'], []),
  act('weapon3', 'Third weapon', 'press', ['Digit3'], []),
  act('power', 'Crew power', 'press', ['KeyG'], ['b'], 'fc-power'),
  act('ultimate', 'Big power', 'press', ['KeyX'], [], 'fc-power'),
  act('planetPower', 'Planet power', 'press', ['KeyB'], [], null, { maps: ['universe'] }),
  // (E or Enter: land, board, dock, go in, take a pod, work a thing; the pad's X: cargo/padAct.js)
  act('act', 'Go in or land', 'press', ['KeyE', 'Enter'], ['x'], 'hud-prompt'),
  act('jump', 'Jump', 'press', ['KeyJ'], ['up'], 'universe-jump'),
  act('scan', 'Scan', 'press', ['KeyZ'], ['down'], null, { maps: ['universe'] }),
  act('home', 'Gate home', 'press', ['KeyU'], [], 'fc-home'),
  act('seat', 'Change seat', 'press', ['KeyV'], ['left'], 'universe-view'),
  act('map', 'Nav map', 'press', ['KeyM'], ['right'], 'hud-map'),
  act('jettison', 'Jettison cargo', 'press', ['KeyK'], ['back'], null, { maps: ['universe'] }),
  act('cell', 'Shield cell', 'press', ['Digit4'], ['l3'], 'aid-cells'),
  act('pack', 'Ammo pack', 'press', ['Digit5'], ['r3'], 'aid-ammo'),
  act('portal', 'Portal gun', 'press', ['KeyP'], [], null, { maps: ['universe'] }),
  act('below', 'Go below', 'press', ['KeyL'], [], null, { maps: ['universe'] }),
  out('Flight menu'),
];

// The fights still to be read in: each holds only its way out until its
// section is filled from its code (the gunner's seats, the Destroyer's
// stations, the duel and the walk).
const GUNNER = [out('Leave the guns')];
const HELM = [out('Leave the helm')];
const BATTERY = [out('Leave the battery')];
const SORTIE = [out('Leave the bay')];
const DUEL = [out('Pause')];
const FOOT = [out('Menu')];

export const ACTIONS = Object.freeze({
  flight: Object.freeze(FLIGHT),
  gunner: Object.freeze(GUNNER),
  helm: Object.freeze(HELM),
  battery: Object.freeze(BATTERY),
  sortie: Object.freeze(SORTIE),
  duel: Object.freeze(DUEL),
  foot: Object.freeze(FOOT),
});

export const actionsOf = (fight) => ACTIONS[fight] ?? [];
export const actionOf = (fight, id) => actionsOf(fight).find((a) => a.id === id) ?? null;
