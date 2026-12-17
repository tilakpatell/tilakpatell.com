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
//   mouse   where a mouse works it too: 'left', 'right' (its buttons) or 'move'
//   with    a pad button held with the action's own, a chord: 'lb' for the big
//           power and the planet's (chord.js); a prompt shows both
//   unread  the hands the table names that the code does not read yet: ['pad'] where a
//           fight's controller is the grammar's default (the manager's ruling on #3001,
//           7800038382) and no code reads a pad there
//
// FIGHTS, PLACES (the fights and the places that are not), KINDS, PAD_INPUTS, MOUSE; isKeyCode(code) → whether a fight may be bound to it; ACTIONS { fight: [action] }; actionsOf(fight);
// actionOf(fight, id) → the action or null

export const FIGHTS = Object.freeze(['flight', 'gunner', 'helm', 'battery', 'sortie', 'duel', 'foot']);
// Every place the hands are read in: the fights, and places that are not
// (a menu, the map, a talk, a dock), whose rows the game UX and UI and the
// space stations lanes give (#3001, 7800624613). A test of the fight's
// grammar runs on FIGHTS alone, never on a menu.
export const PLACES = Object.freeze([...FIGHTS]);
export const KINDS = Object.freeze(['press', 'hold', 'axis']);
const BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right'];
const HALVES = ['lx-', 'lx+', 'ly-', 'ly+', 'rx-', 'rx+', 'ry-', 'ry+'];
export const PAD_INPUTS = Object.freeze([...BUTTONS, ...HALVES]);
export const MOUSE = Object.freeze(['left', 'right', 'move']);
// a KeyboardEvent.code a fight may be bound to (the letters, the digits, the arrows and the keys a hand finds without looking)
const CODE = /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|Enter|Escape|Tab|Backquote|Shift(Left|Right)|Control(Left|Right)|Alt(Left|Right)|Comma|Period|Slash|Semicolon|Quote|Bracket(Left|Right)|Backslash|Minus|Equal|Backspace)$/;
export const isKeyCode = (code) => typeof code === 'string' && CODE.test(code);

// (one action, frozen to its arrays: the table is read by every surface and changed by none)
function act(id, name, kind, keys, pad, touch = null, more = {}) {
  const a = { id, name, kind, keys: Object.freeze([...keys]), pad: Object.freeze([...pad]), touch, toggle: false, change: true, unread: [], ...more };
  if (a.maps) a.maps = Object.freeze([...a.maps]);
  a.unread = Object.freeze([...a.unread]);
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
  // (B and X with LB held: lib/input/chord.js)
  act('ultimate', 'Big power', 'press', ['KeyX'], ['b'], 'fc-power', { with: 'lb' }),
  act('planetPower', 'Planet power', 'press', ['KeyB'], ['x'], null, { maps: ['universe'], with: 'lb' }),
  // (E or Enter: land, board, dock, go in, take a pod, work a thing; the pad's X: cargo/padAct.js)
  act('act', 'Go in or land', 'press', ['KeyE', 'Enter'], ['x'], 'hud-prompt'),
  act('jump', 'Jump', 'press', ['KeyJ'], ['up'], 'universe-jump'),
  act('scan', 'Scan', 'press', ['KeyZ'], ['down'], null, { maps: ['universe'] }),
  // (the pad’s ↓ is the gate home in the galaxy and the scan on the universe map: the evidence’s finding)
  act('home', 'Gate home', 'press', ['KeyU'], ['down'], 'fc-home'),
  act('seat', 'Change seat', 'press', ['KeyV'], ['left'], 'universe-view'),
  act('map', 'Nav map', 'press', ['KeyM'], ['right'], 'hud-map'),
  act('jettison', 'Jettison cargo', 'press', ['KeyK'], ['back'], null, { maps: ['universe'] }),
  act('cell', 'Shield cell', 'press', ['Digit4'], ['l3'], 'aid-cells'),
  act('pack', 'Ammo pack', 'press', ['Digit5'], ['r3'], 'aid-ammo'),
  act('portal', 'Portal gun', 'press', ['KeyP'], [], null, { maps: ['universe'] }),
  act('below', 'Go below', 'press', ['KeyL'], [], null, { maps: ['universe'] }),
  out('Flight menu'),
];

// ── The gunner's seats, on the universe map (ride/ride.js, ride/gunnerHands.js) ──
// The mouse aims (pointer lock), its left button fires and its right holds
// the sight; the arrows and W A S D lay the guns, eased. A pad's right stick
// aims through padShape.js, RT fires, LT holds the sight, RB picks, Y swaps,
// Start backs out and X held leaves. Touch is GunnerHud.jsx's three buttons
// and a drag over the view. (The hands' design: the gunner's seats.)
const GUNNER = [
  axis('aimLeft', 'Aim left', 'aimX', -1, ['ArrowLeft', 'KeyA'], ['rx-'], 'gunner-drag', { mouse: 'move' }),
  axis('aimRight', 'Aim right', 'aimX', 1, ['ArrowRight', 'KeyD'], ['rx+'], 'gunner-drag', { mouse: 'move' }),
  axis('aimUp', 'Aim up', 'aimY', 1, ['ArrowUp', 'KeyW'], ['ry-'], 'gunner-drag', { mouse: 'move' }),
  axis('aimDown', 'Aim down', 'aimY', -1, ['ArrowDown', 'KeyS'], ['ry+'], 'gunner-drag', { mouse: 'move' }),
  act('fire', 'Fire', 'hold', ['KeyF'], ['rt'], 'gunner-fire', { mouse: 'left' }),
  act('zoom', 'Hold the sight', 'hold', ['KeyZ'], ['lt'], 'gunner-zoom', { mouse: 'right', toggle: true }),
  act('pick', 'Pick a target', 'press', ['KeyT'], ['rb'], 'gunner-target'),
  act('swap', 'Swap seats', 'press', ['KeyR', 'KeyC'], ['y'], 'gunner-swap'),
  act('leave', 'Hold to leave', 'hold', ['KeyE'], ['x']),
  out('Leave the guns', ['start']),
];

// ── The Star Destroyer's helm (runtime/imperial/tour.js; capital/helmRules.js's helmInput) ──
// No controller is read aboard the Destroyer. Touch is Interior.jsx's stick,
// Ahead and Astern, Target and Gun, and the attacks' row of buttons.
const HELM = [
  axis('wheelLeft', 'Wheel left', 'wheel', -1, ['KeyA', 'ArrowLeft'], ['lx-'], 'hud-stick', { unread: ['pad'] }),
  axis('wheelRight', 'Wheel right', 'wheel', 1, ['KeyD', 'ArrowRight'], ['lx+'], 'hud-stick', { unread: ['pad'] }),
  axis('pitchUp', 'Bow up', 'pitch', 1, ['ArrowUp'], ['ry-'], 'hud-stick', { unread: ['pad'] }),
  axis('pitchDown', 'Bow down', 'pitch', -1, ['ArrowDown'], ['ry+'], 'hud-stick', { unread: ['pad'] }),
  axis('ahead', 'Engines ahead', 'engines', 1, ['KeyW'], ['ly-'], 'helm-ahead', { unread: ['pad'] }),
  axis('astern', 'Engines astern', 'engines', -1, ['KeyS'], ['ly+', 'lt'], 'helm-astern', { unread: ['pad'] }),
  act('target', 'Next target', 'press', ['KeyT'], ['rb'], 'helm-target', { unread: ['pad'] }),
  act('part', 'Its next gun', 'press', ['KeyP'], ['right'], 'helm-gun', { unread: ['pad'] }),
  act('broadside', 'Broadside', 'press', ['Digit1'], [], 'helm-attack'),
  act('ionBarrage', 'Ion barrage', 'press', ['Digit2'], [], 'helm-attack'),
  act('tractor', 'Tractor beam', 'press', ['Digit3'], [], 'helm-attack'),
  act('squadrons', 'Launch squadrons', 'press', ['Digit4'], [], 'helm-attack'),
  act('orbitalStrike', 'Orbital strike', 'press', ['Digit5'], [], 'helm-attack'),
  act('ground', 'Ground target', 'press', ['KeyG'], [], 'helm-ground'),
  // (E takes the helm and gives it up again where it stands: tour.js's enter)
  act('leave', 'Leave the helm', 'press', ['KeyE'], ['x'], 'hud-prompt', { unread: ['pad'] }),
  out('Leave the ship', ['start'], 'hud-exit', { unread: ['pad'] }),
];

// ── A battery's seat aboard the Destroyer (capital/batteryView.js) ──
const BATTERY = [
  axis('layLeft', 'Train left', 'train', -1, ['KeyA', 'ArrowLeft'], ['rx-'], 'hud-stick', { unread: ['pad'] }),
  axis('layRight', 'Train right', 'train', 1, ['KeyD', 'ArrowRight'], ['rx+'], 'hud-stick', { unread: ['pad'] }),
  axis('layUp', 'Elevate', 'elevate', 1, ['KeyW', 'ArrowUp'], ['ry-'], 'hud-stick', { unread: ['pad'] }),
  axis('layDown', 'Depress', 'elevate', -1, ['KeyS', 'ArrowDown'], ['ry+'], 'hud-stick', { unread: ['pad'] }),
  act('fire', 'Fire', 'hold', ['Space'], ['rt'], 'battery-fire', { unread: ['pad'] }),
  // (Tab or ] the next battery, Shift+Tab or [ the last)
  act('next', 'Next battery', 'press', ['BracketRight', 'Tab'], ['rb'], 'battery-next', { unread: ['pad'] }),
  act('last', 'Last battery', 'press', ['BracketLeft'], ['lb'], null, { unread: ['pad'] }),
  out('Leave the ship', ['start'], 'hud-exit', { unread: ['pad'] }),
];

// ── A fighter launched from the Destroyer's bay (capital/sortieView.js) ──
// W and S tip the nose as a flight sim's stick does (S pulls it up), the
// arrows are the throttle: the other way round from flight's.
const SORTIE = [
  axis('turnLeft', 'Turn left', 'turn', -1, ['KeyA'], ['lx-'], 'hud-stick', { unread: ['pad'] }),
  axis('turnRight', 'Turn right', 'turn', 1, ['KeyD'], ['lx+'], 'hud-stick', { unread: ['pad'] }),
  axis('noseUp', 'Nose up', 'nose', 1, ['KeyS'], ['ry-'], 'hud-stick', { unread: ['pad'] }),
  axis('noseDown', 'Nose down', 'nose', -1, ['KeyW'], ['ry+'], 'hud-stick', { unread: ['pad'] }),
  axis('throttleUp', 'Throttle up', 'throttle', 1, ['ArrowUp'], ['ly-'], null, { unread: ['pad'] }),
  axis('throttleDown', 'Throttle down', 'throttle', -1, ['ArrowDown'], ['ly+', 'lt'], null, { unread: ['pad'] }),
  act('boost', 'Boost', 'hold', ['ShiftLeft', 'ShiftRight'], ['a'], 'sortie-boost', { toggle: true, unread: ['pad'] }),
  out('Leave the ship', ['start'], 'hud-exit', { unread: ['pad'] }),
];

// ── A saber duel (the saber lane's components/universe/duel/duelControls.js,
// on its branch claude/saber-fight-drawn-d0f908, not yet on main) ──
// The walk is the on-foot keys; F or a click strikes, held past HEAVY a
// heavy strike; the right button held guards. No controller or touch control
// is bound to the duel yet.
const DUEL = [
  axis('forward', 'Step forward', 'walk', 1, ['KeyW'], ['ly-'], 'hud-stick', { unread: ['pad'] }),
  axis('back', 'Step back', 'walk', -1, ['KeyS'], ['ly+'], 'hud-stick', { unread: ['pad'] }),
  axis('left', 'Step left', 'side', -1, ['KeyA'], ['lx-'], 'hud-stick', { unread: ['pad'] }),
  axis('right', 'Step right', 'side', 1, ['KeyD'], ['lx+'], 'hud-stick', { unread: ['pad'] }),
  act('run', 'Run', 'hold', ['ShiftLeft', 'ShiftRight'], ['l3'], null, { toggle: true, unread: ['pad'] }),
  // (a press: let go before HEAVY a light strike, after it a heavy one)
  act('strike', 'Strike', 'hold', ['KeyF'], ['rt'], null, { mouse: 'left', unread: ['pad'] }),
  act('guard', 'Guard', 'hold', [], ['lt'], null, { mouse: 'right', toggle: true, unread: ['pad'] }),
  act('special', 'Form special', 'press', ['KeyQ'], []),
  act('dodge', 'Dodge', 'press', ['Space'], ['a'], null, { unread: ['pad'] }),
  act('form1', 'First form', 'press', ['Digit1'], []),
  act('form2', 'Second form', 'press', ['Digit2'], []),
  act('form3', 'Third form', 'press', ['Digit3'], []),
  act('form4', 'Fourth form', 'press', ['Digit4'], []),
  act('form5', 'Fifth form', 'press', ['Digit5'], []),
  act('form6', 'Sixth form', 'press', ['Digit6'], []),
  act('form7', 'Seventh form', 'press', ['Digit7'], []),
  out('Pause', ['start'], 'hud-menu', { unread: ['pad'] }),
];

// ── On foot on the universe map: a world's ground and a station's inside ──
// The scene's FOOT_KEYS and footKey (W S or the arrows walk, A D or the
// arrows turn, Q E step sideways, Shift runs, Space jumps, F fires); the pad
// is footInput.js's footInputOf and FOOT_PRESSES; touch is the flight HUD's
// stick and thumbs, worn on foot (FlightHud.jsx's `foot`).
const FOOT = [
  axis('forward', 'Walk forward', 'walk', 1, ['KeyW', 'ArrowUp'], ['ly-'], 'hud-stick'),
  axis('back', 'Walk back', 'walk', -1, ['KeyS', 'ArrowDown'], ['ly+'], 'hud-stick'),
  axis('turnLeft', 'Turn left', 'turn', -1, ['KeyA', 'ArrowLeft'], ['rx-'], 'hud-stick', { mouse: 'move' }),
  axis('turnRight', 'Turn right', 'turn', 1, ['KeyD', 'ArrowRight'], ['rx+'], 'hud-stick', { mouse: 'move' }),
  axis('stepLeft', 'Step left', 'side', -1, ['KeyQ'], ['lx-']),
  axis('stepRight', 'Step right', 'side', 1, ['KeyE'], ['lx+']),
  act('run', 'Run', 'hold', ['ShiftLeft', 'ShiftRight'], ['lt'], 'universe-boost', { toggle: true }),
  act('jump', 'Jump', 'hold', ['Space'], ['a'], 'universe-climb'),
  act('fire', 'Fire', 'hold', ['KeyF'], [], 'universe-fire', { mouse: 'left' }),
  act('nextTarget', 'Next trooper', 'press', ['KeyT'], [], 'universe-target'),
  // (G: a door, or back in the ship; anywhere else the crewmate's ability, held for one that is held)
  act('board', 'Board or open', 'press', ['KeyG'], ['x'], 'fc-board'),
  act('second', 'Second power', 'hold', ['KeyV'], []),
  act('swap', 'Other crewmate', 'press', ['KeyX'], ['y'], 'universe-view'),
  act('gadget', 'Next gadget', 'press', ['KeyB'], []),
  act('vent', 'Vent heat', 'press', ['KeyR'], []),
  act('emote', 'Emote wheel', 'hold', ['KeyZ'], []),
  act('firstPerson', 'First person', 'press', ['KeyP'], []),
  act('todo', 'Things to do', 'press', ['KeyL'], ['b']),
  act('goIn', 'Go in', 'press', ['Enter'], []),
  out('Menu'),
];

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
