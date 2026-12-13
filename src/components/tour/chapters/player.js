import { WORLDS } from '../../worlds/worlds';
import { ACHIEVEMENTS } from '../../Achievements';

// The player's tour: what there is to play, in about three minutes. The
// ship (the map's own basics, briefs.js's '/universe/fly'), the worlds,
// playing together and the checklist, all on the map. Chapter 1 is the
// shell (shared.js's SHELL_STOPS); these follow. It was ten minutes: a card
// for every world and a walk into eight of them, each a download. Now it
// says how many there are, offers three to start with, and leaves the rest
// to the nav map and the guide's checklist
// (docs/decisions/2026-12-03-the-tours-are-two-to-four-minutes.md).

// Three worlds to start with, by address: the biggest, the one most played
// like a game, and one drawn in code that opens at once on any device. A
// phone's button says the download where it's more than a megabyte
// (worlds.js's WORLD_MB, in the stop's ctx).
export const FIRST_WORLDS = ['/galaxy', '/avengers/compound', '/dot-matrix'];
const go = (to) => {
  const { label } = WORLDS.find((w) => w.to === to);
  return { label: ({ touch, mb } = {}) => (touch && mb?.[to] > 1 ? `${label} · ${mb[to]} MB` : label), to };
};

// "Over 240": the count rounded down to the ten below it
const achievements = Math.floor((Object.keys(ACHIEVEMENTS).length - 1) / 10) * 10;

export const PLAYER = [
  {
    id: 'flying',
    title: 'Flying',
    path: '/universe',
    brief: '/universe/fly',
  },
  {
    id: 'worlds',
    title: 'The worlds',
    path: '/universe',
    stops: [
      {
        id: 'worlds-map',
        at: 'navmap',
        wait: true, // the map's panel comes after its first frames
        title: `${WORLDS.length} worlds, each its own game`,
        text: 'Every planet is a world to land on and play, from a galaxy far, far away to Hogwarts. The nav map lists them all by name; M opens it while you fly.',
      },
      {
        id: 'worlds-first',
        title: 'Where to start',
        text: 'Three to try first: the galaxy’s twenty-four star systems, Avengers HQ as Spider-Man, and Dot Matrix, an island of games that opens at once. Each button leaves the tour.',
        actions: FIRST_WORLDS.map(go),
      },
    ],
  },
  {
    id: 'together',
    title: 'Together',
    path: '/universe',
    stops: [
      {
        id: 'together',
        at: 'online',
        wait: true, // the map's buttons come after its first frames
        title: 'Better with friends',
        text: 'Multiplayer puts you in the universe with whoever else is here, in their own ships and paint. No account: pick a name and you’re in.',
        todo: 'go-online',
      },
    ],
  },
  {
    id: 'checklist',
    title: 'The checklist',
    path: '/universe',
    stops: [
      {
        id: 'checklist',
        at: 'guide',
        title: `A checklist, and over ${achievements} achievements`,
        text: ({ touch } = {}) =>
          `The guide’s checklist lists what there is and ticks off what you’ve done; most achievements are secrets, and many unlock paint, parts or colours. ${touch ? 'Tap the ? button' : 'Try ? now'}.`,
        release: ['?'],
      },
    ],
  },
  {
    id: 'player-end',
    title: 'That’s the tour',
    path: null,
    stops: [
      {
        id: 'player-end',
        title: 'Go and play',
        text: 'Fly somewhere and land. The guide’s checklist keeps what’s left, and the hiring tour shows the work behind the site.',
        actions: [{ label: 'Take the hiring tour', tour: 'recruiter' }],
      },
    ],
  },
];
