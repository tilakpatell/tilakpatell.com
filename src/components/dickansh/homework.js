// The homework on the net centre's computer: the films its owner has
// somehow never seen and the snacks he has never eaten, each to be ticked
// off once it is done. The ticks are kept on the machine that made them
// (the key below); the window is ./Homework.jsx.

export const LISTS = [
  {
    id: 'films',
    name: 'Films not seen',
    about: 'Dhurandhar five times, though. And an hour of analysis after each.',
    items: ['Shrek', 'Up', 'WALL·E', 'The Lion King', 'Aladdin', 'Tarzan', 'Ratatouille', 'Kung Fu Panda', 'How to Train Your Dragon', 'Madagascar', 'Megamind', 'Puss in Boots', 'Bee Movie', 'Over the Hedge', 'Surf’s Up', 'Chicken Little', 'Meet the Robinsons', 'The Princess and the Frog', '101 Dalmatians', 'Stuart Little', 'G-Force', 'Rise of the Guardians', 'Monsters vs. Aliens', 'Horton Hears a Who!', 'The Lorax', 'The Grinch', 'Free Birds', 'Paddington', 'Home Alone', 'The Karate Kid', 'The Chronicles of Narnia', 'Pirates of the Caribbean', 'Transformers', 'Iron Man', 'Iron Man 2', 'Inception', 'Interstellar'],
  },
  {
    id: 'snacks',
    name: 'Snacks not eaten',
    about: 'A peanut butter and jelly was a discovery: “this works well together”.',
    items: ['Fruit snacks', 'Fruit by the Foot', 'String cheese', 'Babybel', 'The Laughing Cow', 'Go-Gurt', 'Danimals', 'Capri-Sun, any flavour', 'Pirate’s Booty', 'Funyuns', 'Bomb Pop', 'Airheads', 'Nerds', 'Laffy Taffy', 'Mike and Ike', 'Fun Dip', 'Celery, carrots and ranch'],
  },
];

export const KEY = 'tp-dickansh-homework';
const ALL = new Set(LISTS.flatMap((l) => l.items.map((i) => `${l.id}:${i}`)));
export const mark = (list, item) => `${list}:${item}`;

// what was kept, as the ticks it holds: nothing it does not know
export function read(text) {
  try {
    const got = JSON.parse(text ?? '[]');
    return Array.isArray(got) ? got.filter((m) => ALL.has(m)) : [];
  } catch {
    return [];
  }
}

// one tick put on or taken off
export const tick = (done, m) => (!ALL.has(m) ? done : done.includes(m) ? done.filter((d) => d !== m) : [...done, m]);

// how far through a list
export function tally(done, list) {
  const of = list.items.length;
  const n = list.items.filter((i) => done.includes(mark(list.id, i))).length;
  return { n, of, all: n === of };
}

// what the machine says of it
export function verdict(done) {
  const of = ALL.size;
  const n = done.filter((m) => ALL.has(m)).length;
  if (!n) return 'Nothing done. As expected.';
  if (n === of) return 'All of it. A childhood, at last.';
  return n < of / 2 ? `${n} of ${of}. A start.` : `${n} of ${of}. Nearly a childhood.`;
}
