// Divination, the tea leaves (the staff’s design, part three): the lesson at
// a little table in Professor Trelawney’s room. Your cup, turned over and
// back, has three clumps of leaves in it: one at the rim (what is soon), one
// on the side (what is coming), one at the bottom (what is far off). For each
// you say what shape you see, of three offered (1, 2 or 3, or a click); the
// true shape is in the cup, drawn there, and the other two are what an
// excited imagination might add. A shape read right is written in your book;
// she reads doom into all of them regardless. Two of three read right, ten
// points. The cup is the same cup every time for the same seed. Pure.
//
//   SHAPES: { id: { name, meaning, doom } }   DIVINATION: { reads, pass, points }
//   newReading(seed) → { cup: [shape id ×3], at: 0, right: 0, said: [], done }
//   choicesOf(r) → [{ n, id, text }] the three offered for the clump at `at` (null when done)
//   choose(r, n) → { reading, right: bool, says, points }
//   readingBot(r) → n (the right one)

export const SHAPES = {
  sun: { name: 'A sun', meaning: 'great happiness', doom: 'Happiness. Before a fall, almost always.' },
  bird: { name: 'A bird', meaning: 'news on the way', doom: 'News. Not good news. Birds rarely bring it.' },
  wheel: { name: 'A wheel', meaning: 'change, going round', doom: 'A wheel: things turning. Possibly over.' },
  key: { name: 'A key', meaning: 'something opened', doom: 'A key. Something will be unlocked that ought to have stayed shut.' },
  ship: { name: 'A ship', meaning: 'a journey', doom: 'A journey. One should always say goodbye properly before a journey.' },
  tree: { name: 'A tree', meaning: 'growth, slow and sure', doom: 'A tree. Trees fall, my dear. Eventually.' },
  moon: { name: 'A crescent moon', meaning: 'a secret', doom: 'The moon. Someone near you is keeping something from you.' },
  dog: { name: 'A great black dog', meaning: 'a loyal friend', doom: 'Oh. Oh, my dear. The dog. I would rather not say.' },
  acorn: { name: 'An acorn', meaning: 'a windfall', doom: 'An acorn: money. Which, as we know, does not last.' },
};
const IDS = Object.keys(SHAPES);

export const DIVINATION = { reads: 3, pass: 2, points: 10 };
export const WHERE = ['at the rim, what is soon', 'on the side, what is coming', 'at the bottom, what is far off'];

function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// a cup: three different shapes, and for each a seeded pair of decoys and an order of the three
export function newReading(seed = 1) {
  const rnd = rng(seed * 2654435761);
  const pool = [...IDS];
  const cup = [];
  const offers = [];
  for (let i = 0; i < DIVINATION.reads; i++) {
    const id = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    cup.push(id);
    const others = IDS.filter((x) => x !== id);
    const decoys = [];
    while (decoys.length < 2) {
      const d = others[Math.floor(rnd() * others.length)];
      if (!decoys.includes(d)) decoys.push(d);
    }
    const three = [id, ...decoys];
    for (let k = three.length - 1; k > 0; k--) {
      const j = Math.floor(rnd() * (k + 1));
      [three[k], three[j]] = [three[j], three[k]];
    }
    offers.push(three);
  }
  return { cup, offers, at: 0, right: 0, said: [], done: false };
}

export function choicesOf(r) {
  if (r.done) return null;
  return r.offers[r.at].map((id, i) => ({ n: i + 1, id, text: SHAPES[id].name }));
}

export function choose(r, n) {
  if (r.done) return { reading: r, right: false, says: null, points: 0 };
  const picked = r.offers[r.at][n - 1];
  if (!picked) return { reading: r, right: false, says: null, points: 0 };
  const right = picked === r.cup[r.at];
  const at = r.at + 1;
  const done = at >= DIVINATION.reads;
  const total = r.right + (right ? 1 : 0);
  const reading = { ...r, at, right: total, said: [...r.said, picked], done };
  const passed = done && total >= DIVINATION.pass;
  const says = `${SHAPES[picked].doom}${done ? (passed ? ' You have the Sight, my dear, or something like it.' : ' The Inner Eye is shy in you. It will come, or it will not.') : ''}`;
  return { reading, right, says, points: passed ? DIVINATION.points : 0 };
}

export const readingBot = (r) => (r.done ? null : r.offers[r.at].indexOf(r.cup[r.at]) + 1);
