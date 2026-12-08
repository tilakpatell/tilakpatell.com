// The quick tour's cards (QuickTour.jsx): the site in three, read in a
// quarter of a minute while the universe gets ready behind them: what it
// is, how to fly, and how to find anything. (They were five; the stations
// and the planets each had a card of their own, which the first now says
// in a sentence.) A card is a title, a sentence, and rows of keys (each
// with what it does) for a keyboard, or a sentence of its own for a touch
// screen. `key` is the palette's shortcut (⌘K or Ctrl K, lib/palette's
// shortcutLabel). `art` names the drawing.
//
// (the flying card's keys are the five that matter in the first minute,
// UniverseMap's hint; the guide has the rest)

export const cardsFor = ({ key = 'Ctrl K' } = {}) => [
  {
    id: 'universe',
    art: 'sun',
    title: 'My site is a universe',
    text: 'The stations round the sun are my pages; the planets further out are worlds I love. Fly to one and it opens.',
  },
  {
    id: 'fly',
    art: 'ship',
    title: 'Flying',
    rows: [
      { keys: ['W', 'S'], text: 'throttle' },
      { keys: ['Arrows'], text: 'steer' },
      { keys: ['Space'], text: 'boost' },
      { keys: ['F'], text: 'fire' },
    ],
    touch: 'Drag to fly, and hold Boost and Fire.', // (a tablet's: phones have the classic site, whichever way they're held)
  },
  {
    id: 'help',
    art: 'compass',
    title: 'You can’t get lost',
    rows: [
      { keys: ['M'], text: 'the nav map' },
      { keys: [key], text: 'search' },
      { keys: ['?'], text: 'the guide' },
    ],
    touch: 'The nav map, search and the guide are buttons on the screen.',
    after: 'Rather read? The switch to the classic site is at the top of every page.',
  },
];

// the brief the flying card stands in for: the map's first flight
// (components/tour/brief's ASKED), not shown again once this card has been
export const FLY_BRIEF = '/universe/fly';
