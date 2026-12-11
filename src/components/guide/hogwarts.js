// Hogwarts' keys: written once, here, and read by the guide's /hogwarts page
// (./pages.js) and the world's basics (tour/briefs.js), so the two never
// say different things. A file of its own, as ./cybertron.js and
// ./mario64.js are, so the guide's pages stay small. Every key the world
// will have is here from the first (the design's §4.5, §4.6 and §4.8): the
// wand comes at the first lesson, the broom at the flying lesson and the
// Map after the first week, and the groups say so. Rows as the guide
// writes them ([keys, what they do], ./keys.js).

import { VIEW_ROW } from '../../lib/viewMode';

export const HOGWARTS_WALK = [
  ['W A S D / ← ↑ ↓ →', 'Walk'],
  ['Shift', 'Run'],
  ['Drag', 'Look round'],
  ['E / Enter', 'Do what the prompt says (go in at a door, take a boat)'],
  VIEW_ROW,
  ['Esc', 'The Menu'],
];

export const HOGWARTS_KEYS = [
  { label: 'On foot', rows: HOGWARTS_WALK },
  {
    label: 'The arrival and the Sorting',
    rows: [
      ['Enter', 'Straight to the castle, once you’ve seen the arrival whole'],
      ['1 2 3 4', 'Answer the Sorting Hat'],
      ['← → / ↑ ↓, Enter', 'Pick an answer and give it'],
    ],
  },
  {
    label: 'In the castle',
    rows: [
      ['E', 'Take a stair, knock, read the notice board, look through a telescope: what the prompt says'],
      ['Type, then Enter', 'Say a password or a riddle’s answer to the door that asks, or write a letter in the Owlery'],
      ['1 2 3', 'Think of what you need, at the bare wall on the seventh floor'],
      ['Esc', 'Leave the room you’re in, back the way you came'],
    ],
  },
  {
    label: 'The wand (from your first lesson)',
    rows: [
      ['hold Q', 'The spell wheel: point at a spell and let go'],
      ['1', 'Lumos, and Nox: the wand lights, and goes out'],
      ['2', 'Wingardium Leviosa: lift a thing and carry it'],
      ['3', 'Alohomora: open what’s locked and may be opened'],
      ['4', 'Accio: bring a thing within 20 m to your hand'],
      ['5', 'Incendio: light a torch, a fire or a cauldron'],
      ['6', 'Expelliarmus: disarm, in a duel'],
      ['7', 'Stupefy: stun, in a duel'],
      ['8', 'Protego: a shield for a second, that throws a spell back'],
      ['9', 'Expecto Patronum: once you’ve learnt it'],
      ['1 2 3, in a duel', 'The spells you’ve found and carry: the spellbook, on the Menu'],
    ],
  },
  {
    label: 'The broom (from the flying lesson)',
    rows: [
      ['W', 'Lean forward and go'],
      ['S', 'Brake'],
      ['A D', 'Bank'],
      ['Space', 'Up'],
      ['C', 'Down'],
      ['Shift', 'Flat out'],
      ['B', 'Call your broom and get on, anywhere outside; on it, come gently down and off'],
      ['E', 'Get on at the rack, and off again; catch the Snitch'],
    ],
  },
  { label: 'The Map (after the first week)', rows: [['M', 'The Marauder’s Map, open and shut']] },
  { label: 'After dark (the cloak from Christmas)', rows: [['I', 'The invisibility cloak, on and off: Filch can’t see you under it, his cat can']] },
];

export const HOGWARTS_PAD = [
  {
    label: 'Controller',
    rows: [
      ['Left stick', 'Walk or steer the broom'],
      ['Right stick', 'Look round'],
      ['Left Alt / right mouse', 'Focus on someone nearby. Press 1 or click to talk, 2 or scroll up to greet, and 3 or scroll down to challenge.'],
      ['LT / L2', 'Face someone nearby and hold to focus. A / × talks, X / □ greets, and Y / △ challenges. Elsewhere, run or fly flat out.'],
      ['A / Cross', 'Do what the prompt says, or catch the Snitch'],
      ['B / Circle', 'Leave a room or open the Menu'],
      ['Start / Options', 'Leave a room or open the Menu'],
      ['Y / Triangle', 'Call the broom, or come down and get off'],
      ['X / Square', 'Climb on the broom; down on the directional pad descends'],
      ['RT / R2', 'Cast the spell on the wand'],
      ['LB / L1 and RB / R1', 'Previous and next spell on the wand'],
      ['← ↑ →', 'Cast the three carried spell slots in a duel'],
      ['L3', 'Change the view'],
    ],
  },
];

export const HOGWARTS_TOUCH = [
  {
    label: 'On foot',
    rows: [
      ['Stick', 'Walk (push it all the way to run)'],
      ['Swipe', 'Look round'],
      ['Tap', 'The prompt, to do what it says'],
      ['Menu', 'View: over the shoulder, or through your eyes'],
    ],
  },
  {
    label: 'The arrival and the Sorting',
    rows: [
      ['Straight to the castle', 'Skip the arrival, once you’ve seen it whole'],
      ['Tap an answer', 'Answer the Sorting Hat'],
    ],
  },
  {
    label: 'The broom (from the flying lesson)',
    rows: [
      ['Broom', 'Call your broom and get on, anywhere outside'],
      ['Stick', 'Fly (push it all the way for flat out)'],
      ['Up, Down', 'Climb and sink'],
      ['Land', 'Come gently down where you are, and off'],
    ],
  },
  { label: 'After dark', rows: [['Menu, Put the cloak on', 'The invisibility cloak, once you have it']] },
];
