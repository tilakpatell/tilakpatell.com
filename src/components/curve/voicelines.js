// What Rick and Morty say aloud in the Central Finite Curve (./lines.js), for
// scripts/voices to make in their own voices (src/pages/Curve.jsx says each
// through lib/voiced.js’s sayVoiced as the HUD toast appears).
import { LINES } from './lines';

export const VOICELINES = Object.freeze(
  Object.values(LINES).flatMap((rows) => rows.map(([who, text]) => ({ who, text }))),
);
