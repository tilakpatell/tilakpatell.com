// Whose space it is, out in the generated universe. Pure, tested in Node.
//
// Every generated system has a faction (the generator's FACTIONS, or one
// of a sector's own, '<sector id>:f<k>'). Three of them are the authored
// sides': a system the Empire holds has the Star Wars side's hunters,
// traffic and law, whoever's flying, as the Rick and Morty sector has the
// Rick and Morty side's (sides.js's sideAt, crewAt and lawAt read it).
//
// HOLDERS: { [faction id]: side id }
// holderOf(faction) → { id, name, side, lawful, own } | null:
//   an authored side's faction: its side, lawful;
//   'independent': no side and nobody's law (no inspectors, no police);
//   a faction of its own: no side but lawful, so the crew's own side's
//   ships and law fly there, as they do today; no faction: null
// HERE: how near a system takes the space (in) and how far it lets go (out),
//   past its reach
// createHere() → { update(zones, at, { core }) → { system, holder }, system, holder, reset() }
//   zones: what's round the ship (only those with what: 'system' count, by
//   their id, at, reach and faction); at: [x, y, z]. core: a hand-made
//   region or the Rick and Morty pocket, nobody's, and the last holder is
//   forgotten there.
//   A system holds you till you're past its reach + HERE.out; then the
//   nearest within its reach + HERE.in takes over, else nobody's system,
//   but the last one's law: deep space between systems keeps it. Flown
//   right into another system (inside its reach, not the held one's), that
//   one takes over at once. The holder stays the same object while its
//   faction is the same, so === tells a change of whose space it is.

import { LINK } from '../regions';

export const HOLDERS = Object.freeze({ empire: 'starwars', federation: 'rickmorty', dea: 'breakingbad' });
export const HERE = Object.freeze({ in: LINK, out: 2 * LINK });

const INDEPENDENT = 'independent';

export function holderOf(faction) {
  if (!faction?.id) return null;
  const side = Object.hasOwn(HOLDERS, faction.id) ? HOLDERS[faction.id] : null;
  const free = faction.id === INDEPENDENT;
  return Object.freeze({ id: faction.id, name: faction.name ?? null, side, lawful: !free, own: !side && !free });
}

const far = (z, at) => Math.hypot(at[0] - z.at[0], (at[1] ?? 0) - (z.at[1] ?? 0), at[2] - z.at[2]);

export function createHere() {
  let system = null;
  let holder = null;

  const take = (next) => {
    system = next;
    if (!next) return; // (between systems: the last one's law)
    if (!holder || holder.id !== next.faction?.id) holder = holderOf(next.faction);
  };

  const update = (zones, at, { core = false } = {}) => {
    if (core) {
      system = null;
      holder = null;
      return { system, holder };
    }
    let held = null;
    let inside = null;
    let insideGap = 0;
    let nearest = null;
    let nearestGap = HERE.in;
    for (const z of zones ?? []) {
      if (z?.what !== 'system') continue;
      const gap = far(z, at) - z.reach;
      if (system && z.id === system.id) held = z;
      else if (gap <= insideGap) {
        inside = z;
        insideGap = gap;
      }
      if (gap <= nearestGap) {
        nearest = z;
        nearestGap = gap;
      }
    }
    if (system) {
      const now = held ?? system; // (its sector not at hand: systems don't move)
      const d = far(now, at);
      if (d <= now.reach + HERE.out) {
        take(inside && d > now.reach ? inside : now);
        return { system, holder };
      }
    }
    take(nearest);
    return { system, holder };
  };

  return {
    update,
    get system() {
      return system;
    },
    get holder() {
      return holder;
    },
    reset() {
      system = null;
      holder = null;
    },
  };
}
