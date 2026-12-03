// The ready check's manifest (../define.js): its rules are ./rules.js.
import { defineExpansion } from '../define';
import { init, read, step, view } from './rules';

export default defineExpansion({
  id: 'ready',
  name: 'Ready check and votes',
  blurb: 'The leader asks the party whether it’s ready, or puts where to go next to a vote.',
  scope: 'party',
  rate: [1, 4],
  actions: ['ask', 'answer', 'dismiss'],
  init,
  read,
  step,
  view,
  panel: () => import('./Panel.jsx'),
});
