// A pilot can meet a civilian or customs vessel already circling a port.
// The port's live centre and the shared universe clock put it on the same
// course whether the pilot comes towards it, turns away or comes back.
import { fold, hash64 } from '../../../lib/space/hash64';
import { seeded } from '../../../lib/seeded';
import { NPC, apart } from './brains/common';

const RIM = 12;
const HEIGHT = 8;
const CLEAR = 2;
const ESTABLISHED = new Set(['merchant', 'inspector', 'informant', 'tagalong', 'trickster']);
export const onWatch = (npc) => ESTABLISHED.has(npc.brain);

// The merchant brain reads the live centre through x, y, z as its port moves.
export const npcStation = (p) => ({
  id: p.id,
  r: p.size ?? p.r ?? p.reach, // (a station that is its own hangar is met by a smaller ball than the room round it: ship.js)
  at: { get x() { return p.at[0]; }, get y() { return p.at[1]; }, get z() { return p.at[2]; } },
});

export function watchPose(route, time, at = {}, vel = {}) {
  const { host, radius, speed, phase } = route;
  const angle = phase + time * speed / radius;
  const x = Math.cos(angle);
  const z = Math.sin(angle);
  at.x = host.at[0] + radius * x;
  at.y = host.at[1] + HEIGHT;
  at.z = host.at[2] + radius * z;
  vel.x = -speed * z;
  vel.y = 0;
  vel.z = speed * x;
  return { at, vel };
}

// An entire circuit clear of the solids, including the far side of its port.
function room(host, radius, solids) {
  for (const solid of solids) {
    const side = Math.hypot(solid.at[0] - host.at[0], solid.at[2] - host.at[2]);
    if (Math.hypot(side - radius, solid.at[1] - host.at[1] - HEIGHT) < solid.r + CLEAR) return false;
  }
  return true;
}

export function portWatch(npc, ship, ports, time, solids) {
  let nearest = NPC.far;
  let chosen = null;
  for (const host of ports) {
    // Generated planets carry snapshot positions; stations and rigs stay put.
    // Hand-made worlds have live centres which move with their orbit.
    if (host.what === 'planet') continue;
    const radius = host.reach + RIM;
    if (Math.hypot(ship.x - host.at[0], ship.y - host.at[1], ship.z - host.at[2]) > NPC.far + radius + HEIGHT) continue;
    const rand = seeded(fold(hash64(host.id, npc.id)));
    const speed = npc.stats.speed * 0.4;
    const route = { host, radius, speed, phase: rand() * 2 * Math.PI };
    const distance = apart(ship, watchPose(route, time).at);
    if (distance <= NPC.seen || distance >= nearest || !room(host, radius, solids)) continue;
    chosen = route;
    nearest = distance;
  }
  return chosen;
}

export function addVisitor(npcs, npc, ship, ports, time, solids, spot) {
  if (!npc) return null;
  if (onWatch(npc)) {
    const route = portWatch(npc, ship, ports, time, solids);
    return route ? npcs.add(npc, watchPose(route, time).at, { route, established: true }) : null;
  }
  const at = spot(ship);
  return at ? npcs.add(npc, at) : null;
}
