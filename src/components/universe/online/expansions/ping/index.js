// The pings' manifest (../define.js): their rules are ./rules.js.
import { defineExpansion } from '../define';
import { init, read, step, view } from './rules';

export default defineExpansion({
  id: 'ping',
  name: 'Pings',
  blurb: 'A set call to your allies and your party, with where you are and a way to you.',
  scope: 'mates',
  rate: [0.5, 2],
  actions: ['ping', 'dismiss'],
  init,
  read,
  step,
  view,
  panel: () => import('./Panel.jsx'),
});
