// The mela's games, as a list: what each is called (Telugu over English, as
// the fair's boards say it), what it asks of you in a line, where its stand
// is (./melaplan.js's), and the best anyone on this device has done at it.
// Pure, tested (./games.test.js); ./MelaGames.jsx shows them, ./stands.js
// draws the stands.
//
// GAMES: [{ id, te, name, line, score }] (`score`: what its best is counted in)
// REACH: metres from a stand at which its game is offered
// nearest(x, z) → the game whose stand you're at, or null
// BEST: the key the bests are kept under; better(bests, id, value) → the
//   bests with that one in, if it beats what was there (else the same object)
// played(bests) → how many of the games have been played through
// say(game, value) → the best as words ("3.2 m", "5 pots", "by 12", "★★")

import { MELA } from '../melaplan';

export const GAMES = [
  { id: 'coffee', te: 'మీటర్ కాఫీ', name: 'Metre coffee', line: 'Pull the pour out long. Let go before it’s on the floor.', score: 'm' },
  { id: 'utti', te: 'ఉట్టి కొట్టు', name: 'Break the pot', line: 'The pot swings and they haul it up. Time the stick.', score: 'pots' },
  { id: 'guntalu', te: 'వామన గుంటలు', name: 'Vamana guntalu', line: 'Fourteen pits, seventy tamarind seeds, one stall keeper to beat.', score: 'lead' },
  { id: 'auto', te: 'ఆటో బేరం', name: 'Auto bargaining', line: 'Meter not working, saar. Talk him down before he drives off.', score: 'stars' },
  { id: 'josyam', te: 'చిలక జోస్యం', name: 'The parrot astrologer', line: 'The parrot pulls a card. The card knows your week.', score: 'cards' },
];

export const REACH = 5.5;
export const BEST = 'tp-dickansh-mela-games';

export function nearest(x, z) {
  let best = null;
  for (const at of MELA.games) {
    const d = Math.hypot(x - at.x, z - at.z);
    if (d <= REACH + at.r && (!best || d < best.d)) best = { id: at.id, d };
  }
  return best ? GAMES.find((g) => g.id === best.id) : null;
}

export function better(bests, id, value) {
  const had = bests?.[id];
  if (typeof value !== 'number' || Number.isNaN(value) || (typeof had === 'number' && had >= value)) return bests ?? {};
  return { ...bests, [id]: value };
}

export const played = (bests) => GAMES.filter((g) => typeof bests?.[g.id] === 'number').length;

export function say(game, value) {
  if (typeof value !== 'number') return null;
  if (game.score === 'm') return `${value.toFixed(1)} m`;
  if (game.score === 'pots') return `${value} ${value === 1 ? 'pot' : 'pots'}`;
  if (game.score === 'lead') return value > 0 ? `Won by ${value}` : value === 0 ? 'Level' : `Lost by ${-value}`;
  if (game.score === 'stars') return value > 0 ? '★'.repeat(value) : 'No stars';
  return `${value} ${value === 1 ? 'card' : 'cards'} read`;
}
