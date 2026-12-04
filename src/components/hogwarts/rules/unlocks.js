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
//   titleOf(unlocked) → the title over you (the best opened), or null
//   afterDuel(record, result) → { record, earned }: a duel between players over

import { DARK, FOUND } from './grimoire';

export const UNLOCKS = [
  { id: 'nightshade', kind: 'light', name: 'Nightshade', colour: '#9d7bff', achievement: 'hp-dark', hint: 'Find a dark spell hidden at Hogwarts' },
  { id: 'ember', kind: 'light', name: 'Ember', colour: '#ff8a4a', achievement: 'hp-club-dark', hint: 'Win the duelling club with a found spell landing the last round' },
  { id: 'silvered', kind: 'finish', name: 'Silvered', colour: '#c9d3df', achievement: 'hp-spells-all', hint: 'Find all ten spells hidden at Hogwarts, the light and the dark' },
  // (duels between players)
  { id: 'dawn', kind: 'light', name: 'Dawn', colour: '#ffd9a8', achievement: 'hp-duel-clean', hint: 'Win a duel against another student without a dark spell' },
  { id: 'ironwood', kind: 'finish', name: 'Ironwood', colour: '#8a8f99', achievement: 'hp-duel-unbroken', hint: 'Win a duel against another student with your shield never broken and never hit' },
  { id: 'duellist', kind: 'title', name: 'Duellist', colour: '#e9c46a', achievement: 'hp-duel', hint: 'Win a duel against another student' },
  { id: 'champion', kind: 'title', name: 'Champion', colour: '#f2d27a', achievement: 'hp-duel-streak', hint: 'Win three duels against other students in a row' },
];

export const HP_ACHIEVEMENTS = ['hp-dark', 'hp-dark-all', 'hp-spells-all', 'hp-club-dark', 'hp-duel', 'hp-duel-streak', 'hp-duel-clean', 'hp-duel-unbroken'];
export const STREAK = 3; // duels won in a row for Champion

const BY_ID = new Map(UNLOCKS.map((u) => [u.id, u]));
export const isOpen = (id, unlocked = []) => {
  const u = BY_ID.get(id);
  return Boolean(u) && unlocked.includes(u.achievement);
};
export const unlocksOf = (unlocked = []) => UNLOCKS.map((u) => ({ ...u, open: unlocked.includes(u.achievement) }));
export const lightOf = (id) => (BY_ID.get(id)?.kind === 'light' ? BY_ID.get(id).colour : null);
export const finishOf = (id) => (BY_ID.get(id)?.kind === 'finish' ? BY_ID.get(id).colour : null);

// the title over you to the other students: the best your achievements have opened (rules/… the duel pack’s words)
export function titleOf(unlocked = []) {
  const best = [...UNLOCKS].reverse().find((u) => u.kind === 'title' && unlocked.includes(u.achievement));
  return best?.name ?? null;
}

// a duel against another student over: the record after it, and what it earned
export function afterDuel(record = {}, result = {}) {
  const n = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
  const was = { won: n(record.won), lost: n(record.lost), streak: n(record.streak), best: n(record.best) };
  const streak = result.won ? was.streak + 1 : 0;
  const next = { won: was.won + (result.won ? 1 : 0), lost: was.lost + (result.won ? 0 : 1), streak, best: Math.max(was.best, streak) };
  const earned = [];
  if (result.won) earned.push('hp-duel');
  if (result.won && streak >= STREAK) earned.push('hp-duel-streak');
  if (result.won && !result.dark) earned.push('hp-duel-clean');
  if (result.won && result.unbroken) earned.push('hp-duel-unbroken');
  return { record: next, earned };
}

export function firstFinds(found = []) {
  const out = [];
  if (found.some((id) => DARK.includes(id))) out.push('hp-dark');
  if (DARK.every((id) => found.includes(id))) out.push('hp-dark-all');
  if (FOUND.every((s) => found.includes(s.id))) out.push('hp-spells-all');
  return out;
}
