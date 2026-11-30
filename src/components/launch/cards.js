// The quick tour's cards (QuickTour.jsx): the site in five, read in half a
// minute while the universe gets ready behind them. A card is a title, a
// sentence, and rows of keys (each with what it does) for a keyboard, or a
// sentence of its own for a touch screen. `key` is the palette's shortcut
// (⌘K or Ctrl K, lib/palette's shortcutLabel). `art` names the drawing.
//
// (the flying card's keys are the five that matter in the first minute,
// UniverseMap's hint; the guide has the rest)

export const cardsFor = ({ key = 'Ctrl K' } = {}) => [
  {
    id: 'universe',
    art: 'sun',
    title: 'My site is a universe',
    text: 'Every page and every world is a place you can fly to.',
  },
  {
    id: 'stations',
    art: 'stations',
    title: 'The stations are my pages',
    text: 'Experience, projects, résumé and contact orbit the sun. Fly up to one and it opens.',
  },
  {
    id: 'worlds',
    art: 'planets',
    title: 'The planets are worlds I love',
    text: 'Star Wars, Marvel, Middle-earth and more. Fly down into a planet’s air to go in.',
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
    touch: 'Drag to fly, and hold Boost and Fire. A phone flies better on its side.',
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
    after: 'Rather read? The Classic switch is at the top of every page.',
  },
];

// the brief the flying card stands in for: the map's first flight
// (components/tour/brief's ASKED), not shown again once this card has been
export const FLY_BRIEF = '/universe/fly';
