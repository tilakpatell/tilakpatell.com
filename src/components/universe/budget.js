// How much of the endless universe is made and drawn, by device: one table,
// read by every lane that adds to the space, so a phone gets less of it
// built rather than a broken scene, and a strong desktop more.
//
// BUDGET: { low, mid, high, ultra }, a row each:
//   systemsBuilt  the generated systems built whole (star and light,
//                 planets on their orbits, moons, rings), never under 1
//   discs         the far bodies drawn as discs of their true size
//   slotSize      specks a sector's slot holds in the far layer, in hundreds
//   nearSlots     sector slots in the far layer, the 3 × 3 × 3 and spare
//   beyondRings   rings of sectors past the 3 × 3 × 3 drawn as starfield
//   thingsNear    small things in space built as meshes round the ship
//   thingKinds    lane 4a's near things: { rocks (a field's), pieces (a debris
//                 field's), bodies (a herd's or swarm's creatures), panels (a
//                 Dyson swarm's collectors) }, each stepped as `discs` is
//   workers       the worker pool's threads making sectors
//   expanseMs     main-thread milliseconds a frame for taking sectors in
//   traffic       traffic groups flying round the ship
//   events        events at once
//   nebula        the nebula renderer's row (./nebula/): { volume: the noise
//                 volume's side in voxels, farSteps and nearSteps: the march's
//                 steps at the far and the near level (High's and Ultra's near
//                 are Astra's most, 146), lightSteps: the steps from a sample toward the
//                 star that lights it, for the shadows the gas casts on itself,
//                 starSteps: the steps from a young star to the eye, for the
//                 dust that dims it, scale and scaleOut: the share of the
//                 frame's pixels, each way, a near cloud is marched at (its
//                 own target, then drawn over the scene), near or inside it
//                 and seen whole from outside, nearMax: clouds near at once, each
//                 with such a target, stars: the young stars a near cloud shows,
//                 drawn: the most clouds drawn at once }. Every level marches
//                 the same gas, lit and shadowed the same way: a lower one
//                 takes fewer steps
//   gargantuan    the detail a gargantuan is built at ('low' | 'mid' | 'high'),
//                 one level down from step 2, 'low' at the floor
//   planetMap     a generated planet's orbit map, [width, height] (High and
//                 Ultra use a preview first and 4096 × 2048 in close view)
//   tags          the generated places' names shown at once (lane 3's)
//
// universeBudget({ tier, detail }, step = 0, floor = false) → a row, fresh
//   The detail level in force picks the row (lib/device's: the visitor's
//   pick, or Auto's); a detail it doesn't know goes by the tier; anything
//   else is mid. `step` is the pace's quality step, 0 to 3, which takes
//   discs, things, traffic, events and tags down to 1, 0.75, 0.5 and 0.35 of
//   the row (rounded, never below 1: mid at step 2 runs one event at once)
//   and, from 2, a ring of starfield; the nebula's near steps an eighth
//   fewer a step (nebulaAtStep); `floor` is the quality's floor, a quarter
//   of them. No step raises anything.
// nebulaBudget(tier) → the nebula renderer's row for a device tier (one it
//   doesn't know, mid's), the same frozen object each time
// nebulaTier({ tier, detail }) → the tier a page's nebulae are made at:
//   'ultra' when its detail is Ultra, else its tier, unchanged
// nebulaAtStep(row, step) → that row at lib/three/pace's quality step (the
//   scene's paceTo, through the renderer's setLevel): each step down takes an
//   eighth of the near steps off, so the softest (4) marches half as many,
//   never fewer than the far; the rest of the row stays, made once at the
//   tier's. A slotted cloud keeps the row's near steps and sheds the same
//   work from its slot's pixels (nebula/rules.js's slotFit)

// (2026-12-14, the owner's order: Astra is the baseline, exactly. The near
// steps were 12, 20 and 32, Ultra reading High's, and Low marched a plainer
// gas. Now High and Ultra march Astra's 146 (nebula.js:97 at quality 1) and
// Mid its 107 (quality 0.59, Astra's Auto); a star is dimmed over Astra's
// 24 steps on every level (nebula.js:152). What makes that affordable is
// the slot: a near cloud is marched in a target of its own at `scale` of
// the frame each way, so High's 146 steps over a seventh of the pixels are
// 20 steps' worth of the frame, under the 32 it took before. Low takes the
// same gas in 36 steps, the fewest that still tell its broad threads apart
// (nursery.js's THREADS), in a target under a third of the frame each way:
// Astra's Eco takes 72. Not timed on a real GPU:
// docs/superpowers/landed/universe.md has what software GL measured.)
const NEBULA = {
  low: Object.freeze({ volume: 32, farSteps: 4, nearSteps: 36, lightSteps: 1, starSteps: 24, scale: 0.3, scaleOut: 0.3, nearMax: 1, stars: 16, drawn: 8 }),
  mid: Object.freeze({ volume: 48, farSteps: 6, nearSteps: 107, lightSteps: 2, starSteps: 24, scale: 0.36, scaleOut: 0.5, nearMax: 1, stars: 32, drawn: 12 }),
  high: Object.freeze({ volume: 64, farSteps: 8, nearSteps: 146, lightSteps: 2, starSteps: 24, scale: 0.37, scaleOut: 0.55, nearMax: 2, stars: 64, drawn: 16 }),
  ultra: Object.freeze({ volume: 64, farSteps: 10, nearSteps: 146, lightSteps: 4, starSteps: 24, scale: 0.6, scaleOut: 0.8, nearMax: 2, stars: 96, drawn: 16 }),
};

export const BUDGET = {
  low: { systemsBuilt: 1, discs: 400, slotSize: 400, nearSlots: 64, beyondRings: 1, thingsNear: 16, thingKinds: { rocks: 48, pieces: 16, bodies: 4, panels: 300 }, workers: 1, expanseMs: 1, traffic: 2, events: 1, nebula: NEBULA.low, gargantuan: 'low', planetMap: [256, 128], tags: 3 },
  mid: { systemsBuilt: 1, discs: 1200, slotSize: 400, nearSlots: 64, beyondRings: 1, thingsNear: 32, thingKinds: { rocks: 96, pieces: 32, bodies: 8, panels: 900 }, workers: 2, expanseMs: 1.5, traffic: 4, events: 2, nebula: NEBULA.mid, gargantuan: 'mid', planetMap: [256, 128], tags: 6 },
  high: { systemsBuilt: 2, discs: 2500, slotSize: 400, nearSlots: 64, beyondRings: 2, thingsNear: 64, thingKinds: { rocks: 160, pieces: 56, bodies: 12, panels: 1800 }, workers: 3, expanseMs: 2, traffic: 6, events: 3, nebula: NEBULA.high, gargantuan: 'high', planetMap: [2048, 1024], tags: 6 },
  ultra: { systemsBuilt: 3, discs: 4000, slotSize: 400, nearSlots: 64, beyondRings: 2, thingsNear: 96, thingKinds: { rocks: 240, pieces: 80, bodies: 16, panels: 3000 }, workers: 4, expanseMs: 2, traffic: 8, events: 3, nebula: NEBULA.ultra, gargantuan: 'high', planetMap: [2048, 1024], tags: 6 },
};

export const STEPS = [1, 0.75, 0.5, 0.35];
const GARGANTUAN = ['low', 'mid', 'high'];
const FLOOR = 0.25;
const SCALED = ['discs', 'thingsNear', 'traffic', 'events', 'tags'];

const rowFor = ({ tier, detail } = {}) => BUDGET[detail] ?? BUDGET[tier] ?? BUDGET.mid;

export function universeBudget(dev = {}, step = 0, floor = false) {
  const base = rowFor(dev);
  const row = { ...base, thingKinds: { ...base.thingKinds }, planetMap: [...base.planetMap] };
  const s = Math.max(0, Math.min(STEPS.length - 1, Math.round(Number(step) || 0)));
  const k = STEPS[s] * (floor ? FLOOR : 1);
  for (const f of SCALED) row[f] = Math.max(1, Math.round(base[f] * k));
  if (s >= 2) row.beyondRings = Math.max(0, base.beyondRings - 1);
  row.nebula = nebulaAtStep(base.nebula, s);
  for (const f of Object.keys(base.thingKinds)) row.thingKinds[f] = Math.max(1, Math.round(base.thingKinds[f] * k));
  const g = GARGANTUAN.indexOf(base.gargantuan);
  if (floor) row.gargantuan = 'low';
  else if (s >= 2 && g > 0) row.gargantuan = GARGANTUAN[g - 1];
  row.systemsBuilt = Math.max(1, base.systemsBuilt);
  return row;
}

export const nebulaBudget = (tier) => (typeof tier === 'string' && Object.hasOwn(BUDGET, tier) ? BUDGET[tier].nebula : NEBULA.mid);

// (2026-12-17: a page's device tier is only ever low, mid or high, and Ultra
// is its detail (lib/detail). The nebulae were made at the tier alone, so an
// Ultra page drew High's row: a near cloud at 0.37 of the frame, not 0.6.)
export const nebulaTier = ({ tier, detail } = {}) => (detail === 'ultra' ? 'ultra' : tier);

const STEP_CUT = 1 / 8;
export function nebulaAtStep(row, step) {
  const s = Number.isFinite(step) ? Math.floor(step) : 0;
  if (!(s > 0)) return row;
  return Object.freeze({ ...row, nearSteps: Math.max(row.farSteps, Math.round(row.nearSteps * (1 - STEP_CUT * s))) });
}
