// The Hangar's Crew and Arms, as plain rules: each ship's two, and a crew
// member's card as their style has them (lib/crew/crewStyle.js's tp-crew,
// checked against the galaxy's tables, as its worlds check it): their name,
// the outfit, the blade (a Jedi's), the gun in their hand (anyone else's;
// their own when nothing they can carry is picked) and a line about them.
// Pure, tested.
//
//   crewOf(ship) → [who, who]
//   carries(who, gun, arms) → boolean      a gun they may have in their hand
//   gunOf(who, style, arms) → a gun's id, or null for a Jedi or Artoo
//   cardOf(who, style, arms) → { name, outfit, blade: { hex, color, hilt } | null, gun, line }
// (`arms`: the skill tree's unique weapons opened, its fx.arms: a unique gun
// is theirs to carry only while its node is taken)

import { HAND_WEAPONS, HILTS, SABER_COLORS, heroById, pickableWith, skinsOf } from '../galaxy/shared/arms';

const CREWS = { cruiser: ['rick', 'morty'], rv: ['walt', 'jesse'], xwing: ['luke', 'artoo'], falcon: ['han', 'chewie'], destroyer: ['vader', 'officer'] };
export const crewOf = (ship) => CREWS[ship] ?? [];

// (Artoo isn't one of the galaxy's heroes: no body to dress, nothing in his hand but a shock prod;
// nor is the officer of the Star Destroyer's bridge, who walks behind Vader in the uniform he was issued)
const ARTOO = { name: 'R2-D2', blurb: 'An astromech who has saved the galaxy more times than anyone has thanked him for. Flies in the X-wing’s socket.' };
const OFFICER = { name: 'Admiral Piett', blurb: 'The officer of the Star Destroyer’s bridge: correct, dry and very careful. He wears the uniform and carries the sidearm the Navy gave him.' };
const PLAIN = { artoo: ARTOO, officer: OFFICER };

const jedi = (who) => heroById(who)?.weapon === 'saber';
export const carries = (who, gun, arms = []) => {
  const own = heroById(who)?.weapon;
  if (!own || own === 'saber' || !HAND_WEAPONS[gun]) return false;
  return gun === own || pickableWith(arms).includes(gun);
};
export function gunOf(who, style, arms = []) {
  const hero = heroById(who);
  if (!hero || jedi(who)) return null;
  return carries(who, style?.gun, arms) ? style.gun : hero.weapon;
}

export function cardOf(who, style = {}, arms = []) {
  const hero = heroById(who);
  if (!hero) return { name: PLAIN[who]?.name ?? who, outfit: null, blade: null, gun: null, line: PLAIN[who]?.blurb ?? '' };
  const looks = skinsOf(who);
  const outfit = (looks.find((l) => l.id === style.skin) ?? looks[0])?.name ?? null;
  let blade = null;
  if (jedi(who)) {
    const color = SABER_COLORS.find((c) => c.id === style.saber?.color) ?? SABER_COLORS.find((c) => c.id === hero.saber?.color) ?? SABER_COLORS[0];
    const hilt = HILTS.find((h) => h.id === style.saber?.hilt) ?? HILTS.find((h) => h.id === hero.saber?.hilt) ?? HILTS[0];
    blade = { hex: color.hex, color: color.name, hilt: hilt.name };
  }
  const gun = gunOf(who, style, arms);
  return { name: hero.name, outfit, blade, gun: gun ? HAND_WEAPONS[gun].name : null, line: hero.blurb };
}
