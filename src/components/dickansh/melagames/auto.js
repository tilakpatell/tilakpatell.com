// Auto bargaining (ఆటో బేరం): the auto at the mela's stand will take you
// anywhere, at a price that has nothing to do with the meter. Talk him
// down before his patience goes: say you're local, offer less, walk away
// (once, he calls you back), and, when he's been softened both ways, ask
// for the meter again. Pure, tested (./auto.test.js); ./Auto.jsx draws it.
// The places and the fares are invented.
//
// start(seed) → { to, metre, ask, first, patience, local, called, over, paid, line }
//   metre: what the meter would say (₹); ask: what he wants now; over: null,
//   'deal' or 'gone'; line: what he's just said
// ACTS: [{ id, says }] what you can say: 'meter', 'less', 'local', 'walk', 'pay'
// act(state, id) → the state after you've said it
// verdict(state) → { stars: 0..3, name } once it's over

import { seeded } from './seeded';

const PLACES = [
  ['The railway station', 6],
  ['The picture hall', 3],
  ['The temple', 4],
  ['The bus stand', 5],
  ['The tiffin centre', 2],
  ['The engineering college', 9],
];
const NO_METER = ['Meter not working, saar.', 'Meter is there, saar. It is for show only.', 'By meter I will lose, saar. Coming back empty.'];
const LESS = ['Petrol rate you have seen, saar?', 'Traffic is full that side.', 'Night charge, saar.'];
const ten = (n) => Math.round(n / 10) * 10;
const rupees = (n) => `₹${n}`;

export const ACTS = [
  { id: 'meter', says: 'Go by the meter' },
  { id: 'less', says: 'Offer less' },
  { id: 'local', says: 'Say you’re local' },
  { id: 'walk', says: 'Walk away' },
  { id: 'pay', says: 'Fine, let’s go' },
];

export function start(seed = 1) {
  const r = seeded(seed);
  const [to, km] = PLACES[Math.floor(r() * PLACES.length)];
  const metre = 30 + km * 15;
  const ask = ten(metre * (2.2 + r() * 0.6));
  return { to, metre, ask, first: ask, patience: 3, local: false, called: false, over: null, paid: null, said: 0, line: `${to}? ${rupees(ask)}, saar.` };
}

// what he'll come down to: part of the way to the meter, never under a little over it
const down = (s, part) => Math.max(ten(s.metre * 1.1), ten(s.ask - (s.ask - s.metre) * part));
const gone = (s, line) => ({ ...s, over: 'gone', line });
// something that tries his patience: said to a man with none left, he drives off
const tried = (s, next) => (s.patience <= 0 ? gone(s, 'Find another auto, saar.') : { ...next, patience: s.patience - 1, said: s.said + 1 });

export function act(s, id) {
  if (s.over) return s;
  if (id === 'pay') return { ...s, over: 'deal', paid: s.ask, line: 'Sit, saar. Two minutes.' };
  if (id === 'meter') {
    if (s.local && s.called && s.patience > 0) return { ...s, over: 'deal', paid: s.metre, line: 'Okay, okay. Meter. Sit.' };
    return tried(s, { ...s, line: NO_METER[s.said % NO_METER.length] });
  }
  if (id === 'less') {
    const ask = down(s, 0.4);
    return tried(s, { ...s, ask, line: `${LESS[s.said % LESS.length]} ${rupees(ask)}. Last.` });
  }
  if (id === 'local') {
    if (s.local) return tried(s, { ...s, line: 'You said, saar. I heard.' });
    const ask = down(s, 0.3);
    return { ...s, local: true, ask, line: `Local? You should have told. ${rupees(ask)}.` };
  }
  if (id === 'walk') {
    if (s.called) return gone(s, 'He lets you walk. There is no other auto.');
    const ask = down(s, 0.5);
    return { ...s, called: true, ask, line: `Saar, saar! Come, come. ${rupees(ask)}.` };
  }
  return s;
}

export function verdict(s) {
  if (s.over === 'gone') return { stars: 0, name: 'Walking it' };
  if (s.over !== 'deal') return null;
  const k = s.paid / s.metre;
  if (k <= 1) return { stars: 3, name: 'By the meter' };
  if (k <= 1.3) return { stars: 2, name: 'Local rate' };
  if (k <= 1.7) return { stars: 1, name: 'Fair enough' };
  return { stars: 0, name: 'Tourist rate' };
}
