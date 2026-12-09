// Odd jobs on the Rick and Morty sector's big planets: the galaxy's free-roam
// board (galaxy/surface/jobs.js makes the jobs: where, how far, how long)
// with the planets' own kinds and words. None of the galaxy's fights: no
// bounty, no patrol, nobody guarding the scrap and no downed starship laid
// on the land; the work is a delivery run, scrap picked up and a timed lap
// on the planet's own ride. Every word is the site's own: the cruiser's
// board posts the work and nobody from the cast says a line of it. Pure,
// tested; ./index.js hands it to each planet's site as `jobs`.
//
//   RM_JOBS = { kinds, racers, dress(job, { where, ride }) → job }
//   kinds   the board's kinds a planet offers (jobs.js's KINDS)
//   racers  the planets' rides a lap can be run on: { kind: { name, top } }
//   dress   the job made again in the planets' words, its fights taken out
//           (`where`: the place's name as a sentence has it, or null for
//           open ground; `ride`: the ride's name, for a lap)

import { RM_RIDES } from './rides';

export const KINDS = ['courier', 'salvage', 'race'];

// (a hover ride with a seat a lap can be run on; the glider flies, so not it)
export const RACERS = Object.fromEntries(
  Object.entries(RM_RIDES)
    .filter(([, r]) => !r.fly)
    .map(([kind, r]) => [kind, { name: r.name, top: r.top }]),
);

// what a delivery is: the planets' own oddities, one picked by the job's number
export const PARCELS = ['a jar of humming jelly', 'a tin of fizzing pebbles', 'a crate of left boots', 'a cooler that ticks', 'a sack of somebody’s post', 'a box marked ‘do not shake’'];
// and the scrap, from what came down on the planet
export const SCRAP = ['a crashed delivery drone', 'a tipped-over vending pod', 'a scrapped weather buoy', 'a burnt-out cargo pod'];

const numberOf = (id) => {
  const n = Number(String(id).split(':').at(-1));
  return Number.isFinite(n) ? n : 0;
};
const pick = (list, id) => list[numberOf(id) % list.length];
const upFront = (text) => text[0].toUpperCase() + text.slice(1);

const courier = (job, { where }) => {
  const to = where ?? 'the drop point';
  const what = pick(PARCELS, job.id);
  const [take, run] = job.steps;
  return {
    name: `Delivery to ${to}`,
    about: `${upFront(what)}, from beside the cruiser to ${to}, in ${run.time} seconds. Don’t open it.`,
    intro: [[null, `The cruiser’s board has a delivery: ${what}, to ${to}, in ${run.time} seconds.`]],
    steps: [
      { ...take, text: `Pick up ${what} by the cruiser` },
      { ...run, text: `Get it to ${to}` },
    ],
    done: [[null, 'Delivered. Whoever wanted it took it without a word.']],
    reward: 'Delivery paid.',
  };
};

const salvage = (job, { where }) => {
  const what = pick(SCRAP, job.id);
  const at = where ? `at ${where}` : 'out in the open';
  const [grab, back] = job.steps;
  const rest = { ...grab };
  delete rest.spawn; // (nobody guards it)
  return {
    name: where ? `Scrap at ${where}` : 'Scrap in the open',
    about: `What’s left of ${what}, lying ${at}. Pick up all ${grab.n} bits and bring them back to the cruiser.`,
    intro: [[null, `The cruiser’s board has scrap going: ${what}, ${at}. ${grab.n} bits worth the carry.`]],
    steps: [
      { ...rest, text: `Pick up the scrap ${at}` },
      { ...back, text: 'Bring it back to the cruiser' },
    ],
    pay: 1,
    done: [[null, 'Scrap stowed in the cruiser’s boot. Somebody will buy it.']],
    reward: 'Scrap sold.',
  };
};

const race = (job, { ride }) => {
  const on = ride ?? 'the planet’s ride';
  const [get, lap] = job.steps;
  const gates = lap.gates.length;
  return {
    name: 'A timed lap',
    about: `On ${on}: ${gates} markers in ${lap.time} seconds. Somebody’s bet against you.`,
    intro: [[null, `The cruiser’s board has a wager: ${gates} markers in ${lap.time} seconds, on ${on}.`]],
    steps: [
      { ...get, text: `Get on ${on}` },
      { ...lap, text: 'Through the markers before the time’s up' },
    ],
    done: [[null, 'Under the time. The wager’s yours.']],
    reward: 'Wager won.',
  };
};

const DRESS = { courier, salvage, race };

// A job made by the board, in the planets' words: null for a kind they don't
// offer (the board drops it), and never anything that fights or lays a wreck.
export function dress(job, ctx = {}) {
  const make = DRESS[job?.job];
  if (!make) return null;
  const rest = { ...job };
  delete rest.props; // (no wreck laid)
  return { ...rest, ...make(job, ctx) };
}

export const RM_JOBS = { kinds: KINDS, racers: RACERS, dress };
