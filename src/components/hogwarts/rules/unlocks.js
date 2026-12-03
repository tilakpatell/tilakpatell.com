// What Hogwarts’ achievements open (docs/superpowers/specs/2026-12-03-
// hogwarts-spellbook-and-duels-design.md §1): the wand’s light (Lumos and
// its tip), the wand’s finish and, with duels between players, a title over
// you. Each is opened by one of the site’s achievements (src/components/
// Achievements.jsx, `hp-` ids, fired through tell('achievement')) and says
// how to earn it while it’s locked. The ship paint the spells earn is the
// universe’s, in universe/paint.js, as every world’s is. Pure.
//
//   UNLOCKS: [{ id, kind: 'light' | 'finish' | 'title', name, colour, achievement, hint }]
//   HP_ACHIEVEMENTS: the ids this world fires
//   unlocksOf(unlocked) → UNLOCKS, each with `open`
//   isOpen(id, unlocked), lightOf(id) → its colour or null, finishOf(id) → its colour or null
//   firstFinds(found) → the achievements a list of found spells has earned

import { DARK, FOUND } from './grimoire';

export const UNLOCKS = [
  { id: 'nightshade', kind: 'light', name: 'Nightshade', colour: '#9d7bff', achievement: 'hp-dark', hint: 'Find a dark spell hidden at Hogwarts' },
  { id: 'ember', kind: 'light', name: 'Ember', colour: '#ff8a4a', achievement: 'hp-club-dark', hint: 'Win the duelling club with a found spell landing the last round' },
  { id: 'silvered', kind: 'finish', name: 'Silvered', colour: '#c9d3df', achievement: 'hp-spells-all', hint: 'Find all ten spells hidden at Hogwarts, the light and the dark' },
];

export const HP_ACHIEVEMENTS = ['hp-dark', 'hp-dark-all', 'hp-spells-all', 'hp-club-dark'];

const BY_ID = new Map(UNLOCKS.map((u) => [u.id, u]));
export const isOpen = (id, unlocked = []) => {
  const u = BY_ID.get(id);
  return Boolean(u) && unlocked.includes(u.achievement);
};
export const unlocksOf = (unlocked = []) => UNLOCKS.map((u) => ({ ...u, open: unlocked.includes(u.achievement) }));
export const lightOf = (id) => (BY_ID.get(id)?.kind === 'light' ? BY_ID.get(id).colour : null);
export const finishOf = (id) => (BY_ID.get(id)?.kind === 'finish' ? BY_ID.get(id).colour : null);

export function firstFinds(found = []) {
  const out = [];
  if (found.some((id) => DARK.includes(id))) out.push('hp-dark');
  if (DARK.every((id) => found.includes(id))) out.push('hp-dark-all');
  if (FOUND.every((s) => found.includes(s.id))) out.push('hp-spells-all');
  return out;
}
