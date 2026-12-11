import { defineExpansion } from '../define';
import { init, read, step, view } from './rules';

export default defineExpansion({
  id: 'grid',
  name: 'Noughts and crosses',
  blurb: 'Challenge a pilot here. Take turns placing X and O to get three in a row.',
  scope: 'place',
  rate: [2, 4],
  actions: ['challenge', 'accept', 'leave', 'mark'],
  init, read, step, view,
  panel: () => import('./Panel.jsx'),
});
