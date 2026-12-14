// The crew’s manifest (../define.js): two to a ship, one flying and one on the
// guns; its rules are ./rules.js, and the universe scene rides it (universe/ride/).
import { defineExpansion } from '../define';
import { init, read, step, view } from './rules';

export default defineExpansion({
  id: 'crew',
  name: 'Crew a ship',
  blurb: 'Two to a ship on the universe map: one of you flies, the other takes the guns, as the crew’s pair.',
  scope: 'mates',
  rate: [5, 10],
  actions: ['kit', 'offer', 'ask', 'answer', 'aim', 'swap', 'leave'], // (every act the rules take: a word left out here the link turns away)
  init,
  read,
  step,
  view,
  panel: () => import('./Panel.jsx'),
});
