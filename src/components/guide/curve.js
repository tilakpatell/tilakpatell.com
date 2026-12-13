// The Central Finite Curve's keys, touch controls and tips, as the guide's
// /curve page shows them (./pages.js): a file of its own, as ./c137.js is.
// Rows as the guide writes them ([keys, what they do], ./keys.js; [title, text] a tip).

export const CURVE = {
  keys: [
    { label: 'Flying', rows: [['W S', 'Throttle'], ['A D', 'Roll'], ['← ↑ ↓ →', 'Steer the nose'], ['Space / Shift', 'Boost']] },
    { label: 'The portal gun', rows: [['J', 'Pick a place: a portal opens ahead, fly through it'], ['U', 'A portal home, out to the universe map'], ['E', 'Land, near a world or the Citadel'], ['Esc', 'The menu']] },
  ],
  touch: [{ rows: [['Stick', 'Steer'], ['Go', 'Hold to fly'], ['Boost', 'Hold to go fast'], ['Portal to…', 'Its button at the top: pick a place'], ['Home', 'Its button at the top: the portal home']] }],
  pad: [{ rows: [['Left stick', 'Throttle and roll'], ['Right stick', 'Steer the nose'], ['A / Cross', 'Boost'], ['LT / L2', 'Brake'], ['X / Square', 'Land near a world'], ['D-pad up', 'Pick a portal destination'], ['D-pad down', 'Portal home'], ['Start / Options', 'Open or close the menu'], ['B / Circle', 'Close a list or dialog']] }],
  tips: [
    ['The wall', 'The Curve is walled off: fly to its edge and it ripples, flares where you touch it and turns you back. The bubbles on it are the realities kept out.'],
    ['Landing', 'Come in slow beside a world or the Citadel and E lands you there, as it does from the universe map.'],
  ],
};
