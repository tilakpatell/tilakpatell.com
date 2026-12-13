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
//   nebula        { res: the volume's resolution against the screen, steps }
//   gargantuan    the detail a gargantuan is built at ('low' | 'mid' | 'high'),
//                 one level down from step 2, 'low' at the floor
//   planetMap     a generated planet's orbit map, [width, height] (High and
//                 Ultra wear the 512 × 256 one first: lib/land/flight/orbitMapSize.js)
//   tags          the generated places' names shown at once (lane 3's)
//
// universeBudget({ tier, detail }, step = 0, floor = false) → a row, fresh
//   The detail level in force picks the row (lib/device's: the visitor's
//   pick, or Auto's); a detail it doesn't know goes by the tier; anything
//   else is mid. `step` is the pace's quality step, 0 to 3, which takes
//   discs, things, traffic, events and tags down to 1, 0.75, 0.5 and 0.35 of
//   the row (rounded, never below 1: mid at step 2 runs one event at once)
//   and, from 2, a ring of starfield and half the nebula's steps; `floor`
//   is the quality's floor, a quarter of them. No step raises anything.

export const BUDGET = {
  low: { systemsBuilt: 1, discs: 400, slotSize: 400, nearSlots: 64, beyondRings: 1, thingsNear: 16, thingKinds: { rocks: 48, pieces: 16, bodies: 4, panels: 300 }, workers: 1, expanseMs: 1, traffic: 2, events: 1, nebula: { res: 0.25, steps: 16 }, gargantuan: 'low', planetMap: [256, 128], tags: 3 },
  mid: { systemsBuilt: 1, discs: 1200, slotSize: 400, nearSlots: 64, beyondRings: 1, thingsNear: 32, thingKinds: { rocks: 96, pieces: 32, bodies: 8, panels: 900 }, workers: 2, expanseMs: 1.5, traffic: 4, events: 2, nebula: { res: 0.5, steps: 32 }, gargantuan: 'mid', planetMap: [256, 128], tags: 6 },
  high: { systemsBuilt: 2, discs: 2500, slotSize: 400, nearSlots: 64, beyondRings: 2, thingsNear: 64, thingKinds: { rocks: 160, pieces: 56, bodies: 12, panels: 1800 }, workers: 3, expanseMs: 2, traffic: 6, events: 3, nebula: { res: 0.5, steps: 48 }, gargantuan: 'high', planetMap: [1024, 512], tags: 6 },
  ultra: { systemsBuilt: 3, discs: 4000, slotSize: 400, nearSlots: 64, beyondRings: 2, thingsNear: 96, thingKinds: { rocks: 240, pieces: 80, bodies: 16, panels: 3000 }, workers: 4, expanseMs: 2, traffic: 8, events: 3, nebula: { res: 1, steps: 64 }, gargantuan: 'high', planetMap: [1024, 512], tags: 6 },
};

export const STEPS = [1, 0.75, 0.5, 0.35];
const GARGANTUAN = ['low', 'mid', 'high'];
const FLOOR = 0.25;
const SCALED = ['discs', 'thingsNear', 'traffic', 'events', 'tags'];

const rowFor = ({ tier, detail } = {}) => BUDGET[detail] ?? BUDGET[tier] ?? BUDGET.mid;

export function universeBudget(dev = {}, step = 0, floor = false) {
  const base = rowFor(dev);
  const row = { ...base, thingKinds: { ...base.thingKinds }, nebula: { ...base.nebula }, planetMap: [...base.planetMap] };
  const s = Math.max(0, Math.min(STEPS.length - 1, Math.round(Number(step) || 0)));
  const k = STEPS[s] * (floor ? FLOOR : 1);
  for (const f of SCALED) row[f] = Math.max(1, Math.round(base[f] * k));
  if (s >= 2) {
    row.beyondRings = Math.max(0, base.beyondRings - 1);
    row.nebula.steps = Math.max(1, Math.round(base.nebula.steps / 2));
  }
  for (const f of Object.keys(base.thingKinds)) row.thingKinds[f] = Math.max(1, Math.round(base.thingKinds[f] * k));
  const g = GARGANTUAN.indexOf(base.gargantuan);
  if (floor) row.gargantuan = 'low';
  else if (s >= 2 && g > 0) row.gargantuan = GARGANTUAN[g - 1];
  row.systemsBuilt = Math.max(1, base.systemsBuilt);
  return row;
}
