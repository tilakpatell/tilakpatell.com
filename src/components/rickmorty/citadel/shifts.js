// The Citadel's shifts, worked again: once Morty Day Care, Simple Rick's
// wafer line and the Mortytown Locos are done (./story.js), each opens
// again, with a fresh seed each visit, a best time kept, and a small pay
// for each one worked again (../earn.js's `shift`, no once-key: the
// wallet's `found`, 30 a time, against a quest's 200), at most
// SHIFT_PAY.repeats a visit, so a visit's repeats pay less than one quest
// (proved in proofs/Proofs/Shift.lean, with the best kept the least).
// Pure, tested.
//
//   SHIFTS                      the three, by their quests' ids, and Mortytown's two
//                               doors' games (./restock.js, ./cards.js: no quest, won any time),
//                               and a trader's parcel delivered (./traders.js)
//   BESTS                       the save: { [shift]: seconds }
//   readBests(v)                → the bests in a save, the rest dropped
//   keepBest(bests, id, t)      → { bests, best (a new best?), was (the old, or null) }
//   createShifts()              → { again(id) → paid this one?, left() }
//   freshSeed(rand?)            → a whole number, 1 … 2^31 - 1
//   timeOf(t)                   → '41.3 s', '1:15', or '—'
//   againLine(id, t, kept)      → what's said when one's won again (kept: keepBest's)
//   payShift(id, again, { shifts, earn, contract }) → { repeat, contract }: a shift won,
//     paid: its repeat through earn('shift', id) within the visit's three, as ever,
//     and today's Encore contract if it's one (contract(id) → Schmeckles: the
//     purse paying ../adventure/encore.js's, never a place's own pay as well)

export const SHIFTS = ['daycare', 'wafers', 'locos', 'restock', 'cards', 'errand'];
export const BESTS = 'tp-citadel-bests';
export const SHIFT_PAY = Object.freeze({ repeats: 3 });

const isShift = (id) => SHIFTS.includes(id);
const isTime = (t) => typeof t === 'number' && Number.isFinite(t) && t > 0;

export function readBests(v) {
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const id of SHIFTS) if (isTime(v[id])) out[id] = v[id];
  return out;
}

export function keepBest(bests, id, t) {
  const was = isShift(id) && isTime(bests?.[id]) ? bests[id] : null;
  if (!isShift(id) || !isTime(t) || (was != null && t >= was)) return { bests, best: false, was };
  return { bests: { ...bests, [id]: t }, best: true, was };
}

export function createShifts() {
  let paid = 0;
  return {
    again(id) {
      if (!isShift(id) || paid >= SHIFT_PAY.repeats) return false;
      paid += 1;
      return true;
    },
    left: () => SHIFT_PAY.repeats - paid,
  };
}

export const freshSeed = (rand = Math.random) => 1 + Math.min(2 ** 31 - 2, Math.floor(rand() * (2 ** 31 - 1)));

export function timeOf(t) {
  if (!isTime(t)) return '—';
  if (t < 60) return `${(Math.round(t * 10) / 10).toFixed(1)} s`;
  const s = Math.floor(t);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// (the narrator's, not anyone's in the Citadel: nobody there is given a new line)
const AGAIN = {
  daycare: 'All six Mortys back in the pen',
  wafers: 'Three good wafers off the line',
  locos: 'All three Locos handed over again',
  restock: 'Morty Mart’s shelves stocked',
  cards: 'The back table cleared',
};
export function againLine(id, t, { best, was }) {
  if (!AGAIN[id]) return '';
  const after = best ? (was != null ? ' A new best.' : '') : was != null ? ` Your best is ${timeOf(was)}.` : '';
  return `${AGAIN[id]}, in ${timeOf(t)}.${after}`;
}

export function payShift(id, again, { shifts, earn, contract }) {
  const repeat = Boolean(again && shifts.again(id) && earn('shift', id));
  return { repeat, contract: contract(id) || 0 };
}
