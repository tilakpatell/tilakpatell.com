// The traffic a generated system keeps: how busy the space round the ship
// is, whose ships fly there and between which of its ports, from the
// nearest system's own traffic and faction. Pure (no React, DOM or
// three.js), tested in Node.
//
// Systems are about 19,000 apart, so most free flight is between them; the
// traffic there is the nearest one's, thinning the further out you are,
// not the crew's own side's as among the hand-made places.
//
// LIFE: { gap, small, least, portShare, ports }
//   gap, small  today's everyday spawn gaps (traffic.js: 1 to 3 s, a phone's
//               2.5 to 6), the busiest a system ever is, so a phone out
//               there spawns no faster than it does at home
//   least       the thinnest the traffic gets, 30,000 out (of the system's own)
//   portShare   how much of it flies between the system's ports (the rest
//               crosses the space round you)
//   ports       the most ports it flies between
// PORTS: what of a system's is a port, in order: its stations, then lane
//   4a's rigs, shipyards and fleets at anchor ('port' zones); then its planets
// trafficHere({ zones, at, core, holder, crew, budget, t, small }) → Here | null
//   zones: what's round the ship (zones.js); at: [x, y, z]; core: a
//   hand-made region or the Rick and Morty pocket, where today's traffic
//   flies (null, there only); holder: the law in force (holder.js's
//   createHere, with its hold over the line); crew: who you fly with;
//   budget: universe/budget.js's row; t: the shared clock (where the planets
//   are); small: a phone.
// Here = { system, side, density, gap, cap, ports, law }
//   system   the nearest system's zone (by how far `at` is past its reach);
//            null with none within ZONE.near (out past them all, or before a
//            far sector's systems are in), where the traffic is a thin one,
//            never the core's: the last holder's side's (the crew's with
//            none), at LIFE.least, between no ports
//   side     whose ships fly: that system's holder's side (sides.js's sideAt),
//            so between two systems the nearer one's
//   density  its traffic (0.05 to 1), all of it within its reach, thinning
//            to LIFE.least of it ZONE.near out (with no system, LIFE.least)
//   gap      [shortest, longest] seconds between groups: LIFE.gap (LIFE.small)
//            over the density, never under LIFE.least
//   cap      the groups its lanes keep up at once: the budget's traffic,
//            never under 1
//   ports    [{ id, what: 'station' | 'port' | 'planet', at, reach }], at
//            most LIFE.ports; a rig is its own system's though it lies past
//            the system's reach (its `system`); a planet where it is at t,
//            its reach 1.9 of its radius
//   law      whose law is on you (sides.js's lawAt): the law in force's
//            side's `law`, null in an independent system's hold

import { orbitAt } from '../../expanse/shared/gen';
import { lawAt, sideAt } from '../sides';
import { holderOf } from './holder';
import { ZONE, nearestOf } from './zones';

export const LIFE = Object.freeze({ gap: Object.freeze([1, 3]), small: Object.freeze([2.5, 6]), least: 0.15, portShare: 0.5, ports: 8 });
export const PORTS = Object.freeze(['station', 'port']);
const PLANET_REACH = 1.9; // (of its radius: beside a planet, clear of its rings)

const far = (a, b) => Math.hypot(a[0] - b[0], (a[1] ?? 0) - (b[1] ?? 0), a[2] - b[2]);

function portsOf(system, zones, t) {
  const out = [];
  for (const what of PORTS)
    for (const z of zones) {
      if (out.length === LIFE.ports) return out;
      if (z?.what === what && z.system === system.id) out.push({ id: z.id, what, at: z.at, reach: z.reach });
    }
  for (const p of system.row?.planets ?? []) {
    if (out.length === LIFE.ports) break;
    out.push({ id: p.id, what: 'planet', at: orbitAt(p, t), reach: PLANET_REACH * p.radius });
  }
  return out;
}

export function trafficHere({ zones, at, core = false, holder = null, crew = null, budget = null, t = 0, small = false }) {
  if (core || !at) return null;
  const nearest = nearestOf(zones, 'system', at);
  const past = nearest ? Math.max(0, far(nearest.at, at) - nearest.reach) : Infinity;
  const system = past > ZONE.near ? null : nearest;
  const density = system ? (system.traffic ?? 0) * Math.max(LIFE.least, 1 - past / ZONE.near) : LIFE.least;
  const busy = Math.max(LIFE.least, density);
  const [a, b] = small ? LIFE.small : LIFE.gap;
  return {
    system,
    side: sideAt(crew, 'main', system ? holderOf(system.faction) : holder),
    density,
    gap: [a / busy, b / busy],
    cap: Math.max(1, budget?.traffic ?? 1),
    ports: system ? portsOf(system, zones, t) : [],
    law: lawAt(crew, holder)?.law ?? null,
  };
}
