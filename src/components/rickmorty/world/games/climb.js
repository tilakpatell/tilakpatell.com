// The climb kind (the spec's "solids with a `top` that Morty walks on, as
// the stoop is"): Fantasy World's game, past the stairs that bite and up the
// beanstalk to the giants, and later Bird World's towers. The place's ledges
// (its solids with `ledge: true`, ../dimensions/beanstalk.js) are stood on
// however high, one hop at a time (../rules.js). Some of them are a stair's
// treads, and each stair bites on its own beat: still a while, a shiver (the
// warning), then the bite, a lag apart up the flight. A tread stood on while
// its stair bites is lost, as caught is (back at the way in); standing on the
// top is the win. A fall only costs the height, and one to the ground from
// high enough is said. Pure and import-free, stepped by the place's stage
// (../dimensions/stage.js) inside its own update on Morty's own position, as
// the freeze is; tested in Node.
//
//   newClimb({ ledges, stairs, top, foot, picks, perks }) → game
//     ledges: [{ id, kind: 'box' | 'circle', x, z, w, d, turn, r, top }] in world metres;
//     stairs: [{ id, steps: [tread ids, bottom first] }]; top: the ledge that wins it;
//     foot: { x, z }, where the stairs start (the meter comes on near it);
//     picks: [spot ids], things to pick up, each at its own spot (Bird World's
//     crystals): with them it's won once they're all picked, on the top too if
//     it has one; with neither a top nor picks it's never won
//   stepClimb(game, { morty, pick, tame }, dt) → game   morty: { x, z, y, air }; pick: a spot picked this frame, or null;
//     tame: [stair ids] that never bite (a stair whose figure never stood: unseen, so harmless)
//     events: start | won | lost { why: 'bitten', stair } | fell { from } | pick { id }
//   standingOn(ledges, morty) → the id of the ledge he's on, or null
//   stairPose(game, i) → { mood: 'still' | 'shiver' | 'bite', k }   k: the share of the way through it
//   poseTime(shown, game, dt) → the time the stairs are posed at: the game's, but running on after a
//     loss (the game's stands at the bite), so the stair that bit him is seen to bite
//   moods(game) → { [stair id]: mood }
//   nextStair(game) → the stair under him, else the next one up, as an index; −1 past them
//   climbNews(game, { done, fading }) → 'done' | 'caught' | null   what the place says
//   climbReadout(snapshot, words) → { on, vitals, line }   for the HUD's meter (with picks: the mood of
//     the stair underfoot, or of one whose first tread is a hop up from the ledge he's on, else the count)
//
// `perks` (../../adventure/perks.js's perksOf): a spare heart a tier
// (withHits), each forgiving a bite (that bite's beat passes harmless: a
// `spared` event); none, or none owned, and it's as it always was.

import { withHits } from '../../adventure/perks';

export const TUNING = Object.freeze({
  still: 2.4, // seconds a stair keeps still
  shiver: 1.0, // then shivers: it's about to bite
  bite: 0.8, // then bites
  lag: 1.2, // seconds between one stair's beat and the next one up's
  edge: 0.1, // how far past a ledge's edge he still stands on it (the walker's, ../rules.js: a quarter of his radius)
  hop: 1.11, // metres: as high as he gets onto anything (the walker's CLIMB, ../rules.js)
  level: 0.02, // how near its top his feet must be
  fall: 4, // metres: a fall to the ground from a ledge this high is said
  near: 6, // metres from the stairs' foot that the meter comes on
  frame: 0.05, // the longest a frame counts for (a hidden tab, a slow one): Morty's own step's, so the stairs never outrun him
});

// what the HUD's line says: the mood of the stair under him or next up; past them, how high
export const WORDS = Object.freeze({
  still: 'The stair’s keeping still: up you go',
  shiver: 'It’s shivering: it’s about to bite',
  bite: 'It’s biting: wait till it keeps still',
  up: (m, top) => `${m} m up the beanstalk: the giants are at ${top} m`,
  found: (n, of) => `${n} of ${of} found`,
});

const BEAT = TUNING.still + TUNING.shiver + TUNING.bite;

// (the walker's own test, rules.js's over(): a turned box in its own frame, a circle by its radius)
function over(l, x, z) {
  const dx = x - l.x;
  const dz = z - l.z;
  if (l.kind === 'circle' || l.r != null) return Math.hypot(dx, dz) < l.r + TUNING.edge;
  const t = l.turn || 0;
  const lx = dx * Math.cos(t) - dz * Math.sin(t);
  const lz = dx * Math.sin(t) + dz * Math.cos(t);
  return Math.abs(lx) < l.w / 2 + TUNING.edge && Math.abs(lz) < l.d / 2 + TUNING.edge;
}

export function standingOn(ledges, m) {
  if (!m || m.air) return null;
  let on = null;
  for (const l of ledges) if (Math.abs(m.y - l.top) <= TUNING.level && over(l, m.x, m.z) && (!on || l.top > on.top)) on = l;
  return on?.id ?? null;
}

export function newClimb({ ledges = [], stairs = [], top = null, foot = null, picks = [], perks = null } = {}) {
  const peak = ledges.find((l) => l.id === top)?.top ?? 0;
  const spare = withHits(0, perks);
  return { phase: 'idle', t: 0, on: null, stand: 0, high: 0, near: false, ledges, stairs, top, foot, peak, picks, picked: [], told: false, events: [], ...(spare && { spare }) };
}

// which of a stair's bites it is (its beat's count), so a spared one is spared whole
const biteOf = (g, i) => Math.floor((g.t - i * TUNING.lag) / BEAT);

export function stairPose(g, i) {
  const tau = g.t - i * TUNING.lag;
  if (tau < 0) return { mood: 'still', k: 0 };
  const c = tau % BEAT;
  if (c < TUNING.still) return { mood: 'still', k: c / TUNING.still };
  if (c < TUNING.still + TUNING.shiver) return { mood: 'shiver', k: (c - TUNING.still) / TUNING.shiver };
  return { mood: 'bite', k: (c - TUNING.still - TUNING.shiver) / TUNING.bite };
}

export const poseTime = (shown, g, dt) => (g.phase === 'lost' ? Math.max(shown, g.t) + Math.min(Math.max(dt, 0), TUNING.frame) : g.t);

export const moods = (g) => Object.fromEntries(g.stairs.map((s, i) => [s.id, stairPose(g, i).mood]));

const topOf = (g, id) => g.ledges.find((l) => l.id === id)?.top ?? 0;
export function nextStair(g) {
  const under = g.stairs.findIndex((s) => s.steps.includes(g.on));
  if (under >= 0) return under;
  return g.stairs.findIndex((s) => topOf(g, s.steps.at(-1)) > g.stand + 1e-9);
}

// won: every pick picked (with picks), on the top (with a top); neither, never
const wins = (g) => (g.top != null || g.picks.length > 0) && (g.top == null || g.on === g.top) && g.picks.every((id) => g.picked.includes(id));

export function stepClimb(prev, { morty = null, pick = null, tame = [] } = {}, dt = 1 / 60) {
  if (prev.phase === 'won' || prev.phase === 'lost') return { ...prev, events: [] };
  const g = { ...prev, events: [], t: prev.t + Math.min(Math.max(dt, 0), TUNING.frame) };
  g.on = standingOn(g.ledges, morty);
  // (on a ledge, its top; on the ground, nothing; in the air, where he was)
  g.stand = g.on ? topOf(g, g.on) : morty && !morty.air ? 0 : prev.stand;
  g.near = Boolean(g.foot && morty && Math.hypot(morty.x - g.foot.x, morty.z - g.foot.z) <= TUNING.near);
  const took = g.picks.includes(pick) && !g.picked.includes(pick);
  if (g.phase === 'idle' && (g.on || took)) {
    g.phase = 'run';
    g.events.push({ type: 'start' });
  }
  if (g.phase !== 'run') return g;
  if (took) {
    g.picked = [...g.picked, pick];
    g.events.push({ type: 'pick', id: pick });
  }
  g.high = Math.max(g.high, g.stand);
  if (wins(g)) {
    g.phase = 'won';
    g.events.push({ type: 'won' });
    return g;
  }
  const bitten = g.stairs.findIndex((s, i) => s.steps.includes(g.on) && !tame.includes(s.id) && stairPose(g, i).mood === 'bite');
  // (a spare heart: this bite passes, till the stair's bite is over)
  if (bitten >= 0 && g.spared?.[bitten] === biteOf(g, bitten)) return g;
  if (bitten >= 0 && g.spare > 0) {
    Object.assign(g, { spare: g.spare - 1, spared: { ...g.spared, [bitten]: biteOf(g, bitten) } });
    g.events.push({ type: 'spared', stair: g.stairs[bitten].id });
    return g;
  }
  if (bitten >= 0) {
    g.phase = 'lost';
    g.events.push({ type: 'lost', why: 'bitten', stair: g.stairs[bitten].id });
    return g;
  }
  // (back on the ground off a ledge high enough, his stand till he lands: said once, and nothing lost but the height)
  if (!g.on && morty && !morty.air && g.stand === 0 && prev.stand >= TUNING.fall) g.events.push({ type: 'fell', from: prev.stand });
  return g;
}

// won: say so every frame till the task's kept (a frame in a fade is lost);
// lost: once, and not while Morty's fading
export function climbNews(g, { done, fading }) {
  if (g.phase === 'won') return done ? null : 'done';
  if (g.phase === 'lost' && !fading && !g.told) return 'caught';
  return null;
}

export function climbReadout(g, words = WORDS) {
  if (g?.picks?.length) return picksReadout(g, words);
  if (!g || !(g.phase === 'run' || (g.phase === 'idle' && g.near))) return { on: false, vitals: null, line: '' };
  const i = nextStair(g);
  const mood = i >= 0 ? stairPose(g, i).mood : null;
  const line = mood ? words[mood] : words.up(Math.round(g.stand), Math.round(g.peak));
  return { on: true, vitals: { value: g.peak ? Math.round((100 * g.stand) / g.peak) : 0, max: 100, low: mood === 'shiver' || mood === 'bite' }, line };
}

// (how far a ledge's footprint reaches from its middle: a circle's radius, a box's half diagonal, near enough)
const reach = (l) => (l.kind === 'circle' || l.r != null ? l.r : Math.hypot(l.w, l.d) / 2);
// the stair he's about to step onto: its first tread higher than the ledge
// he's on by no more than a hop, and touching it (Bird World's drum below a
// crumbling stair); −1 on the ground, or with none
function stairAhead(g) {
  const at = g.ledges.find((l) => l.id === g.on);
  if (!at) return -1;
  return g.stairs.findIndex((s) => {
    const l = g.ledges.find((o) => o.id === s.steps[0]);
    return Boolean(l) && l.top > at.top && l.top - at.top <= TUNING.hop && Math.hypot(l.x - at.x, l.z - at.z) <= reach(l) + reach(at) + TUNING.edge;
  });
}

// with things to pick up: on from the first (idle or running), the bar the
// share picked, the line the mood of a stair underfoot or the one a hop up
// from where he stands, else how many found
function picksReadout(g, words) {
  if (!(g.phase === 'run' || g.phase === 'idle')) return { on: false, vitals: null, line: '' };
  const under = g.stairs.findIndex((s) => s.steps.includes(g.on));
  const i = under >= 0 ? under : stairAhead(g);
  const mood = i >= 0 ? stairPose(g, i).mood : null;
  return { on: true, vitals: { value: Math.round((100 * g.picked.length) / g.picks.length), max: 100, low: mood === 'shiver' || mood === 'bite' }, line: mood ? words[mood] : words.found(g.picked.length, g.picks.length) };
}
