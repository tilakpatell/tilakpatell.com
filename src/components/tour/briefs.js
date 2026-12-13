// The map's flying cards: the player's tour's first chapter
// (chapters/player.js, `brief: '/universe/fly'`). What the map is, how to
// fly, and where the rest is. (Worlds once had basics of their own, shown on
// a first arrival; they're gone: you're dropped straight in, and every
// control and tip is in the guide, guide/pages.js.)
//
// A stop is { id, title, text, keys, touch, at }: `keys` and `touch` are
// rows as the guide writes them ([keys, what they do]), the keyboard's or a
// phone's, whichever this device is; `at` lights something on the page
// (data-tour), and a card in the middle where it isn't showing.

const help = (where) => ({
  id: 'help',
  at: 'guide',
  title: 'The rest is under ?',
  text: `Every control and tip for ${where} is in the guide: press ? (or tap the button) any time. Esc gets you out of most things.`,
});

export const BRIEFS = {
  // the map's first flight
  '/universe/fly': [
    // (three cards, where there were five: a visitor who has just taken off
    // wants to fly; the roll, the jump, targets, the camera and the hangar
    // are in the guide, which the last card points at)
    {
      id: 'hello',
      title: 'Flying',
      // (the player's tour shows these too, before a ship may be picked)
      text: ({ ship } = {}) =>
        `${ship ? 'You’re flying.' : 'Pick a ship on the panel to fly it yourself.'} The stations round the sun are the site’s pages; the planets out in deep space are its worlds. Fly down into a planet’s air to land on it.`,
    },
    {
      id: 'fly',
      title: 'The stick',
      text: 'Throttle up and steer. The worlds are far apart: boost in the open and the pulse drive takes over, or open the nav map and let the ship take you.',
      keys: [
        ['W S', 'Throttle'],
        ['← ↑ ↓ →', 'Steer the nose'],
        ['Space / Shift', 'Boost'],
        ['M', 'The nav map: pick a place and a drive'],
        ['hold F', 'Fire'],
      ],
      touch: [
        ['Drag', 'Fly, anywhere on the map'],
        ['Boost', 'Hold to go fast'],
        ['Tap', 'A planet or station, to fly there'],
        ['Fire', 'Shoot'],
      ],
    },
    help('the map'),
  ],
};

// the rows this device reads: a phone's where there are any, else the
// keyboard's, and none for a phone where a stop has only the keyboard's
export const rowsFor = (step, touch) => (touch ? step.touch ?? null : step.keys ?? null);
