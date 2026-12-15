// The catalogue: what every paint job in the hangar costs, and what it needs
// before it can be bought (a ship's tiers are priced by ships/tiers.js, and
// sold through the same wallet). paint.js's paints stay the source of what
// each one is; this is the source of what each one costs. The design: docs/superpowers/specs/2026-10-07-multiplayer-economy-design.md,
// Part 2.
//
// An item: { key, id, kind ('paint'), slot, name, price
// (credits), needs, from, stock }. needs is any of { achievement (an id in
// Achievements.jsx), level (economy.js's, 2…11), standing: { side (sides.js),
// axis, level (standing.js's level names) }, rank: { side (galaxy/sides.js),
// id (galaxy/ranks.js) }, skill (a node of the skill tree's, SKILL_NODES) }.
// from is the universe an item belongs to ('starwars', 'rickmorty',
// 'breakingbad', 'galaxy', 'universe' (the map's own worlds), or null for anyone's),
// for the shop to group by. Stock is free, needs nothing and is always
// owned. The key is the kind, slot and id together ('paint:paint:portal'),
// as saves made when the hangar sold parts too keep it.
//
// Pure data, tested in Node: economy.js sells by it and Hangar.jsx shows it.

import { ACHIEVEMENTS } from '../Achievements';
import { SIDES as WAR_SIDES } from '../galaxy/sides';
import { RANKS } from '../galaxy/ranks';
import { PAINTS, STOCK } from './paint';
import { WHO } from './standing';
import { goodName } from './market/goods';

const PAINT_PRICE = 150;

// The new paints to earn in each universe, priced and locked by hand.
const NEW = {
  'paint:paint:rebel': { price: 300, from: 'galaxy', needs: { rank: { side: 'rebel', id: 'flight-cadet' } } },
  'paint:paint:imperial': { price: 300, from: 'galaxy', needs: { rank: { side: 'empire', id: 'ensign' } } },
  'paint:paint:redsquadron': { price: 600, from: 'galaxy', needs: { rank: { side: 'rebel', id: 'flight-leader' } } },
  'paint:paint:citadel': { price: 500, from: 'rickmorty', needs: { standing: { side: 'rickmorty', axis: 'law', level: 'trusted' } } },
  'paint:paint:pollos': { price: 500, from: 'breakingbad', needs: { standing: { side: 'breakingbad', axis: 'civil', level: 'hero' } } },
  'paint:paint:huttgold': { price: 1200, from: 'galaxy', needs: { level: 8 } },
};
// the skill tree's nodes a need may name, as the tree names them (hangar/
// skills/tree.js's: its test holds the two to each other)
export const SKILL_NODES = { 'u-seismic': 'Seismic charge', 'u-darkmatter': 'Concentrated dark matter', 'u-crystal': 'Blue sky cluster', 'u-energon': 'Energon arc' };

export const keyOf = (kind, slot, id) => `${kind}:${slot}:${id}`;

const entry = (kind, slot, it, stock, price) => {
  const key = keyOf(kind, slot, it.id);
  const own = NEW[key];
  const lockOf = it.achievement ? { achievement: it.achievement } : {};
  const needs = { ...lockOf, ...(own?.needs ?? {}) };
  return { key, id: it.id, kind, slot, name: it.name, price: stock ? 0 : (own?.price ?? price), needs: stock ? {} : needs, from: own?.from ?? null, stock };
};

const ITEMS = PAINTS.map((p) => entry('paint', 'paint', p, p.id === STOCK, PAINT_PRICE));

export const CATALOG = Object.freeze(Object.fromEntries(ITEMS.map((item) => [item.key, Object.freeze(item)])));

// The item for a paint (or a ship's tier, ships/tiers.js), or null for an id it doesn't know.
export const itemFor = (kind, slot, id) => (Object.hasOwn(CATALOG, keyOf(kind, slot, id)) ? CATALOG[keyOf(kind, slot, id)] : null);

// The price by key, or by a bare id when only one item has it (null otherwise).
export function priceOf(keyOrId) {
  if (Object.hasOwn(CATALOG, keyOrId)) return CATALOG[keyOrId].price;
  const found = ITEMS.filter((item) => item.id === keyOrId);
  return found.length === 1 ? found[0].price : null;
}

// the rares a ship's Mk IV and Mk V need (ships/tiers.js's RARE_OF), with
// where they're found: the market's goods (lane 2) are named the same
const RARE_NAME = { exotic: 'exotic matter', voidcrystal: 'void crystal', relics: 'relics', silk: 'nebula silk' };
// and the parts a Mk III to Mk V takes (ships/tiers.js's PART_OF), made at a station's works
const PART_NAME = { plating: 'hull plating', coils: 'drive coils', boards: 'control boards' };
// (where each comes from, said after its name)
const GOOD_WHERE = Object.freeze({
  ...Object.fromEntries(Object.keys(RARE_NAME).flatMap((id) => [[id, '(found 10 or more sectors out)'], [`${id}-pure`, '(found 25 or more sectors out)']])),
  ...Object.fromEntries(Object.keys(PART_NAME).map((id) => [id, '(made at a station’s works)'])),
});
export const GOOD_NAME = Object.freeze({
  ...Object.fromEntries(Object.entries(RARE_NAME).flatMap(([id, name]) => [[id, `${name} ${GOOD_WHERE[id]}`], [`${id}-pure`, `pure ${name} ${GOOD_WHERE[`${id}-pure`]}`]])),
  ...Object.fromEntries(Object.entries(PART_NAME).map(([id, name]) => [id, `${name} ${GOOD_WHERE[id]}`])),
});
// a lock's goods for their count: '2 void crystals (found …)', '1 drive coil (made …)' (market/goods.js's goodName)
const bringOf = (id, n) => (Object.hasOwn(GOOD_WHERE, id) ? `${n} ${goodName(id, n).toLowerCase()} ${GOOD_WHERE[id]}` : `${n} of what it needs`);

// what being at each standing level is, as the start of a sentence
const STANDING_VERB = { trusted: 'be trusted by', hero: 'be a hero to', friend: 'be a friend to', suspect: 'be a suspect to', wanted: 'be wanted by', feared: 'be feared by' };
const an = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

function needSentences(needs) {
  const out = [];
  if (needs.achievement) out.push(`earn “${ACHIEVEMENTS[needs.achievement]?.name ?? 'an achievement'}”`);
  if (needs.level) out.push(`reach level ${needs.level}`);
  if (needs.standing) {
    const { side, axis, level } = needs.standing;
    out.push(`${STANDING_VERB[level] ?? 'stand well with'} ${WHO[side]?.[axis] ?? 'them'}`);
  }
  if (needs.rank) {
    const ladder = RANKS[needs.rank.side] ?? [];
    const rank = ladder.find((r) => r.id === needs.rank.id);
    const side = `the ${WAR_SIDES[needs.rank.side]?.short ?? 'side'}`;
    // the first rank is anyone's who swears: say so, rather than name a rank nobody earns
    out.push(rank && rank !== ladder[0] ? `fly as ${an(rank.name)} ${rank.name} for ${side}` : `swear to ${side} in the galaxy`);
  }
  if (needs.skill) out.push(`take “${SKILL_NODES[needs.skill] ?? 'its node'}” in the skill tree`);
  if (needs.owns) out.push('fit the tier before it');
  for (const [id, n] of Object.entries(needs.goods ?? {})) out.push(`bring ${bringOf(id, n)}`);
  return out;
}

// The hangar's sentence for what a lock needs: 'Reach level 5', 'Be
// trusted by the Federation', or two of them joined ('Reach level 3 and be
// trusted by the Empire'); '' for nothing.
export function needText(needs) {
  const s = needSentences(needs ?? {}).join(' and ');
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}
