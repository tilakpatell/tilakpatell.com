// Cronenberg Crush, the third walkway cabinet at Blips and Chitz: nine
// portals in a grid, and out of them come Cronenbergs, the odd Smith who
// hasn’t been turned, and now and then a Mr. Meeseeks. Zap a
// Cronenberg before it gets back through; spare the Smiths. One that gets
// away, or a Smith zapped, is a life; a Meeseeks zapped is glad to go, and
// worth more. Zaps in a row build a streak that
// multiplies the score; a zap at an empty portal fizzles the gun for a
// moment. Beat the cabinet’s high score before the lives run out. Pure,
// stepped at a fixed dt by ./Arcade.jsx; tested in Node.
//
//   newCronenberg({ seed }) → game
//   stepCronenberg(game, input, dt) → game
//     input: { zap: cell } pressed since the last step (cells 0–8, row by row from the top left)

export const GRID = 3;
export const CELLS = GRID * GRID;

export const TUNING = Object.freeze({
  lives: 3,
  target: 6000, // the cabinet’s high score, plus one
  up: [1.7, 0.85], // seconds one stays out, at the start and at full pace
  spawn: [1.0, 0.42], // seconds between arrivals, likewise
  most: [2, 4], // how many may be out at once, likewise
  ramp: 45, // zaps to full pace
  fizzle: 0.35, // seconds the gun’s down after a zap at nothing
  smith: 0.18, // the chance an arrival is a Smith
  meeseeks: 0.05, // and a Mr. Meeseeks (existence is pain: zapped, he’s a bonus)
  points: { cronen: 150, meeseeks: 500 },
  streak: 5, // zaps in a row for each step up the multiplier
  maxMult: 4,
  rise: 0.18, // seconds to come up out of a portal (a zap still lands while it rises)
});

const SMITHS = ['jerry', 'beth', 'summer'];

function rand(state) {
  const s = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s >>> 0];
}
const lerp = ([a, b], k) => a + (b - a) * k;

// how far through the ramp the game is (0 to 1): the pace follows it
export const paceOf = (zaps) => Math.min(1, Math.max(0, zaps / TUNING.ramp));
// the multiplier a streak of `n` earns
export const multOf = (n) => Math.min(TUNING.maxMult, 1 + Math.floor(n / TUNING.streak));

export function newCronenberg({ seed = 1 } = {}) {
  return { game: 'cabinet3', rng: seed >>> 0 || 1, t: 0, score: 0, target: TUNING.target, lives: TUNING.lives, phase: 'play', out: [], next: 0.8, n: 0, zaps: 0, streak: 0, fizzle: 0, events: [] };
}

export function stepCronenberg(prev, input = {}, dt = 1 / 60) {
  if (prev.phase !== 'play') return { ...prev, events: [] };
  const step = Math.min(dt, 0.1);
  const g = { ...prev, out: prev.out.map((o) => ({ ...o })), events: [] };
  const k = paceOf(g.zaps);
  g.t += step;
  g.fizzle = Math.max(0, g.fizzle - step);

  // the zap: whoever’s at that portal, or a fizzle
  if (input.zap != null && g.fizzle <= 0) {
    const who = g.out.find((o) => o.cell === input.zap);
    if (!who) {
      g.fizzle = TUNING.fizzle;
      g.streak = 0;
      g.events.push({ type: 'fizzle', cell: input.zap });
    } else {
      g.out = g.out.filter((o) => o !== who);
      if (who.kind === 'smith') {
        g.streak = 0;
        g.lives -= 1;
        g.events.push({ type: 'oops', cell: who.cell, who: who.who });
        if (g.lives <= 0) return lost(g);
      } else {
        g.streak += 1;
        g.zaps += 1;
        const mult = multOf(g.streak);
        g.score += TUNING.points[who.kind] * mult;
        g.events.push({ type: 'zap', cell: who.cell, kind: who.kind, mult });
        if (g.score >= g.target) {
          g.phase = 'won';
          g.events.push({ type: 'won' });
          return g;
        }
      }
    }
  }

  // who’s out gets older; one whose time’s up goes back through
  for (const o of g.out) o.age += step;
  for (const o of g.out.filter((x) => x.age >= x.up)) {
    g.out = g.out.filter((x) => x !== o);
    if (o.kind === 'cronen') {
      g.lives -= 1;
      g.streak = 0;
      g.events.push({ type: 'escape', cell: o.cell });
      if (g.lives <= 0) return lost(g);
    } else g.events.push({ type: 'gone', cell: o.cell, kind: o.kind });
  }

  // the next arrival, at a free portal, if there’s room for one
  g.next -= step;
  const most = Math.round(lerp(TUNING.most, k));
  if (g.next <= 0) {
    if (g.out.length < most) {
      const free = Array.from({ length: CELLS }, (_, i) => i).filter((i) => !g.out.some((o) => o.cell === i));
      let u;
      [u, g.rng] = rand(g.rng);
      const cell = free[Math.floor(u * free.length)];
      [u, g.rng] = rand(g.rng);
      const kind = u < TUNING.meeseeks ? 'meeseeks' : u < TUNING.meeseeks + TUNING.smith ? 'smith' : 'cronen';
      let who = null;
      if (kind === 'smith') {
        [u, g.rng] = rand(g.rng);
        who = SMITHS[Math.floor(u * SMITHS.length)];
      }
      g.n += 1;
      g.out.push({ id: g.n, cell, kind, who, age: 0, up: lerp(TUNING.up, k) });
      g.events.push({ type: 'arrive', cell, kind });
    }
    g.next = lerp(TUNING.spawn, k);
  }
  return g;
}

function lost(g) {
  g.phase = 'lost';
  g.events.push({ type: 'lost' });
  return g;
}

// how far up out of its portal one is (0 to 1), and down again at the end
export function heightOf(o, rise = TUNING.rise) {
  return Math.max(0, Math.min(1, o.age / rise, (o.up - o.age) / rise));
}

// the keys over the nine portals: the number pad’s layout, or Q W E / A S D / Z X C
export const CELL_KEYS = [
  ['7', 'q', 'Q'],
  ['8', 'w', 'W'],
  ['9', 'e', 'E'],
  ['4', 'a', 'A'],
  ['5', 's', 'S'],
  ['6', 'd', 'D'],
  ['1', 'z', 'Z'],
  ['2', 'x', 'X'],
  ['3', 'c', 'C'],
];
export const cellOfKey = (key) => {
  const i = CELL_KEYS.findIndex((keys) => keys.includes(key));
  return i >= 0 ? i : null;
};
// the cursor a controller’s d-pad moves round the grid, and A zaps under it
export function moveCursor(cell, dir) {
  const r = Math.floor(cell / GRID);
  const c = cell % GRID;
  const [dr, dc] = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] }[dir] ?? [0, 0];
  return Math.min(GRID - 1, Math.max(0, r + dr)) * GRID + Math.min(GRID - 1, Math.max(0, c + dc));
}

// what's drawn in React (the score line and the cards); the portals are drawn on the canvas
export const drawn = (g) => `${g.score}|${g.lives}|${multOf(g.streak)}|${g.phase}`;
