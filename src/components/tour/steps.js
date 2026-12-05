// What the tour says at each stop (components/tour/Tour.jsx). `at` names the
// thing it lights, marked in the page with data-tour="name"; a stop without
// one is a card in the middle. A stop whose thing isn't on this screen is
// left out (lib/tour's resolveSteps): on a phone the nav's links and search
// are in the menu, so the menu's stop shows instead. `text` is a
// string, or a function of { key } (⌘K or Ctrl K, whichever this device uses).
//
// The audience tours (the hiring tour, `recruiter`; the player's; and the
// whole tour, the two folded together) are chapters, not stops:
// chapters/*.js, and shared.js says how they fit.

import { compose } from '../../lib/tour';
import { END } from './chapters/shared';
import { RECRUITER } from './chapters/recruiter';
import { PLAYER } from './chapters/player';

const search = {
  id: 'search',
  at: 'search',
  title: 'Go anywhere',
  release: ['palette'], // an audience tour lets the palette's shortcut through here, to try it
  text: ({ key }) => `${key} searches every page, project, world and shortcut. Type a few letters and press Enter.`,
};
const menu = {
  id: 'menu',
  at: 'menu',
  title: 'The menu',
  text: 'Every page, search, the site’s colours and Start over are in here.',
};
// the card each view's tour ends on: the guide (which a stop of its own
// used to say), and where to take the tour again
const done = (where) => ({
  id: 'done',
  title: 'That’s the tour',
  text: ({ key }) => `${where} Stuck? Press ? for the guide; its “The site” tab has this tour again, and so does ${key}.`,
});

// The view's own tour, "A quick look round": under a minute as it says (it
// said so at ten or eleven stops, and wasn't), four things lit at most and a
// card either side. The colours, the terminal, the résumé's button and the
// nav map are in the guide and the palette, and a visitor finds them
// without being walked to each
// (docs/decisions/2026-12-03-the-tours-are-two-to-four-minutes.md).
export const TOURS = {
  universe: [
    {
      id: 'hello',
      title: 'A quick look round',
      text: 'My whole site is laid out as a universe. Here’s how to get about, in under a minute. Esc ends it.',
    },
    {
      id: 'panel',
      at: 'panel',
      title: 'Where you are',
      text: 'This panel says where you are. Pick a place on it, or click one on the map, and the camera takes you there.',
    },
    {
      id: 'ships',
      at: 'ships',
      title: 'Pick a ship',
      text: 'Or fly there yourself. The stations round the sun are my pages; the planets further out are worlds I love.',
    },
    {
      id: 'view',
      at: 'view',
      title: 'Universe or classic site',
      text: 'Rather read than fly? The classic site is the same site, as pages. The switch is at the top of every page.',
    },
    search,
    menu,
    done('Fly somewhere: a station is a page, a planet is a world.'),
  ],
  classic: [
    {
      id: 'hello',
      title: 'A quick look round',
      text: 'Here’s how to get about my site, in under a minute. Esc ends it.',
    },
    {
      id: 'pages',
      at: 'pages',
      title: 'The pages',
      text: 'Experience, projects, travel and contact run on as one long page: reach the end of one and the next begins.',
    },
    {
      id: 'view',
      at: 'view',
      title: 'Classic site or universe',
      text: 'The same site, laid out as a universe you fly a ship through. The switch is at the top of every page.',
    },
    search,
    menu,
    done('Scroll on, or open a page from the top.'),
  ],
  recruiter: RECRUITER,
  player: PLAYER,
};
// the whole tour: the hiring tour's chapters to Under the hood, the
// player's from the worlds to the checklist (its Flying left out: the map
// shows those basics itself the first time a ship takes off), and one end
TOURS.mixed = compose(TOURS, [['recruiter', 'home', 'hood'], ['player', 'worlds', 'checklist'], END]);

// TourHost reads the shell's stops and each audience's hello from here
export { HELLO, SHELL_STOPS } from './chapters/shared';

export const textOf = (step, ctx) => (typeof step.text === 'function' ? step.text(ctx) : step.text);
