// What your house changes in how you play (docs/superpowers/specs/
// 2026-12-03-hogwarts-houses-design.md, PR 2): one modest trait each,
// different in kind, felt within ten minutes, never a door shut on anyone.
// Gryffindor’s nerve: knocked down, you are up again in about half the
// time (a stun in a duel, the Willow, a Bludger, the trick step).
// Slytherin’s ambition: an unkind cast (a spell at a person, a jinx) costs
// the house half the points. Ravenclaw’s wit: a hint after a wrong answer
// to a riddle, and hidden things glint from further off. Hufflepuff’s
// plenty: more turns up when you look (a card, a sweet, a find), and the
// kitchens know you. The one table every system reads (the duels lane takes
// its duel side from here). Pure.
//
//   TRAITS: { [house]: { id, name, line, recover, darkCost, hints, glint, finds, kitchens } }
//   NONE: the neutral record (no house, or one unknown)
//   traitOf(house) → the house’s record over NONE
//   recoverTime(house, s) → seconds down after a knock-down
//   castCost(house, spell, cost) → points an unkind cast costs (a spell with `kind` 'bolt' or marked `dark`)
//   hintFor(house, riddle, wrongs) → a hint line after the first wrong answer, or null
//   glintAt(house) → metres a hidden thing glints from (0: it doesn’t)
//   findChance(house, p) → the chance of a find, at most 1
//   HEADS: { [house]: { name, won, lost } } a word from your head of house on points

import { HOUSE_IDS, HOUSES, PASSWORDS } from './sorting';

export const NONE = { id: null, name: null, line: null, recover: 1, darkCost: 1, hints: false, glint: 0, finds: 1, kitchens: false };

export const TRAITS = {
  gryffindor: { id: 'nerve', name: 'Nerve', line: 'Knocked down, you’re up again in half the time.', recover: 0.55 },
  slytherin: { id: 'ambition', name: 'Ambition', line: 'An unkind spell costs the house half the points.', darkCost: 0.5 },
  ravenclaw: { id: 'wit', name: 'Wit', line: 'A hint after a wrong answer, and hidden things glint from further off.', hints: true, glint: 6 },
  hufflepuff: { id: 'plenty', name: 'Plenty', line: 'More turns up when you look, and the kitchens know you.', finds: 1.5, kitchens: true },
};

export const traitOf = (house) => ({ ...NONE, ...(TRAITS[house] ?? {}) });

export const recoverTime = (house, s) => s * traitOf(house).recover;

const unkind = (spell) => Boolean(spell && (spell.dark || spell.kind === 'bolt'));
export const castCost = (house, spell, cost) => (unkind(spell) ? Math.round(cost * traitOf(house).darkCost) : cost);

export function hintFor(house, riddle, wrongs) {
  if (!traitOf(house).hints || !riddle || wrongs < 1) return null;
  const word = String(riddle.answers?.[0] ?? '');
  if (!word) return null;
  return `It begins with “${word[0].toUpperCase()}”, and it has ${word.length} letters.`;
}

export const glintAt = (house) => traitOf(house).glint;

export const findChance = (house, p) => Math.min(1, p * traitOf(house).finds);

export const HEADS = {
  gryffindor: { name: 'Professor McGonagall', won: 'Well done. Don’t let it go to your head.', lost: 'I expected better of you, and I shall go on expecting it.' },
  slytherin: { name: 'Professor Snape', won: 'Adequate.', lost: 'Points lost to the house. Do try to be less obvious next time.' },
  ravenclaw: { name: 'Professor Flitwick', won: 'Oh, splendid. Splendid.', lost: 'Never mind. Think it through and try again.' },
  hufflepuff: { name: 'Professor Sprout', won: 'Lovely work. That’s the house all over.', lost: 'Never mind, dear. We all drop a pot now and then.' },
};

// Belonging: your own common room opens to your own word; another house’s can be got into by play. A word for
// each house each week (the same for everyone: it is overheard, not given), pinned on another house’s board as
// gossip one week in four, so a borrowed password is a thing you find, not a thing you’re owed.
//   wordFor(house, week) → that house’s password that week (a Gryffindor or Slytherin door takes it, or your own)
//   overheard(house, week) → { house, word } another house’s word your board has heard this week
//   noticesFor(house, week) → your board’s house-only notices this week: [{ title, text }]
//   opens(door, { house, password, week }, said) → whether what was said opens that house’s door for you

export function wordFor(house, week = 1) {
  const i = HOUSE_IDS.indexOf(house);
  if (i < 0) return null;
  return PASSWORDS[(i * 3 + Math.max(1, week) * 5) % PASSWORDS.length];
}

export function overheard(house, week = 1) {
  const others = HOUSE_IDS.filter((h) => h !== house && (h === 'gryffindor' || h === 'slytherin'));
  const other = others[Math.max(1, week) % others.length];
  return { house: other, word: wordFor(other, week) };
}

const QUESTS = {
  gryffindor: { title: 'House notice', text: 'Whoever keeps propping the portrait open with a chair: the Fat Lady has noticed. Prefects.' },
  slytherin: { title: 'House notice', text: 'The squid is not to be fed. It is not hungry, it is curious, and so are you. Prefects.' },
  ravenclaw: { title: 'House notice', text: 'The telescope is for looking through, not for borrowing. Return the eyepiece. Prefects.' },
  hufflepuff: { title: 'House notice', text: 'Plants want watering every week. The rota is by the dresser. So is the shortbread. Prefects.' },
};

export function noticesFor(house, week = 1) {
  if (!QUESTS[house]) return [];
  const heard = overheard(house, week);
  return [QUESTS[house], { title: 'Overheard', text: `On the stairs, two ${HOUSES[heard.house].name}s arguing about the new password. One of them said ${heard.word}, loudly.` }];
}

const said = (s) => String(s ?? '').trim().toLowerCase();
export function opens(door, { house = null, password = null, week = 1 } = {}, words) {
  const w = said(words);
  if (!w) return false;
  if (door === house && password && w === said(password)) return true;
  return w === said(wordFor(door, week));
}
