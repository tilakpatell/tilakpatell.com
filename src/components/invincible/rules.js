// The Invincible page's rules, as plain numbers: the files on ten of the
// comic's people, who wins between two of them, how the page cracks when it
// is hit, and how rough each of the season's cards looks. The page and its
// canvas draw from these; nothing here touches the DOM.
//
// Every line here is the site's own: names and facts from the comic (and
// the show made of it), the words about them written for this page
// (docs/health/RULES.md, the owner's rules: no copied dialogue). Each file's
// `fact` is checked against the sources run.js names.

// The three rounds of a fight, a number each on every file (1 to 10)
export const ROUNDS = [
  { stat: 'power', label: 'Power' },
  { stat: 'speed', label: 'Speed' },
  { stat: 'guard', label: 'Taking a hit' },
];

// The files: ten of them, one for each of the site's own figures of the
// cast, a colour each for the card's field. The numbers are a fan's
// reckoning, not the comic's.
export const FILES = [
  { id: 'mark', alias: 'Invincible', name: 'Mark Grayson', kind: 'Half-Viltrumite', side: 'Hero', power: 8, speed: 8, guard: 9, colour: '#1f6bff', line: 'Gets hit harder than anyone in the book, and keeps getting back up. Still learning which walls are load-bearing.', fact: 'First seen in #1, January 2003. By #144 he rules the empire his father came from.' },
  { id: 'nolan', alias: 'Omni-Man', name: 'Nolan Grayson', kind: 'Viltrumite', side: 'It’s complicated', power: 9, speed: 10, guard: 10, colour: '#d7192a', line: 'Earth’s greatest hero for as long as anyone remembers. Not, it turns out, Earth’s.', fact: 'Kills the Guardians of the Globe in #7. Dies in #141, and leaves the empire to Mark.' },
  { id: 'eve', alias: 'Atom Eve', name: 'Samantha Eve Wilkins', kind: 'Human, by experiment', side: 'Hero', power: 7, speed: 6, guard: 5, colour: '#e0368f', line: 'Rearranges matter atom by atom. Mostly uses it to rebuild what everyone else knocks down.', fact: 'First seen in #2, with the Teen Team. Marries Mark; in #144 she finds she can’t die of old age.' },
  { id: 'allen', alias: 'Allen the Alien', name: 'Allen', kind: 'Unopan', side: 'Coalition of Planets', power: 8, speed: 7, guard: 8, colour: '#2fa35a', line: 'One very large eye, a cheerful manner, and a job testing other worlds’ champions to see whether they are any good.', fact: 'Breaks Nolan out of a Viltrumite prison, and goes on to lead the Coalition of Planets.' },
  { id: 'thragg', alias: 'Thragg', name: 'Grand Regent Thragg', kind: 'Viltrumite', side: 'The Viltrum Empire', power: 10, speed: 10, guard: 10, colour: '#6b2fb3', line: 'Leads the empire, and is the reason nobody in it argues about who should.', fact: 'Grand Regent of the Viltrum Empire until #140, when Mark finally puts him down.' },
  { id: 'cecil', alias: 'Cecil Stedman', name: 'Cecil Stedman', kind: 'Human', side: 'Global Defense Agency', power: 2, speed: 3, guard: 2, colour: '#4f6478', line: 'Runs the agency that keeps the heroes honest. Has a plan for everyone, including the ones he trusts.', fact: 'Mark faces him down in #50, the fifth-anniversary issue, whose back pages tell his story.' },
  { id: 'mauler', alias: 'The Mauler Twins', name: 'The Maulers', kind: 'Clones, one of them', side: 'Villains for hire', power: 7, speed: 4, guard: 7, colour: '#2a7fd4', line: 'Two blue giants with two very good brains, each sure he is the original and the other one the copy.', fact: null },
  { id: 'seismic', alias: 'Doc Seismic', name: 'Doc Seismic', kind: 'Human', side: 'Villain', power: 6, speed: 3, guard: 5, colour: '#e8901c', line: 'Makes the ground shake on command, and expects the city to take him seriously for it.', fact: null },
  { id: 'debbie', alias: 'Debbie Grayson', name: 'Deborah Grayson', kind: 'Human', side: 'The Graysons', power: 1, speed: 1, guard: 6, colour: '#e8452c', line: 'No powers at all, married to the strongest man on Earth, and the steadiest person in the family.', fact: 'First seen in #1. Learns what Nolan is in #11 and #12, and later takes in his other son, Oliver.' },
  { id: 'flaxan', alias: 'A Flaxan', name: 'Flaxan soldier', kind: 'Flaxan', side: 'The invasion', power: 3, speed: 3, guard: 3, colour: '#7cbf22', line: 'From a world where time runs fast: beaten back through the portal, they’re back years older before the dust settles.', fact: null },
];

// each file's figure: the site's own Meshy model photographed in a pose
// (scripts/inv-figures.mjs): standing for the card, then winning or losing
export const POSES = ['stand', 'win', 'lose'];
export const figureSrc = (id, pose, base = import.meta.env.BASE_URL) => `${base}models/invincible/figures/${id}-${pose}.webp`;

// two different files, chosen by the roll (rand: 0 to 1, Math.random's)
export function randomPair(rand = Math.random) {
  const n = FILES.length;
  const a = Math.min(n - 1, Math.floor(rand() * n));
  const b = (a + 1 + Math.min(n - 2, Math.floor(rand() * (n - 1)))) % n;
  return [FILES[a].id, FILES[b].id];
}

export const fileOf = (id) => FILES.find((f) => f.id === id) ?? null;

const total = (f) => ROUNDS.reduce((s, r) => s + f[r.stat], 0);

// How a fight went, by how far apart the two were over the three rounds
const VERDICT = {
  short: (w) => `${w} wins. It was a very short fight.`,
  long: (w) => `${w} wins, after a long and very loud night.`,
  close: (w) => `${w} wins, just. It came down to the last swing.`,
  draw: () => 'Nobody wins. Both walk away; the block they fought on doesn’t.',
  mirror: () => 'The same file in both corners. Nobody wins, and the mirror doesn’t make it.',
};

// a, b: a file or a file's id. Three rounds, a stat each, won by the higher
// number; two rounds wins, and a one-all with a level round goes to the
// higher total. The margin is the winner's total over the loser's.
export function fight(a, b) {
  const A = typeof a === 'string' ? fileOf(a) : a;
  const B = typeof b === 'string' ? fileOf(b) : b;
  if (!A || !B) return null;
  const rounds = ROUNDS.map(({ stat, label }) => {
    const x = A[stat];
    const y = B[stat];
    return { stat, label, a: x, b: y, winner: x > y ? 'a' : y > x ? 'b' : null };
  });
  const wonA = rounds.filter((r) => r.winner === 'a').length;
  const wonB = rounds.filter((r) => r.winner === 'b').length;
  const diff = total(A) - total(B);
  let winner = wonA > wonB ? 'a' : wonB > wonA ? 'b' : diff > 0 ? 'a' : diff < 0 ? 'b' : null;
  if (A.id === B.id) winner = null;
  const margin = winner === 'a' ? diff : winner === 'b' ? -diff : 0;
  const how = A.id === B.id ? 'mirror' : !winner ? 'draw' : margin >= 12 ? 'short' : margin >= 4 ? 'long' : 'close';
  const named = winner === 'a' ? A.alias : winner === 'b' ? B.alias : null;
  return { rounds, winner, margin, how, verdict: VERDICT[how](named) };
}

// The two corners, [a, b], after a file is picked: an empty corner first
// (a before b), else the one `next` names. A file already in a corner
// stays where it is.
export function pick(corners, id, next = 'a') {
  if (corners.includes(id)) return corners;
  if (corners[0] == null) return [id, corners[1]];
  if (corners[1] == null) return [corners[0], id];
  return next === 'a' ? [id, corners[1]] : [corners[0], id];
}

// ── hitting the page ─────────────────────────────────────────────────────
export const HITS_TO_BREAK = 12;

export const standing = (hits) => (hits >= HITS_TO_BREAK ? 'broken' : hits >= 9 ? 'going' : hits >= 4 ? 'cracking' : 'holding');

// The page's own sound words, a different one each hit; the hit that breaks
// it has its own
const SFX = ['WHAM', 'KRAK', 'THOOM', 'SMASH', 'KRUNCH', 'WHUD', 'BLAM', 'SKRAK', 'DOOM', 'KABOOM'];
export const sfxFor = (i) => (i === HITS_TO_BREAK - 1 ? 'SHATTER!' : SFX[(i * 3) % SFX.length]);

// a small seeded random (mulberry32), so a hit's crack is the same each time
function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// The crack a hit leaves, in the canvas's own pixels: four to six jagged
// lines out from where it landed, each three to six points, reaching
// further the more the page has been hit already.
export function crack(seed, at, hits = 0) {
  const rand = rng(seed * 9973 + 17);
  const arms = 4 + Math.floor(rand() * 3);
  const reach = 70 * (1 + Math.min(hits, HITS_TO_BREAK) * 0.22);
  const lines = [];
  for (let i = 0; i < arms; i++) {
    let angle = (i / arms) * Math.PI * 2 + rand() * 0.9;
    const steps = 3 + Math.floor(rand() * 4);
    const line = [{ x: at.x, y: at.y }];
    let { x, y } = at;
    for (let s = 1; s < steps; s++) {
      const len = (reach / steps) * (0.6 + rand() * 0.9);
      angle += (rand() - 0.5) * 0.9;
      x += Math.cos(angle) * len;
      y += Math.sin(angle) * len;
      line.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    }
    lines.push(line);
  }
  return lines;
}

// ── the season's cards ───────────────────────────────────────────────────
// The first season's eight episodes, by their titles, a colour each
export const EPISODES = [
  { n: 1, title: 'It’s About Time', colour: '#1d8fd6' },
  { n: 2, title: 'Here Goes Nothing', colour: '#e8452c' },
  { n: 3, title: 'Who You Calling Ugly?', colour: '#2f9e5b' },
  { n: 4, title: 'Neil Armstrong, Eat Your Heart Out', colour: '#7b4bd6' },
  { n: 5, title: 'That Actually Hurt', colour: '#f08a1c' },
  { n: 6, title: 'You Look Kinda Dead', colour: '#13a3a8' },
  { n: 7, title: 'We Need to Talk', colour: '#d6336c' },
  { n: 8, title: 'Where I Really Come From', colour: '#1b2a4a' },
];

// how rough a card is, 0 for the first episode to 1 for the last
export const wearOf = (n) => (n - 1) / (EPISODES.length - 1);
