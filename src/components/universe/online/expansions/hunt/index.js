// The scavenger hunt's manifest (../define.js): its rules are ./rules.js.
import { defineExpansion } from '../define';
import { init, read, step, view } from './rules';

export default defineExpansion({
  id: 'hunt',
  name: 'Scavenger hunt',
  blurb: 'The leader starts a list of places round the site, and the party races to visit them all.',
  scope: 'party',
  rate: [1, 4],
  actions: ['start', 'stop', 'seen'],
  init,
  read,
  step,
  view,
  panel: () => import('./Panel.jsx'),
});
