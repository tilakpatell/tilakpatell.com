// What Jack and Mr Gibbs say aloud on the Caribbean page with no recording
// of their own, for the voices (scripts/voices): the lines in ./lines.js, as
// the page shows them (Gibbs's, as his poster's button goes round them), and
// Jack's callbacks in Dead Man's Tide once a boss has gone down before.
import { GIBBS, JAR, JAR_HEART, SUNK_BOSS, SUNK_LINE, nextGibbs } from './lines';
import { VOICED as SUNK_AGAIN } from './tide/remember';

export const VOICELINES = [
  ...[...SUNK_LINE, ...Object.values(SUNK_BOSS), JAR[JAR_HEART]].map((text) => ({ who: 'jack', text })),
  ...[...new Set(GIBBS.map((_, i) => nextGibbs(i)))].map((i) => ({ who: 'gibbs', text: GIBBS[i] })),
  // Jack as a boss goes down a second time (the living cast: ./tide/remember.js)
  ...SUNK_AGAIN,
];
