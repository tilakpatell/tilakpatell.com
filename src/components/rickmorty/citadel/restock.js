// Morty Mart's restock (the R6 design's "Mortytown's doors"): the stockroom
// door's open, and the crates are coming through it faster than anyone's
// shelving them. Each crate holds one good; put it on that good's shelf
// before the clock runs out. A wrong shelf costs time and the crate stays
// where it is; a run of right ones in a row gives a little time back. All
// shelved in time and the shop's stocked. Seeded, so each visit brings
// other crates. Pure, tested: ./MortyShops.jsx draws it.
//
//   GOODS                          the four goods, { id, name, tint }
//   RESTOCK                        crates, room a shelf, seconds, and the costs
//   newRestock(seed) → { queue: [good id…], shelves: { [good]: n }, left, t, streak, state }
//   stepRestock(r, dt)             → events: out
//   shelve(r, shelf)               → events: shelved, wrong, run, won

// (the shop's own lines: nothing the show stocks)
export const GOODS = [
  { id: 'crisps', name: 'Rattle Crisps', tint: '#f2c94c' },
  { id: 'pears', name: 'Tinned Pears', tint: '#7fc77a' },
  { id: 'fizz', name: 'Fizz Drops', tint: '#ff7ab6' },
  { id: 'socks', name: 'Sock Packs', tint: '#63b5d9' },
];

// crates a shift; room on a shelf; seconds on the clock; seconds a wrong
// shelf costs; right ones in a row for a bonus, and the seconds it gives
export const RESTOCK = { crates: 16, room: 6, time: 28, wrong: 3, run: 5, gain: 2 };

function rng(seed) {
  let a = Math.abs(Math.floor(seed)) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The crates: each good at least twice and no more than its shelf holds,
// in a shuffled order.
export function newRestock(seed = 1) {
  const r = rng(seed);
  const queue = GOODS.flatMap((g) => [g.id, g.id]);
  while (queue.length < RESTOCK.crates) {
    const g = GOODS[Math.floor(r() * GOODS.length)].id;
    if (queue.filter((q) => q === g).length < RESTOCK.room) queue.push(g);
  }
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  return { queue, shelves: Object.fromEntries(GOODS.map((g) => [g.id, 0])), left: RESTOCK.time, t: 0, streak: 0, state: 'on' };
}

export function stepRestock(r, dt) {
  if (r.state !== 'on' || !(dt > 0)) return [];
  r.t += dt;
  r.left -= dt;
  if (r.left > 0) return [];
  r.left = 0;
  r.state = 'out';
  return [{ type: 'out' }];
}

export function shelve(r, shelf) {
  if (r.state !== 'on' || !r.queue.length) return [];
  const good = r.queue[0];
  if (shelf !== good) {
    r.left = Math.max(0, r.left - RESTOCK.wrong);
    r.streak = 0;
    return [{ type: 'wrong', good, shelf }];
  }
  r.queue.shift();
  r.shelves[good] += 1;
  r.streak += 1;
  const ev = [{ type: 'shelved', good }];
  if (r.streak % RESTOCK.run === 0) {
    r.left += RESTOCK.gain;
    ev.push({ type: 'run', gain: RESTOCK.gain });
  }
  if (!r.queue.length) {
    r.state = 'won';
    ev.push({ type: 'won', t: r.t });
  }
  return ev;
}
