// The Skills tab's words (SkillsTab.jsx shows them): the tree a branch at a
// time, in four tiers (the rules' rows 1 to 4), and each skill as a card:
// what it costs, what it does in words and in numbers, and what it needs
// (or that it's taken). Pure, tested.
//
//   columnsOf() → [{ branch, label, about, rows: [[id, …] × 4] }]
//   nodeCard(id, nodes, can, free?) → { id, name, line, cost, points, state, says, chips, from }
//     state: 'taken' | 'open' | 'parent' | 'key' | 'points' | 'soon'
//     (`can`: useSkills().can(id), the rules' canTake; `free`: the points
//     to spend, which says how many more a skill out of reach wants)
//   effectChips(id) → [{ amount, what }]: what a skill changes, in the
//     Shipyard's words for the same numbers ("+10%", "Boost"); a unique
//     weapon's and a lent pair of powers' say what they open
//   tiersOf(column, nodes, can, free?) → [{ row, open, done, says, cards }]: a
//     tier is open from the start (the first) or once any one of the tier
//     above is taken; done once one of its own is
//   branchSum(column, nodes, can) → { spent, total, ready (skills to take now) }
//   resetLabel(cost) → the reset button's words
//   HEX: a skill's hexagon, its points in a 48 px box

import { ADDERS } from './skills/rules';
import { BRANCHES, BRANCH_LABEL, KEY_LABEL, NODES } from './skills/tree';
import { priced } from '../../lib/money';

const ROWS = [1, 2, 3, 4];
const BRANCH_ABOUT = {
  flight: 'Speed, turning and staying alive in the ship',
  guns: 'The ship’s three lines, and its unique weapons',
  ground: 'On foot: health, aim, and the hand’s unique weapons',
  powers: 'The crew’s two powers, and other crews’ to borrow',
};

export function columnsOf() {
  const ids = Object.keys(NODES);
  return BRANCHES.map((branch) => ({
    branch,
    label: BRANCH_LABEL[branch],
    about: BRANCH_ABOUT[branch],
    rows: ROWS.map((row) => ids.filter((id) => NODES[id].branch === branch && NODES[id].row === row)),
  }));
}

// each effect's name, and how its number reads: an adder's share as a
// percentage, a count as more of a thing, a multiplier as its change, and a
// cadence (seconds between shots) as the fire rate it makes
const EFFECT = {
  boost: 'Boost',
  accel: 'Acceleration',
  cruise: 'Cruise',
  agility: 'Agility',
  level: 'Self-levelling',
  ammo: 'Ordnance round',
  shots: 'Secondary shot',
  regen: 'Shield recharge',
  armor: 'Damage taken',
  jump: 'Jump charge time',
  cadence: 'Primary fire rate',
  reload: 'Ordnance reload time',
  homing: 'Homing',
  life: 'Heavy round reach',
  health: 'Health',
  spread: 'Scatter',
  heat: 'Heat build-up',
  cool: 'Cooling',
  heal: 'Healing',
  damage: 'Damage to troops',
  charge: 'Big one’s charge rate',
  powerCool: 'Power cooldown',
  powerDur: 'Power length',
  pickup: 'Charge from pickups',
  bigPunch: 'Big one’s damage',
};
const COUNTS = ['ammo', 'shots'];
const pct = (v) => `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`;
const amountOf = (key, v) => (COUNTS.includes(key) ? `+${v}` : ADDERS.includes(key) ? pct(v) : key === 'cadence' ? pct(1 / v - 1) : pct(v - 1));

export function effectChips(id) {
  const n = NODES[id];
  if (!n) return [];
  if (n.arms) return [{ amount: 'Opens', what: 'a unique weapon' }];
  if (n.borrows) return [{ amount: 'Lends', what: 'two powers to any ship' }];
  return Object.entries(n.does ?? {}).map(([key, v]) => ({ amount: amountOf(key, v), what: EFFECT[key] ?? key }));
}

const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;
const SAYS = {
  taken: () => 'Taken',
  open: () => 'Take it',
  parent: (n) => `Take one from tier ${n.row - 1} first`,
  key: (n) => `Needs an achievement from ${KEY_LABEL[n.key] ?? 'another universe'}`,
  points: (n, free) => (Number.isFinite(free) && free < n.cost ? `Needs ${plural(n.cost - Math.max(0, free), 'more point')}` : 'Short of points'),
  soon: () => 'Not here yet',
};

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export function nodeCard(id, nodes, can, free = undefined) {
  const n = NODES[id];
  const state = nodes.includes(id) ? 'taken' : can?.ok ? 'open' : SAYS[can?.why] ? can.why : 'parent';
  return { id, name: n.name, line: n.line, cost: plural(n.cost, 'point'), points: n.cost, state, says: SAYS[state](n, free), chips: effectChips(id), from: n.key ? cap(KEY_LABEL[n.key]) : null };
}

export function tiersOf(column, nodes, can, free = undefined) {
  const taken = new Set(nodes);
  return column.rows.map((ids, i) => {
    const row = i + 1;
    const open = row === 1 || column.rows[i - 1].some((id) => taken.has(id));
    const done = ids.some((id) => taken.has(id));
    const says = row === 1 ? 'Open from the start' : open ? 'Open' : `Needs one from tier ${row - 1}`;
    return { row, open, done, says, cards: ids.map((id) => nodeCard(id, nodes, can(id), free)) };
  });
}

export function branchSum(column, nodes, can) {
  const ids = column.rows.flat();
  const spent = ids.filter((id) => nodes.includes(id)).reduce((s, id) => s + NODES[id].cost, 0);
  const total = ids.reduce((s, id) => s + NODES[id].cost, 0);
  return { spent, total, ready: ids.filter((id) => can(id)?.ok).length };
}

export const resetLabel = (cost) => (cost > 0 ? `Reset the tree · ${priced(cost)}` : 'Reset the tree (free this once)');

export const HEX = '13,2 35,2 46,24 35,46 13,46 2,24';
