// What the Doomsday page says, kept apart from how it is drawn: the three
// universes of the premise, the ledger of worlds, the multiverse's rules and
// the six stones. Every line is the site's own words for what the films
// state on screen; where a thing is not the studio's word the page says whose
// it is (docs/research/2026-12-13-mcu-citadel-and-doomsday.md holds the
// sources). Pure data, held by files.test.js.

export const FILM = Object.freeze({
  title: 'Avengers: Doomsday',
  opens: '18 December 2026',
  // the studio's whole premise, in the site's words
  premise: 'Heroes from three distinct universes are set on a deadly collision course.',
  // what the studio has not said, and who has
  caveat: 'The studio names no numbers. These are the universes the three teams come from, as the encyclopaedias give them; which worlds collide, it has not said.',
});

// The three strands, top to bottom as they are drawn. `colour` is the
// strand's ink on the night ground.
export const STRANDS = Object.freeze([
  {
    id: '616',
    colour: '#ff6f61',
    whose: 'The Avengers’',
    what: 'The world the films have followed since 2008: the armour, the shield, the snap and the five years after it.',
    shown: 'Every film from Iron Man on. First called 616 by Mysterio in Spider-Man: Far From Home, who lied about the rest; the number stood in Doctor Strange in the Multiverse of Madness.',
  },
  {
    id: '828',
    colour: '#7fdcff',
    whose: 'The Fantastic Four’s',
    what: 'A 1960s that went another way: one family of heroes, and a future that came early.',
    shown: 'The Fantastic Four: First Steps.',
  },
  {
    id: '10005',
    colour: '#ffd35c',
    whose: 'The X-Men’s',
    what: 'The world of the earlier X-Men films, where mutants are known, and feared.',
    shown: 'X-Men (2000) and the films after it. Named on screen in Deadpool & Wolverine, where Deadpool calls it home.',
  },
]);

// The designations said on screen, and what each is.
export const LEDGER = Object.freeze([
  { id: '616', name: 'The main one', what: 'Where the Avengers assembled. Every other number is counted from here.', note: 'Some lists give 199999. That number is a handbook’s, printed in 2008; no film says it.' },
  { id: '838', name: 'The Illuminati’s', what: 'Its Illuminati sat in judgement on a Strange from 616, and a Wanda from 616 ended them in an afternoon.', note: 'Doctor Strange in the Multiverse of Madness.' },
  { id: '828', name: 'The Fantastic Four’s', what: 'A retro-futurist Earth with one team of heroes, the Four, in their tower in New York.', note: 'The Fantastic Four: First Steps.' },
  { id: '10005', name: 'The X-Men’s', what: 'The films that ran from 2000, kept as a world of its own.', note: 'Deadpool & Wolverine.' },
]);

// The rules, as the films state them.
export const RULES = Object.freeze([
  { term: 'The Sacred Timeline', what: 'A bundle of realities kept apart from the rest. Not one line: a braid of them.', from: 'Loki' },
  { term: 'A nexus event', what: 'A choice that goes the other way and grows a branch.', from: 'Loki' },
  { term: 'An incursion', what: 'Two universes whose boundary wears through until they meet. One ends, or both. Heavy travel between them is what wears it.', from: 'Doctor Strange in the Multiverse of Madness' },
  { term: 'An anchor being', what: 'Someone a universe hangs on. When they die, it withers.', from: 'Deadpool & Wolverine' },
]);

// The six stones, in the gauntlet's order (src/components/interests/stones.js
// draws them; src/components/avengers/hq/stones.js keeps the ones won).
export const STONE_FILES = Object.freeze([
  { id: 'space', was: 'Inside the Tesseract.', did: 'It opened a door to anywhere.' },
  { id: 'mind', was: 'In a sceptre, then in Vision’s brow.', did: 'It woke minds, and bent them.' },
  { id: 'reality', was: 'The Aether, and not a stone at all until the end.', did: 'It made things other than they were.' },
  { id: 'power', was: 'In the Orb, on Morag.', did: 'It levelled whatever it touched.' },
  { id: 'time', was: 'In the Eye of Agamotto.', did: 'It ran a moment forward, back, or round again.' },
  { id: 'soul', was: 'On Vormir.', did: 'It asked for someone loved, and took them.' },
]);

// The door each stone is behind, by the compound's addresses
// (../world/links.js): the Soul Stone takes two, as Vormir took two.
export const STONE_DOORS = Object.freeze({
  space: ['hangar'],
  mind: ['training'],
  reality: ['lawn'],
  power: ['workshop'],
  time: ['lab'],
  soul: ['range', 'operations'],
});

// The half of the Soul Stone each of its two doors gives up
// (../hq/stones.js's SOUL_HALVES).
export const SOUL_DOORS = Object.freeze({ range: 'soul-clint', operations: 'soul-natasha' });

// What became of them, in the story's own years.
export const STONES_END = 'In the story’s 2018 the main timeline’s six were destroyed, by the hand that had gathered them. The six borrowed from the past five years on were all taken back.';

// The archive (moved here from the compound's page). The soundboard: the
// films' lines, then the sounds.
export const BOARD = [
  'avengersAssemble',
  'ironMan',
  'canDoThisAllDay',
  'iAmGroot',
  'wakandaForever',
  'hulkSmash',
  'punyGod',
  'weHaveAHulk',
  'heIsAdopted',
  'mrStark',
  'iAmInevitable',
  'salvation',
  'doItMyself',
  ['hulkRoar', 'The Hulk roars'],
  ['snap', 'The snap'],
  ['marvel', 'The Marvel Studios opening'],
];

export const ON_DISPLAY = [
  { id: 'marvel-ironman', title: 'Iron Man armour', note: 'From the cave-built Mark I to the suits that followed, under glass.' },
  { id: 'marvel-shield', title: 'Captain America’s shield', note: 'Vibranium, and it shows every dent.' },
  { id: 'marvel-campus', title: 'Avengers Campus', note: 'A Quinjet parked on the roof of the Avengers’ headquarters, at Disney California Adventure.' },
  { id: 'marvel-gauntlet', title: 'The Infinity Gauntlet', note: 'A replica, all six stones set. Snap responsibly.' },
];

export const SCENES = ['marvelAssemble', 'marvelGroot', 'snap'];
