// The duel's manifest (../define.js): its rules are ./rules.js, Hogwarts'
// duelling club's own (hogwarts/shared/duel.js), and the Hogwarts world draws it.
import { defineExpansion } from '../define';
import { init, read, step, view } from './rules';

export default defineExpansion({
  id: 'duel',
  name: 'Duel',
  blurb: 'At Hogwarts: challenge a student standing near you to a duel, first to two rounds, with every spell you carry.',
  scope: 'place',
  rate: [5, 10],
  actions: ['kit', 'ask', 'answer', 'cast', 'arrive', 'stop', 'again'],
  init,
  read,
  step,
  view,
  panel: () => import('./Panel.jsx'),
});
