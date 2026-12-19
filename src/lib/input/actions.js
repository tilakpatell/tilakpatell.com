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
//   held    { keys?, pad? }: seconds a key or a button is held before the action
//           goes, where a tap of the same one is another action's or nothing
//           (the menu's way out, the jettison, the vent, the foot's second power)
//   when    the one state it is live in ('down': to fly again on the screen of a
//           loss), so it shares its keys with the actions of play
//   shift   true where the key is pressed with Shift (the guide's ?)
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
export const PLACES = Object.freeze([...FIGHTS, 'menu', 'map', 'talk']);
export const KINDS = Object.freeze(['press', 'hold', 'axis']);
const BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right'];
const HALVES = ['lx-', 'lx+', 'ly-', 'ly+', 'rx-', 'rx+', 'ry-', 'ry+'];
export const PAD_INPUTS = Object.freeze([...BUTTONS, ...HALVES]);
export const MOUSE = Object.freeze(['left', 'right', 'move', 'wheel']);
// the states an action may be live in alone (`when`): 'down', the screen of a loss
export const WHENS = Object.freeze(['down']);
// a KeyboardEvent.code a fight may be bound to (the letters, the digits, the arrows and the keys a hand finds without looking)
const CODE = /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|Enter|Escape|Tab|Backquote|Shift(Left|Right)|Control(Left|Right)|Alt(Left|Right)|Comma|Period|Slash|Semicolon|Quote|Bracket(Left|Right)|Backslash|Minus|Equal|Backspace|PageUp|PageDown)$/;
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
  act('autoFire', 'Auto-fire', 'press', ['KeyN'], [], 'universe-autofire'),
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
  // (E or Enter: land, board, dock, go in, go below at its hatch, take a pod, work a thing; the pad's X: cargo/padAct.js.
  // Going below was L, which is the things to do now: the clash named on #3001)
  act('act', 'Go in or land', 'press', ['KeyE', 'Enter'], ['x'], 'hud-prompt'),
  act('jump', 'Jump', 'press', ['KeyJ'], ['up'], 'universe-jump'),
  act('scan', 'Scan', 'press', ['KeyZ'], ['down'], null, { maps: ['universe'] }),
  // (the pad’s ↓ is the gate home in the galaxy and the scan on the universe map: the evidence’s finding)
  act('home', 'Gate home', 'press', ['KeyU'], ['down'], 'fc-home', { held: { keys: 0.6, pad: 0.6 } }),
  act('seat', 'Change seat', 'press', ['KeyV'], ['left'], 'universe-view'),
  // (View is the map everywhere; the jettison is held, as the gate home is, and a row of the menu: #3001, 7801163956)
  act('map', 'Nav map', 'press', ['KeyM'], ['back'], 'hud-map'),
  act('jettison', 'Jettison cargo', 'press', ['KeyK'], [], null, { maps: ['universe'], held: { keys: 0.6 } }),
  act('todo', 'Things to do', 'press', ['KeyL'], ['right'], null, { unread: ['keys', 'pad'] }),
  act('guide', 'Controls', 'press', ['Slash'], [], null, { shift: true, unread: ['keys'] }),
  act('cell', 'Shield cell', 'press', ['Digit4'], ['l3'], 'aid-cells'),
  act('pack', 'Ammo pack', 'press', ['Digit5'], ['r3'], 'aid-ammo'),
  act('countermeasure', 'Countermeasure', 'press', ['KeyY'], ['y'], 'universe-countermeasure', { with: 'lb' }),
  act('subtarget', 'Next subtarget', 'press', ['BracketRight'], ['rb'], null, { with: 'lb' }),
  act('wingOrder', 'Wingman order', 'press', ['Digit6'], ['right'], null, { with: 'lb' }),
  act('portal', 'Portal gun', 'press', ['KeyP'], [], null, { maps: ['universe'] }),
  // (on the screen of a loss: to fly again, #3001, 7802183314)
  act('confirm', 'Fly again', 'press', ['Space', 'Enter'], ['a'], 'hud-prompt', { when: 'down', unread: ['keys', 'pad'] }),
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
  // (the orbital strike is the big power, as in every fight; a ground target is picked on the view: #3001, 7802183314)
  act('ultimate', 'Orbital strike', 'press', ['KeyX'], ['b'], 'helm-attack', { with: 'lb', unread: ['keys', 'pad'] }),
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
  // (it flies as every fighter does, and rolls on A and D: #3001, 7800896123; the code turns on A D and throttles on the arrows until the capital lane's files are wired)
  axis('throttleUp', 'Throttle up', 'throttle', 1, ['KeyW'], ['ly-'], 'hud-stick', { unread: ['keys', 'pad'] }),
  axis('throttleDown', 'Throttle down', 'throttle', -1, ['KeyS'], ['ly+', 'lt'], 'hud-stick', { unread: ['keys', 'pad'] }),
  axis('rollLeft', 'Roll left', 'roll', -1, ['KeyA'], ['lx-'], null, { unread: ['keys', 'pad'] }),
  axis('rollRight', 'Roll right', 'roll', 1, ['KeyD'], ['lx+'], null, { unread: ['keys', 'pad'] }),
  axis('turnLeft', 'Turn left', 'turn', -1, ['ArrowLeft'], ['rx-'], 'hud-stick', { unread: ['keys', 'pad'] }),
  axis('turnRight', 'Turn right', 'turn', 1, ['ArrowRight'], ['rx+'], 'hud-stick', { unread: ['keys', 'pad'] }),
  axis('noseUp', 'Nose up', 'nose', 1, ['ArrowUp'], ['ry-'], 'hud-stick', { unread: ['keys', 'pad'] }),
  axis('noseDown', 'Nose down', 'nose', -1, ['ArrowDown'], ['ry+'], 'hud-stick', { unread: ['keys', 'pad'] }),
  act('boost', 'Boost', 'hold', ['Space', 'ShiftLeft', 'ShiftRight'], ['a'], 'sortie-boost', { toggle: true, unread: ['keys', 'pad'] }),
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
  // (the finisher, when the foe is open to it, named by its prompt: #3001, 7802183314)
  act('act', 'Finish', 'press', ['KeyE'], ['x'], 'hud-prompt', { unread: ['keys', 'pad'] }),
  out('Pause', ['start'], 'hud-menu', { unread: ['pad'] }),
];

// ── On foot: a world's ground, a station's inside, a ship's decks ──
// As the characters in the open world lane ruled them (#3001, 7801113866),
// which holds footInput.js and the scene's footKey and wires them: a walk
// into a duel changes no hand. What the code does not read yet is `unread`;
// touch is the flight HUD's stick and thumbs, worn on foot, as found.
const FOOT = [
  axis('forward', 'Walk forward', 'walk', 1, ['KeyW'], ['ly-'], 'hud-stick'),
  axis('back', 'Walk back', 'walk', -1, ['KeyS'], ['ly+'], 'hud-stick'),
  axis('stepLeft', 'Step left', 'side', -1, ['KeyA'], ['lx-'], null, { unread: ['keys'] }),
  axis('stepRight', 'Step right', 'side', 1, ['KeyD'], ['lx+'], null, { unread: ['keys'] }),
  axis('lookLeft', 'Look left', 'turn', -1, ['ArrowLeft'], ['rx-'], 'hud-stick', { mouse: 'move' }),
  axis('lookRight', 'Look right', 'turn', 1, ['ArrowRight'], ['rx+'], 'hud-stick', { mouse: 'move' }),
  axis('lookUp', 'Look up', 'tilt', 1, ['ArrowUp'], ['ry-'], null, { mouse: 'move', unread: ['keys', 'pad'] }),
  axis('lookDown', 'Look down', 'tilt', -1, ['ArrowDown'], ['ry+'], null, { mouse: 'move', unread: ['keys', 'pad'] }),
  act('run', 'Run', 'hold', ['ShiftLeft', 'ShiftRight'], ['l3'], 'universe-boost', { toggle: true, unread: ['pad'] }),
  // (Jump; Dodge with a weapon raised or a foe locked: one key, named by the state)
  act('burst', 'Jump', 'press', ['Space'], ['a'], 'universe-climb'),
  act('fire', 'Fire', 'hold', ['KeyF'], ['rt'], 'universe-fire', { mouse: 'left', unread: ['pad'] }),
  act('aim', 'Aim', 'hold', ['KeyZ'], ['lt'], null, { mouse: 'right', toggle: true, unread: ['keys', 'pad'] }),
  act('power', 'Crew power', 'press', ['KeyG'], ['b'], null, { unread: ['pad'] }),
  act('second', 'Second power', 'hold', ['KeyX'], ['b'], null, { held: { pad: 0.35 }, unread: ['keys', 'pad'] }),
  // (the prompt's own words: Board, Open, Talk, Trade, Take, Sit)
  act('act', 'Board or open', 'press', ['KeyE', 'Enter'], ['x'], 'fc-board', { unread: ['keys'] }),
  act('cycle', 'Next in hand', 'press', ['KeyR'], ['y'], null, { unread: ['keys', 'pad'] }),
  act('prevTarget', 'Last target', 'press', ['KeyQ'], ['lb'], null, { unread: ['keys', 'pad'] }),
  act('nextTarget', 'Next target', 'press', ['KeyT'], ['rb'], 'universe-target', { unread: ['pad'] }),
  act('lock', 'Lock on', 'press', [], ['r3'], null, { unread: ['pad'] }),
  act('swap', 'Other crewmate', 'press', ['KeyV'], ['left'], 'universe-view', { unread: ['keys', 'pad'] }),
  act('view', 'First person', 'press', ['KeyP'], ['up'], null, { mouse: 'wheel', unread: ['pad'] }),
  act('todo', 'Things to do', 'press', ['KeyL'], ['right'], null, { unread: ['pad'] }),
  act('emote', 'Gestures', 'hold', ['KeyY'], ['down'], null, { unread: ['keys', 'pad'] }),
  // (the cycle's key held, unless the heat's rules need a press: the characters lane says)
  act('vent', 'Vent heat', 'press', ['KeyR'], ['y'], null, { held: { keys: 0.35, pad: 0.35 }, unread: ['keys', 'pad'] }),
  act('guide', 'Controls', 'press', ['Slash'], [], null, { shift: true, unread: ['keys'] }),
  out('Menu'),
];

// ── Places that are not fights: a menu (a sheet or a cover), the chart and a
// talk, as the game UX and UI lane wrote them (#3001, 7801035459, section 2).
// None is read through the table yet; a test of the fights' grammar runs on
// FIGHTS alone. ──
const U = { unread: ['keys', 'pad'] };
const MENU = [
  // (held half a second, it shuts every level; a press of Escape is Back, one level)
  act('out', 'Menu', 'press', ['Escape'], ['start'], 'hud-menu', { change: false, held: { keys: 0.5 }, ...U }),
  act('back', 'Back', 'press', ['Escape', 'Backspace'], ['b'], 'menu-back', U),
  act('confirm', 'Select', 'press', ['Enter', 'Space'], ['a'], 'menu-tap', { mouse: 'left', ...U }),
  act('up', 'Move up', 'press', ['ArrowUp', 'KeyW'], ['up', 'ly-'], null, U),
  act('down', 'Move down', 'press', ['ArrowDown', 'KeyS'], ['down', 'ly+'], null, U),
  act('left', 'Move left', 'press', ['ArrowLeft', 'KeyA'], ['left', 'lx-'], null, U),
  act('right', 'Move right', 'press', ['ArrowRight', 'KeyD'], ['right', 'lx+'], null, U),
  act('tabPrev', 'Last tab', 'press', ['KeyQ'], ['lb'], 'menu-tab', U),
  act('tabNext', 'Next tab', 'press', ['KeyT'], ['rb'], 'menu-tab', U),
  act('pagePrev', 'Last page', 'press', ['PageUp', 'BracketLeft'], ['lt'], null, U),
  act('pageNext', 'Next page', 'press', ['PageDown', 'BracketRight'], ['rt'], null, U),
  act('other', 'The row’s own', 'press', ['KeyR'], ['y'], 'menu-row', U),
  axis('scrollUp', 'Scroll up', 'scroll', 1, [], ['ry-'], 'menu-drag', { mouse: 'wheel', ...U }),
  axis('scrollDown', 'Scroll down', 'scroll', -1, [], ['ry+'], 'menu-drag', { mouse: 'wheel', ...U }),
];
const MAP = [
  axis('panLeft', 'Move left', 'panX', -1, ['ArrowLeft', 'KeyA'], ['lx-'], 'map-drag', U),
  axis('panRight', 'Move right', 'panX', 1, ['ArrowRight', 'KeyD'], ['lx+'], 'map-drag', U),
  axis('panUp', 'Move up', 'panY', 1, ['ArrowUp', 'KeyW'], ['ly-'], 'map-drag', U),
  axis('panDown', 'Move down', 'panY', -1, ['ArrowDown', 'KeyS'], ['ly+'], 'map-drag', U),
  axis('zoomIn', 'Draw in', 'zoom', 1, ['Equal'], ['rt'], 'map-pinch', { mouse: 'wheel', ...U }),
  axis('zoomOut', 'Draw out', 'zoom', -1, ['Minus'], ['lt'], 'map-pinch', { mouse: 'wheel', ...U }),
  act('pick', 'Pick', 'press', ['Enter', 'Space'], ['a'], 'map-tap', U),
  act('list', 'Places', 'press', ['KeyR'], ['y'], 'map-list', U),
  out('Menu', ['start'], 'hud-menu', U),
];
const TALK = [
  // (each named by the answer's own words; on a pad, moved to and A)
  act('answer1', 'First answer', 'press', ['Digit1'], [], 'talk-answer', { unread: ['keys'] }),
  act('answer2', 'Second answer', 'press', ['Digit2'], [], 'talk-answer', { unread: ['keys'] }),
  act('answer3', 'Third answer', 'press', ['Digit3'], [], 'talk-answer', { unread: ['keys'] }),
  act('answer4', 'Fourth answer', 'press', ['Digit4'], [], 'talk-answer', { unread: ['keys'] }),
  act('next', 'Go on', 'press', ['Enter', 'Space'], ['a'], 'talk-tap', U),
  act('leave', 'Leave', 'press', ['Escape'], ['b'], 'talk-leave', { change: false, ...U }),
];

export const ACTIONS = Object.freeze({
  flight: Object.freeze(FLIGHT),
  gunner: Object.freeze(GUNNER),
  helm: Object.freeze(HELM),
  battery: Object.freeze(BATTERY),
  sortie: Object.freeze(SORTIE),
  duel: Object.freeze(DUEL),
  foot: Object.freeze(FOOT),
  menu: Object.freeze(MENU),
  map: Object.freeze(MAP),
  talk: Object.freeze(TALK),
});

export const actionsOf = (fight) => ACTIONS[fight] ?? [];
export const actionOf = (fight, id) => actionsOf(fight).find((a) => a.id === id) ?? null;
