// The places Cybertron's world has, by id, and every mission in one list
// (each told which area it's played in: its own `area`, or its giver's).

import { BASE } from './base';
import { IACON } from './iacon';
import { JASPER } from './jasper';
import { KAON } from './kaon';

export const AREAS = { iacon: IACON, base: BASE, jasper: JASPER, kaon: KAON };

export const areaOf = (id) => AREAS[id] ?? IACON;

export const MISSIONS = Object.values(AREAS).flatMap((a) => (a.missions ?? []).map((m) => ({ ...m, area: m.area ?? a.id, from: a.id })));

export const missionById = (id) => MISSIONS.find((m) => m.id === id) ?? null;

// The bridge to take in `from` on the way to `to`, by the fewest bridges, or
// null where none goes (the other side's capital: it is picked, not walked to)
// (the places never move: each answer is worked out once)
const ways = new Map();
export function wayTo(from, to) {
  const k = `${from}>${to}`;
  if (!ways.has(k)) ways.set(k, findWay(from, to));
  return ways.get(k);
}

function findWay(from, to) {
  if (from === to || !AREAS[from] || !AREAS[to]) return null;
  const seen = new Set([from]);
  let edge = (AREAS[from].exits ?? []).map((x) => [x, x.to]);
  while (edge.length) {
    const next = [];
    for (const [first, at] of edge) {
      if (at === to) return first;
      if (seen.has(at)) continue;
      seen.add(at);
      for (const x of AREAS[at]?.exits ?? []) next.push([first, x.to]);
    }
    edge = next;
  }
  return null;
}
