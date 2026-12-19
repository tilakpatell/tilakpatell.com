// The Star Destroyer tour's keys, by mode: one key a mode does one thing, and the Force's keys
// are the Force's only where nothing else is bound to them. Pure. The rows are read from the
// site's one table of the hands (lib/input/actions.js) wherever it has the tour's action (the
// helm, the duel, a fighter's sortie, a talk, the walk's own keys); the tour's own presses that
// the table has no row for are listed here, each once.
//
//   TOUR_MODES: 'walk' (on foot in a room), 'npc-focus' (one of the crew held in focus, the right
//     button down on them: the walk's keys but the Force's, and the four acts on the crew's own
//     letters, ./crewDialogue.js's DEFAULT_CAPS, G, R, F and Q, never a digit), 'helm'
//     (the ship's wheel), 'holo-rts' (the tactical plot), 'palpatine' (the Emperor's call), 'lift'
//     (in the car), 'sortie' (a fighter launched), 'duel' (the training room's saber)
//   FORCE_KEYS: { code → power }   the Force's six presses (lib/force/powers.js)
//   ANSWER_KEYS: { code → n }   the crew's four acts by key (the slot answer<n>)
//   P is the view (the foot table's `view`: behind or out of the eyes) on foot, in the car and in
//   a held focus; at the helm and the plot it is the target's next gun (`part`), as the table has it
//   1 to 4 are the lift's decks in the car (its panel's rows, top down), and the heavy attacks at
//   the helm and the plot; no digit is bound on foot or in a held focus but Shift's launches
//   PALPATINE_CODES(who) → [{ id, codes }]   a call's choices as key codes (./palpatineRules.js's
//     PALPATINE_KEYS: the letter and the digit of each; E and Escape end it)
//   bindingsOf(mode, { who }) → [{ action, codes, shift?, kind }]   the mode's rows; a code bound
//     twice in a mode (Shift held counting as another key) throws as the table is made
//   dispatch(mode, code, { shift, who }) → { action, kind, arg? } | null   what a key does in a mode:
//     action is the row's id ('move', 'enter', 'power', 'choose', …), arg the power or the choice
//   modeOf({ room, helm, holo, call, talk, duel, sortie }) → the mode the tour is in
import { actionsOf } from '../../lib/input/actions';
import { DEFAULT_CAPS, SLOTS } from './crewDialogue';
import { DECKS } from './liftCar';
import { PALPATINE_KEYS } from './palpatineRules';

export const TOUR_MODES = Object.freeze(['walk', 'npc-focus', 'helm', 'holo-rts', 'palpatine', 'lift', 'sortie', 'duel']);
export const FORCE_KEYS = Object.freeze({ KeyQ: 'push', KeyF: 'pull', KeyG: 'grip', KeyR: 'throw', KeyX: 'slam', KeyC: 'sense' });
export const ANSWER_KEYS = Object.freeze(Object.fromEntries(SLOTS.map((slot, i) => [`Key${DEFAULT_CAPS[slot]}`, i + 1])));

// a row: what it does, its codes, held (a key kept down) or pressed, with Shift or without
const row = (action, codes, { kind = 'press', shift = false, arg } = {}) => Object.freeze({ action, codes: Object.freeze([...codes]), kind, shift, ...(arg === undefined ? {} : { arg }) });
// the table's rows of a fight, by id, under the tour's own action names
const from = (fight, pairs) => pairs.map(([id, action, more]) => {
  const a = actionsOf(fight).find((x) => x.id === id);
  if (!a) throw new Error(`tourKeys: ${fight} has no row ${id}`);
  return row(action, a.keys, { kind: a.kind === 'press' ? 'press' : 'hold', ...more });
});
// the held keys of a walk (lib/input/actions.js's foot rows: WASD, the arrows, Shift to run)
const WALK = () => from('foot', [
  ['forward', 'move'], ['back', 'move'], ['stepLeft', 'move'], ['stepRight', 'move'],
  ['lookLeft', 'look'], ['lookRight', 'look'], ['lookUp', 'look'], ['lookDown', 'look'], ['run', 'run'],
]);
const FORCE = () => Object.entries(FORCE_KEYS).map(([code, power]) => row('power', [code], { arg: power }));
const MENU = row('menu', ['Escape']);
// the view on foot: P, the foot table's row
const VIEW = () => from('foot', [['view', 'view']]);
// the walk's own presses beside its held keys and the Force (the same in a held focus)
const ON_FOOT = () => [
  ...WALK(),
  ...from('foot', [['act', 'enter'], ['swap', 'swap'], ['nextTarget', 'target']]),
  row('holo', ['KeyH']), row('outside', ['KeyO']), row('plan', ['KeyM', 'Tab']),
  ...VIEW(), row('zoom', ['KeyZ']),
  ...LAUNCH(), MENU,
];
// the launches from the ventral bay, wherever the bay is in reach (Shift and a digit; L to fly)
const LAUNCH = () => [
  row('launch', ['KeyL']),
  ...['fighters', 'interceptors', 'bombers'].map((wing, i) => row('wing', [`Digit${i + 1}`], { shift: true, arg: wing })),
];
const ATTACKS = () => from('helm', ['broadside', 'ionBarrage', 'tractor', 'squadrons', 'orbitalStrike'].map((id) => [id, 'attack', { arg: id }]));

export function PALPATINE_CODES(who = 'vader') {
  const choices = PALPATINE_KEYS.choices[who === 'piett' ? 'piett' : 'vader'];
  // (Escape is the call's own end; E says goodbye: the 'end' choice by its letter alone)
  return choices.map(({ id, key, alt }) => ({ id, codes: [`Key${key}`, ...(alt === 'Esc' ? [] : [`Digit${alt}`])] }));
}

const ROWS = {
  walk: () => [...ON_FOOT(), ...FORCE()],
  'npc-focus': () => [
    ...ON_FOOT(),
    ...Object.entries(ANSWER_KEYS).map(([code, n]) => row('answer', [code], { arg: n })),
  ],
  helm: () => [
    ...from('helm', [
      ['wheelLeft', 'steer'], ['wheelRight', 'steer'], ['pitchUp', 'steer'], ['pitchDown', 'steer'], ['ahead', 'steer'], ['astern', 'steer'],
      ['target', 'target'], ['part', 'part'], ['ground', 'ground'], ['leave', 'enter'], ['out', 'menu'],
    ]),
    ...ATTACKS(), row('holo', ['KeyH']), row('zoom', ['KeyZ']), ...LAUNCH(),
  ],
  'holo-rts': () => [
    ...from('helm', [['target', 'target'], ['part', 'part'], ['ground', 'ground']]),
    ...ATTACKS(), row('holo', ['KeyH']), row('zoom', ['KeyZ']), ...LAUNCH(), MENU,
  ],
  palpatine: (who) => [
    ...PALPATINE_CODES(who).map(({ id, codes }) => row('choose', codes, { arg: id })),
    row('view', [`Key${PALPATINE_KEYS.view}`]),
    row('end', [PALPATINE_KEYS.end]),
  ],
  lift: () => [
    ...WALK(),
    ...from('foot', [['act', 'enter']]),
    ...VIEW(),
    ...DECKS.map(({ deck }, i) => row('ride', [`Digit${i + 1}`, `Numpad${i + 1}`], { arg: deck })),
    ...FORCE(),
    MENU,
  ],
  sortie: () => [
    ...from('sortie', [
      ['throttleUp', 'fly'], ['throttleDown', 'fly'], ['rollLeft', 'fly'], ['rollRight', 'fly'], ['turnLeft', 'fly'], ['turnRight', 'fly'],
      ['noseUp', 'fly'], ['noseDown', 'fly'], ['boost', 'boost'], ['out', 'menu'],
    ]),
    row('dock', ['KeyB']), row('enter', ['KeyE']),
  ],
  duel: () => [
    ...from('duel', [
      ['forward', 'move'], ['back', 'move'], ['left', 'move'], ['right', 'move'], ['run', 'run'], ['strike', 'strike'], ['special', 'special'],
      ['dodge', 'dodge'], ['act', 'finish'], ['out', 'menu'],
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => [`form${n}`, 'form', { arg: n }]),
    ]),
  ],
};

const keyOf = (code, shift) => (shift ? `Shift+${code}` : code);
const tables = new Map();
function table(mode, who) {
  const id = `${mode}:${mode === 'palpatine' && who === 'piett' ? 'piett' : 'vader'}`;
  if (tables.has(id)) return tables.get(id);
  const make = ROWS[mode];
  if (!make) throw new Error(`tourKeys: no mode called ${mode}`);
  const out = new Map();
  for (const r of make(who)) {
    for (const code of r.codes) {
      const k = keyOf(code, r.shift);
      const had = out.get(k);
      if (had) throw new Error(`tourKeys: ${k} is both ${had.action} and ${r.action} in ${mode}`);
      out.set(k, r);
    }
  }
  tables.set(id, out);
  return out;
}

export const bindingsOf = (mode, { who } = {}) => [...new Set(table(mode, who).values())];

export function dispatch(mode, code, { shift = false, who } = {}) {
  if (!TOUR_MODES.includes(mode) || typeof code !== 'string') return null;
  const t = table(mode, who);
  // (a row held with Shift is reached with Shift alone; one without it is reached either way, so
  // Shift and W still walks, and runs)
  const r = t.get(keyOf(code, shift)) ?? (shift ? t.get(code) : null);
  if (!r) return null;
  return { action: r.action, kind: r.kind, ...(r.arg === undefined ? {} : { arg: r.arg }) };
}

export function modeOf({ room, helm = false, holo = false, call = false, talk = false, duel = false, sortie = false } = {}) {
  if (call) return 'palpatine';
  if (duel) return 'duel';
  if (talk) return 'npc-focus';
  if (holo) return 'holo-rts';
  if (helm) return 'helm';
  if (sortie || room === 'sortie') return 'sortie';
  if (room === 'lift') return 'lift';
  return 'walk';
}
