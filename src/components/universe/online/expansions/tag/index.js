// Tag's manifest (../define.js): its rules are ./rules.js.
import { defineExpansion } from '../define';
import { init, read, step, view } from './rules';

export default defineExpansion({
  id: 'tag',
  name: 'Tag',
  blurb: 'In any world you walk with someone else in it: one of you is it, and gets close to pass it on.',
  scope: 'place',
  rate: [2, 4],
  actions: ['start', 'stop'],
  init,
  read,
  step,
  view,
  panel: () => import('./Panel.jsx'),
});
