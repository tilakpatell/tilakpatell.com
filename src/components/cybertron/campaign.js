// What the page makes of Cybertron's record (./record.js): each side's
// campaign as the world's areas tell it, who has been met, how the planet
// burns for this visitor, and Roll out's best. Pure: a snapshot in, plain
// values out, so how the page reads with nothing done, half done and all of
// it done is tested here, without a browser (campaign.test.js).
//
//   campaignOf(rec, side) → { side, total, done, whole, next, missions }
//     missions: [{ id, title, place, giver, state, needs }]; state is
//     'done', 'next' (the first one open), 'open' or 'locked'; needs are the
//     titles of the missions a locked one waits for
//   lineOf(campaign) → the sentence over the strip
//   standingOf(rec) → { matrix, desertRelic, autobot, decepticon, whole }
//   peopleOf(rec) → [{ id, name, place, side, met }], everyone in the world once
//   planetOf(rec) → { war, cities, energon, caption } for the record's side:
//     the fires (0…1.35), the cities' light and the energon's, each a factor
//     of the planet's own (./planet3d.js, Planet.jsx)
//   rolloutOf(rec, side) → { best, level, reached, stage, played }
//   honoursOf(rec) → { have, total }: Cybertron's achievements

import { AREAS, MISSIONS } from './game/areas';
import { AREA_SIDE } from './record';
import { ROLL, stagesFor } from './rollout/rules';

const sideOf = (m) => AREA_SIDE[m.from] ?? 'autobot';
const titleOf = (id) => MISSIONS.find((m) => m.id === id)?.title ?? id;
const giverOf = (m) => AREAS[m.from]?.people.find((p) => p.id === m.giver)?.name ?? null;

export function campaignOf(rec, side) {
  const done = new Set(rec.done);
  let next = null;
  const missions = MISSIONS.filter((m) => sideOf(m) === side).map((m) => {
    const needs = (m.requires ?? []).filter((id) => !done.has(id)).map(titleOf);
    const row = { id: m.id, title: m.title, place: AREAS[m.area]?.name ?? '', giver: giverOf(m), needs, state: done.has(m.id) ? 'done' : needs.length ? 'locked' : 'open' };
    if (row.state === 'open' && !next) {
      row.state = 'next';
      next = row;
    }
    return row;
  });
  const count = missions.filter((m) => m.state === 'done').length;
  return { side, total: missions.length, done: count, whole: count === missions.length, next, missions };
}

const WORDS = {
  autobot: { none: 'Iacon is under siege and nothing is done yet.', all: 'Iacon stands, and the Matrix is where it belongs.' },
  decepticon: { none: 'Kaon is waiting for its lord and nothing is done yet.', all: 'Zeta Prime has fallen, and Kaon answers to you.' },
};

export function lineOf(c) {
  const w = WORDS[c.side] ?? WORDS.autobot;
  if (c.whole) return `All ${c.total} missions done. ${w.all}`;
  const n = c.next;
  if (!c.done) return n ? `${w.none} ${n.giver} is waiting in ${n.place}: ${n.title}.` : w.none;
  return `${c.done} of ${c.total} missions done.${n ? ` Next: ${n.title}, from ${n.giver} in ${n.place}.` : ''}`;
}

// the relic the world digs out of the desert: a tenth, in the Autobots'
// vault, that no decoding finds (Iacon.jsx)
export const DESERT_RELIC = { id: 'desert-relic', mission: 'relic', name: 'The pod’s relic', icon: 'pod' };

export function standingOf(rec) {
  const a = campaignOf(rec, 'autobot');
  const d = campaignOf(rec, 'decepticon');
  return { matrix: rec.done.includes('matrix'), desertRelic: rec.done.includes(DESERT_RELIC.mission), autobot: { done: a.done, total: a.total }, decepticon: { done: d.done, total: d.total }, whole: a.whole && d.whole };
}

// Cybertron's achievements (Achievements.jsx keeps them): each mission's, the
// two bridges' and the two vaults'
const HONOURS = [...new Set([...MISSIONS.map((m) => m.achievement).filter(Boolean), 'groundbridge', 'spacebridge', 'iacon', 'iacon-dcp'])];
export function honoursOf(rec) {
  return { have: HONOURS.filter((id) => rec.achievements.includes(id)).length, total: HONOURS.length };
}

export function peopleOf(rec) {
  const met = new Set(rec.met);
  const byName = new Map();
  // (the Autobots' places first, then Kaon; Bumblebee is in Iacon and at the base: one of him)
  const areas = Object.values(AREAS).sort((a, b) => (AREA_SIDE[a.id] === 'decepticon') - (AREA_SIDE[b.id] === 'decepticon'));
  for (const a of areas)
    for (const p of a.people ?? []) {
      const had = byName.get(p.name);
      if (had) had.met = had.met || met.has(p.id);
      else byName.set(p.name, { id: p.id, name: p.name, place: a.name, side: AREA_SIDE[a.id] ?? 'autobot', met: met.has(p.id) });
    }
  return [...byName.values()];
}

const round = (n) => Math.round(n * 1000) / 1000;

export function planetOf(rec) {
  const c = campaignOf(rec, rec.side);
  const k = c.total ? c.done / c.total : 0;
  const count = `${c.done} of ${c.total}`;
  if (rec.side === 'decepticon') {
    return { war: round(1 + 0.35 * k), cities: round(1 - 0.55 * k), energon: round(1 + 0.5 * k), caption: c.whole ? `Cybertron is Megatron’s: ${count}` : c.done ? `The fires are spreading: ${count}` : 'At war: Kaon stirs' };
  }
  return { war: round(0.6 - 0.38 * k), cities: round(1 + 0.9 * k), energon: round(1 + 0.3 * k), caption: c.whole ? `Iacon stands: ${count}` : c.done ? `The fires are dying down: ${count}` : 'At war: Iacon under siege' };
}

export function rolloutOf(rec, side) {
  const r = rec.rollout[side] ?? { best: {}, reached: 0 };
  const [level, best] = Object.entries(r.best).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  return { best, level: level ? ROLL.levels[level]?.label ?? level : null, reached: r.reached, stage: stagesFor(side)[r.reached]?.name ?? '', played: best > 0 || r.reached > 0 };
}
