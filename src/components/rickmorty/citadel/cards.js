// The back table at The Creepy Morty (the R6 design's "Mortytown's doors"):
// a card game of our own, played for the house's chips. One card shows;
// stake one, two or three chips and call whether the next is higher or
// lower. Right, and the stake's yours; wrong, or the same number (the
// house keeps a tie), and it's the house's. A card turned in the colour of
// the one showing pays a right call double. Start with ten chips: reach
// thirty within twelve hands and you've cleared the table; lose them all,
// or play the twelfth short of it, and the house closes the table. (Staking
// one chip at a time all but never gets there: the stakes are the game.)
// The deck's thirty cards, one to ten in three colours, shuffled by the
// seed, and shuffled again when it runs out. Pure, tested: ./MortyShops.jsx
// draws it.
//
//   CARDS                          the deck, the chips, the stakes
//   newTable(seed) → { card, deck, chips, rounds, state, seed }
//   call(table, 'higher' | 'lower', stake) → events: right, wrong, tie, won, broke, closed

export const CARDS = { deck: 30, colours: ['red', 'blue', 'gold'], start: 10, target: 30, hands: 12, stakes: [1, 2, 3] };

function rng(seed) {
  let a = Math.abs(Math.floor(seed)) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(seed) {
  const r = rng(seed);
  const deck = CARDS.colours.flatMap((colour) => Array.from({ length: 10 }, (_, i) => ({ n: i + 1, colour })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function newTable(seed = 1) {
  const deck = shuffled(seed);
  const card = deck.shift();
  return { card, deck, chips: CARDS.start, rounds: 0, state: 'on', seed };
}

export function call(t, way, stake) {
  if (t.state !== 'on' || (way !== 'higher' && way !== 'lower') || !CARDS.stakes.includes(stake) || stake > t.chips) return [];
  if (!t.deck.length) t.deck = shuffled((t.seed = t.seed + 1));
  const next = t.deck.shift();
  const was = t.card;
  t.card = next;
  t.rounds += 1;
  const ev = [];
  if (next.n === was.n) {
    t.chips -= stake;
    ev.push({ type: 'tie', card: next, lost: stake });
  } else if ((next.n > was.n) === (way === 'higher')) {
    const pair = next.colour === was.colour;
    const won = pair ? stake * 2 : stake;
    t.chips += won;
    ev.push(pair ? { type: 'right', card: next, won, pair: true } : { type: 'right', card: next, won });
  } else {
    t.chips -= stake;
    ev.push({ type: 'wrong', card: next, lost: stake });
  }
  if (t.chips >= CARDS.target) {
    t.state = 'won';
    ev.push({ type: 'won', rounds: t.rounds });
  } else if (t.chips <= 0) {
    t.state = 'broke';
    ev.push({ type: 'broke' });
  } else if (t.rounds >= CARDS.hands) {
    t.state = 'closed';
    ev.push({ type: 'closed' });
  }
  return ev;
}
