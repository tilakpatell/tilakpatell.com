// Pure helpers for the Controls & Accessibility sheet (ControlsSheet.jsx):
// maps src/lib/input/actions.js and remap.js onto Cap.jsx descriptors, touch
// labels, clash lookups, toggle rows, colour-blind palette swatches, and raw
// gamepad button/stick capture. Zero React, zero DOM.

import { FIGHTS, actionsOf } from '../../../lib/input/actions.js';
import { BUTTON_CAPS, keyLegend } from '../../../lib/input/caps.js';
import { clash } from '../../../lib/input/remap.js';
import { lookOf } from '../fight/look.js';
import { capOf as menuCapOf } from './cap.js';

export const CONTROLS_SECTIONS = Object.freeze(['Controls', 'Controller', 'Accessibility']);

export const FIGHT_LABELS = Object.freeze({
  flight: 'Flight',
  gunner: 'Gunner',
  helm: 'Helm',
  battery: 'Battery',
  sortie: 'Sortie',
  duel: 'Duel',
  foot: 'On foot',
});

export const FIGHT_NOTES = Object.freeze({
  flight: 'Universe map and galaxy starfighter controls',
  gunner: 'Turret and gunner seat controls',
  helm: 'Capital ship bridge helm',
  battery: 'Capital ship battery deck',
  sortie: 'Launched bay fighter controls',
  duel: 'Seven Forms lightsabre duel',
  foot: 'Planets, stations and interiors on foot',
});

export const HAND_LABELS = Object.freeze({
  keys: 'Keyboard',
  pad: 'Controller',
  touch: 'Touch',
});

export const FAMILY_LABELS = Object.freeze({
  xbox: 'Xbox',
  playstation: 'DualSense',
  generic: 'Generic',
});

export const PALETTE_LABELS = Object.freeze({
  default: 'Standard',
  protan: 'Protan',
  deutan: 'Deutan',
  tritan: 'Tritan',
});

export const TOUCH_LABELS = Object.freeze({
  'hud-stick': 'Left thumb stick',
  'hud-prompt': 'Context prompt',
  'hud-map': 'Nav map button',
  'hud-menu': 'Menu button',
  'hud-exit': 'Exit button',
  'universe-climb': 'Nose rocker',
  'universe-boost': 'Boost button',
  'universe-fire': 'Fire button',
  'universe-autofire': 'Auto-fire button',
  'universe-countermeasure': 'Countermeasure button',
  'universe-target': 'Target button',
  'universe-weapon': 'Weapon cycle',
  'universe-jump': 'Jump button',
  'universe-view': 'View switch',
  'fc-power': 'Power button',
  'fc-home': 'Gate home button',
  'fc-board': 'Board button',
  'aid-cells': 'Shield cell button',
  'aid-ammo': 'Ammo pack button',
  'gunner-drag': 'Drag to aim',
  'gunner-fire': 'Fire button',
  'gunner-zoom': 'Sight toggle',
  'gunner-target': 'Target button',
  'gunner-swap': 'Swap seats button',
  'helm-ahead': 'Ahead button',
  'helm-astern': 'Astern button',
  'helm-target': 'Target button',
  'helm-gun': 'Next gun button',
  'helm-attack': 'Heavy attack row',
  'helm-ground': 'Ground target',
  'battery-fire': 'Fire button',
  'battery-next': 'Next battery',
  'sortie-boost': 'Boost button',
});

// Face button → menu cap glyph name for DualSense shapes and generic diamond.
const SHAPE_OF = Object.freeze({ a: 'cross', b: 'circle', x: 'square', y: 'triangle' });
const PLACE_OF = Object.freeze({ a: 's', b: 'e', x: 'w', y: 'n' });

// Standard Gamepad button index → src/lib/input/actions.js name.
export const STANDARD_BUTTONS = Object.freeze([
  'a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt',
  'back', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right',
]);
const STICK_AXES = Object.freeze([
  [0, 'lx-', 'lx+'],
  [1, 'ly-', 'ly+'],
  [2, 'rx-', 'rx+'],
  [3, 'ry-', 'ry+'],
]);
export const CAPTURE_STICK_THRESHOLD = 0.65;

// Convert one stored pad input ('a', 'rb', 'ly-') into a Cap.jsx descriptor.
export function padCapOf(input, family = 'xbox') {
  if (!input) return null;
  if (family === 'playstation' && SHAPE_OF[input]) return menuCapOf(SHAPE_OF[input], 'shapes');
  if (family === 'generic' && PLACE_OF[input]) return menuCapOf(PLACE_OF[input], 'diamond');
  const table = BUTTON_CAPS[family] ?? BUTTON_CAPS.generic;
  const legend = table[input] ?? input;
  return menuCapOf(legend, family === 'xbox' ? 'letters' : 'keys');
}

// Cap descriptors shown for an action's bindings on the chosen hand.
export function bindingCapsOf(action, binding, { hand = 'keys', family = 'xbox', layout = null, learnt = null } = {}) {
  if (!action || hand === 'touch') return [];
  const list = binding?.[hand] ?? action[hand] ?? [];
  if (hand === 'keys') {
    return list.map((code) => ({
      code,
      cap: menuCapOf(keyLegend(code, layout, learnt), 'keys'),
    }));
  }
  const chord = action.with ? padCapOf(action.with, family) : null;
  return list.map((input) => ({
    code: input,
    chord,
    cap: padCapOf(input, family),
  }));
}

export const touchLabelOf = (touchId) => (touchId ? TOUCH_LABELS[touchId] ?? touchId : null);

export const mouseLabelOf = (mouse) => {
  if (mouse === 'left') return 'Left click';
  if (mouse === 'right') return 'Right click';
  if (mouse === 'move') return 'Mouse move';
  if (mouse === 'wheel') return 'Scroll wheel';
  return null;
};

// Map each action id in `fight` to the clashes affecting it on `hand`.
export function clashMapOf(bindings, fight, hand) {
  const out = {};
  for (const c of clash(bindings, fight)) {
    if (hand && c.hand !== hand) continue;
    for (const id of c.actions) {
      out[id] ??= [];
      out[id].push({
        hand: c.hand,
        input: c.input,
        others: c.actions.filter((other) => other !== id),
      });
    }
  }
  return out;
}

export const totalClashesOf = (bindings, fight) => clash(bindings, fight).length;

// Every hold action across all fights that can be switched to a toggle.
export function toggleActionsOf() {
  const out = [];
  for (const fight of FIGHTS) {
    for (const action of actionsOf(fight)) {
      if (action.toggle) out.push({ fight, action, fightLabel: FIGHT_LABELS[fight] ?? fight });
    }
  }
  return out;
}

// Colour role preview swatches read directly from fight/look.js.
export function paletteSwatchesOf(palette = 'default', skin = null, contrast = false) {
  const look = lookOf({
    skin,
    contrast,
    palette: palette === 'default' ? null : palette,
  });
  return [
    { role: 'Accent', colour: look.accent },
    { role: 'Warning', colour: look.warn },
    { role: 'Caution', colour: look.amber },
    { role: 'Friend', colour: look.friend },
  ];
}

// Snapshot active buttons/sticks on a raw Gamepad so a button held to confirm
// "Remap" does not immediately bind itself.
export function snapshotPadInputs(pad) {
  const active = new Set();
  if (!pad) return active;
  const buttons = pad.buttons ?? [];
  for (let i = 0; i < STANDARD_BUTTONS.length; i++) {
    if (buttons[i]?.pressed || (buttons[i]?.value ?? 0) > 0.5) active.add(STANDARD_BUTTONS[i]);
  }
  const axes = pad.axes ?? [];
  for (const [index, neg, pos] of STICK_AXES) {
    const v = axes[index] ?? 0;
    if (v <= -CAPTURE_STICK_THRESHOLD) active.add(neg);
    if (v >= CAPTURE_STICK_THRESHOLD) active.add(pos);
  }
  return active;
}

// Return the first freshly pressed standard button or stick half, or null.
export function firstNewPadInput(pad, baseline = new Set()) {
  const now = snapshotPadInputs(pad);
  for (const input of now) {
    if (!baseline.has(input)) return input;
  }
  return null;
}

export const defaultFightFor = (fight) => (FIGHTS.includes(fight) ? fight : 'flight');

export const inputDisplayName = (input, hand, { family = 'xbox', layout = null, learnt = null } = {}) => {
  if (hand === 'keys') return keyLegend(input, layout, learnt);
  const parts = String(input).split('+');
  const caps = BUTTON_CAPS[family] ?? BUTTON_CAPS.generic;
  return parts.map((p) => caps[p] ?? p).join('+');
};

export const countCustomBindings = (changes, fight) => {
  const mine = changes?.[fight];
  if (!mine || typeof mine !== 'object') return 0;
  return Object.keys(mine).length;
};
