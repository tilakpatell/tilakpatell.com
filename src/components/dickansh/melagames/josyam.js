// Chilaka josyam (చిలక జోస్యం): the parrot astrologer on his mat inside
// the mela's arch. The parrot walks out of its cage, looks the cards over
// and pulls one; the card says what's coming. The same three cards are on
// the mat all day (the day is the shuffle's seed), so everyone who asks
// today is told the same. Pure, tested (./josyam.test.js); ./Josyam.jsx
// draws it. The fortunes are the site's own, in fun.
//
// CARDS: [{ title, line }]; LUCKY: the tiffin that goes with a card
// dayOf(date) → the day as a number (the shuffle's seed)
// spread(day) → the three cards laid out today (indexes into CARDS)
// read(day, slot) → { card, title, line, lucky, number } for the slot (0..2) picked

import { seeded } from './seeded';

export const CARDS = [
  { title: 'The package', line: 'An uncle will ask your package before he asks your name.' },
  { title: 'The cousin abroad', line: 'Somebody’s son in the US will come up at dinner. Twice.' },
  { title: 'The second helping', line: 'You will be told you have become thin, and fed until you have not.' },
  { title: 'The marks', line: 'A relative you have never met will know your marks from tenth class.' },
  { title: 'The cure', line: 'Curd rice will fix it. Whatever it is.' },
  { title: 'The auto', line: 'An auto will go anywhere tonight except where you are going.' },
  { title: 'The photo', line: 'Your photo has already been sent to somebody’s aunt.' },
  { title: 'Five minutes', line: 'You will say five minutes. It will be forty-five.' },
  { title: 'The function', line: 'A cousin’s wedding will have more guests than the town has people.' },
  { title: 'The passion', line: 'Engineering first. After that you may follow your passion.' },
  { title: 'The tumbler', line: 'A steel tumbler with a name engraved on it will find its way home.' },
  { title: 'Four o’clock', line: 'Filter coffee at four. The stars do not bargain.' },
  { title: 'The goodbye', line: 'You will leave the function at ten. You will be saying goodbye until midnight.' },
  { title: 'First day, first show', line: 'The tickets are with a friend of a friend. Do not ask which.' },
  { title: 'The pickle', line: 'A jar of pickle from home will get through customs. Nobody will know how.' },
  { title: 'Only one idli?', line: 'Somebody will ask it. Take the second.' },
  { title: 'The neighbour', line: 'The neighbour’s child has done better. You will hear by evening.' },
  { title: 'The towel', line: 'Carry a towel. The day will ask for one.' },
];
export const LUCKY = ['Pesarattu', 'Ghee podi idli', 'Mysore bonda', 'Upma (no complaints)', 'Masala dosa', 'Punugulu', 'Curd rice', 'Lemon rice', 'Medu vada'];

export const dayOf = (date = new Date()) => date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();

export function spread(day) {
  const r = seeded(day);
  const deck = CARDS.map((_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.slice(0, 3);
}

export function read(day, slot) {
  const card = spread(day)[Math.max(0, Math.min(2, slot))];
  return { card, ...CARDS[card], lucky: LUCKY[(day + card) % LUCKY.length], number: 1 + ((day + card * 7) % 9) };
}
