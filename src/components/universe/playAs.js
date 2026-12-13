// Who you play in each place's world as its page opens, so the way in can show the change from
// the ship's crew to them (jumps/WayCover.jsx). Each world opens behind its own player
// (docs/decisions/2026-12-03-every-world-opens-behind-the-one-you-play.md): Scranton behind
// Jim, C-137 and its moons behind Morty. A world with no one to play (the music courtyard,
// Middle-earth's study, Earth's plane in orbit, Dot Matrix's lad with no name) comes down with
// no card. A station is a page, flown into rather than come down into, and so is a world whose
// page is drawn flat (`PAGES`). Pure, tested.

const MORTY = 'Morty Smith';

export const PLAY_AS = Object.freeze({
  office: 'Jim Halpert',
  breakingbad: 'Walter White',
  transformers: 'Optimus Prime',
  marvel: 'Spider-Man',
  rickmorty: MORTY,
  caribbean: 'Captain Jack Sparrow',
  potter: 'A first-year',
  gazorpazorp: 'Rick Sanchez', // (the galaxy's ground, Rick out of the cruiser)
  squanch: MORTY,
  birdworld: MORTY,
  gearworld: MORTY,
  pluto: MORTY,
  snakeplanet: MORTY,
  nuptia: MORTY,
  resort: MORTY,
  cronenberg: MORTY,
  purge: MORTY,
});

// the worlds whose page is drawn flat: Invincible's is a comic's page
export const PAGES = Object.freeze(['invincible']);
// the worlds a crash brings down onto a flat page of their own (universes.js's `crashTo`),
// though a landing comes down into the world: Marvel's, onto the Doomsday page
export const CRASH_PAGES = Object.freeze(['marvel']);

// The way into a place's page (`crash`: flown in too fast, on to its `crashTo`): { how: 'page' | 'world', was (the crew's names, or null),
// as (who you become, or null), world (the place's name) }, or null for nowhere.
export function arrivalOf(u, { crew = null, crash = false } = {}) {
  if (!u) return null;
  const page = u.kind === 'core' || PAGES.includes(u.id) || (crash && CRASH_PAGES.includes(u.id) && Boolean(u.crashTo));
  return {
    how: page ? 'page' : 'world',
    was: crew?.label ?? null,
    as: page ? null : (PLAY_AS[u.id] ?? null),
    world: u.world ?? u.label,
  };
}
