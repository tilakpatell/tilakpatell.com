// The ways through Middle-earth, in one place, so every part names the
// others in the same words: the Red Book is read, the Road is ridden, a
// chapter is played, and the map is where a chapter is picked. The book’s
// card, the map’s head, a chapter’s bar and the Road’s menu all take their
// labels from here, and the guide (WaysGuide.jsx) draws the three with how far
// the visitor has gone in each. Pure, so the tests can hold the words.
//
//   WAYS: the three, in the order a first visit should meet them
//   playLabel(id) → “Play Bree” (a chapter, or a place off the road), or null
//   RIDE_HERE, RIDE: what the Road is called on a button
//   whereLabel(id) → “Chapter 2 of 11”, or “Off the road”
//   waysProgress({ keep, road, unlocked }) → { book, road, chapters }, a line each
//   firstSight(store) → whether this visitor has yet to be shown the ways (and now has)

import { CHAPTERS, chapter } from './chapters';
import { hidden } from './hidden';
import { chapterRecord, roadRidden } from './record';
import { readKeep } from './redbook/keep';
import { PAGES } from './redbook/pages';
import { at } from './road/line';
import { STAGES } from './road/stages/index';

export const RIDE = 'Ride the Road';
export const RIDE_HERE = 'Ride the Road from here';

export const WAYS = [
  {
    id: 'book',
    verb: 'Read',
    name: 'The Red Book',
    line: `Bilbo’s pop-up book, on the desk at Bag End. ${PAGES.length} pages, one a place: turn them, touch what stands up, and put on the Ring to see what hides.`,
    to: '/middle-earth',
    go: 'Open the book',
  },
  {
    id: 'road',
    verb: 'Ride',
    name: 'The Road',
    line: `The whole tale in one journey, Bag End to the Grey Havens, about half an hour. It walks itself through ${STAGES.length} stages; you watch, talk to the company and do a deed at each.`,
    to: '/middle-earth/road',
    go: RIDE,
  },
  {
    id: 'chapters',
    verb: 'Play',
    name: 'The chapters',
    line: `${CHAPTERS.length} places to walk about as you like, from the Shire to Minas Tirith. Each has things to do, seals to win and a kitchen to cook in with friends. Pick one on the map.`,
    to: '/middle-earth/map',
    go: 'Open the map',
  },
];

export const way = (id) => WAYS.find((w) => w.id === id) ?? null;

const placeOf = (id) => chapter(id) ?? hidden(id);
export const playLabel = (id) => (placeOf(id) ? `Play ${placeOf(id).name}` : null);

export function whereLabel(id) {
  const i = CHAPTERS.findIndex((c) => c.id === id);
  if (i >= 0) return `Chapter ${i + 1} of ${CHAPTERS.length}`;
  return hidden(id) ? 'Off the road' : null;
}

// the Road’s save as the browser keeps it: the runtime’s { v, data }, or bare
const bare = (stored) => (stored && typeof stored === 'object' && 'data' in stored ? stored.data : stored);

// How far the visitor has gone, a line a way. `keep` is the book’s save and
// `road` the Road’s, each as stored; `unlocked` the achievements won.
export function waysProgress({ keep = null, road = null, unlocked = [] } = {}) {
  const found = readKeep(bare(keep)).found.length;
  const ride = bare(road);
  const stage = ride && Number.isFinite(ride.s) && ride.s > 0 && ride.s < 1 ? at(STAGES, ride.s) : null;
  const records = CHAPTERS.map((c) => chapterRecord(c, { unlocked }));
  const seals = records.reduce((a, r) => a + r.seals.won, 0);
  const total = records.reduce((a, r) => a + r.seals.total, 0);
  const won = records.filter((r) => r.won).length;
  return {
    book: found ? `${found} of ${PAGES.length} found under the Ring` : 'Nothing found under the Ring yet',
    road: roadRidden(road).ridden ? 'Ridden to the Havens' : stage && stage.index > 0 ? `Ridden as far as ${STAGES[stage.index].name}` : 'Not ridden yet',
    chapters: seals ? `${seals} of ${total} seals won${won ? `, ${won} of ${CHAPTERS.length} chapters whole` : ''}` : 'No seals won yet',
  };
}

// The guide is shown once, on the first visit to the book. `store` is
// lib/hooks’s `local` ({ get, set }); asking marks it seen.
export const SEEN = 'tp-me-ways';
export function firstSight(store) {
  if (store.get(SEEN, null)) return false;
  store.set(SEEN, 1);
  return true;
}
