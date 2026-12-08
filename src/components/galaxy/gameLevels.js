// The worlds bf2-web's engine plays (docs/decisions/2026-10-29-battlefront-is-
// bf2-webs-engine.md), as its build lists them (lib/bf2web/levels.js's
// ENGINE_WORLDS: Hoth's alone today). Such a world has two ways down, and the
// galaxy asks which, side by side, as you land on it or fly into it
// (docs/decisions/2026-11-30-the-way-down-asks.md; LandChoice.jsx,
// landChoice.js): the engine's menu over the game's own level
// (`/battlefront/<level>`), with nothing of the galaxy's surface fetched or
// built on the way, or the open world, the galaxy's own surface of it in free
// roam. The site's own missions there are withheld
// (surface/missions/index.js's missionOf): the engine's round is its battle.
// The address is written out here, with the way back to this world in its
// `from`, because a world does not import another world's files;
// src/pages/battlefrontRoutes.test.js holds each row to the Battlefront
// route. Pure but for the build's record.
//
//   gameMenuFor(system) → the engine's address, or null for a world that lands on its surface
//   freeRoamOnly(system) → true for a world the engine plays: its surface is free roam alone
//   wayDown(system, district, { free }) → { to, game }: where a way down leads
//                                          (free: the surface's free roam, an engine world's open world)
//   waysDown(system) → { battlefront, world }: the two addresses a world the engine plays is asked between,
//                      or null for a world with the one way down
//   groundBattle(systemRow) → where a world's battle is fought on the ground, or null (none on a closed world)
//
// Three kinds of world (docs/decisions/2026-12-08-the-battlefront-worlds-go-to-the-engine.md): the engine's,
// whose every way down is the engine; a closed one, built on one of the 2017 game's levels the engine doesn't
// play yet (its site's `level`), which nothing lands on until it does; and a world, hand-made, landed on as ever.
//
//   MAP_WORLDS               the worlds whose site is built on a level (surface/sites/sites.test.js holds it to them)
//   landKind(id, { engine }) → 'engine' | 'closed' | 'world' (engine: the worlds the engine plays, ENGINE_WORLDS)
//   surfaceTo(id)            → where a typed /galaxy/<id>/surface goes instead: the engine, the orbit, or null
//   groundOpen(to)           → false for a link to the surface of a world that isn't a `world`

import { ENGINE_WORLDS } from '../../lib/bf2web/levels.js'; // (with its extension: the prerender reads this file in Node)

export const GAME_MENU = Object.fromEntries(ENGINE_WORLDS.map((w) => [w, `/battlefront/${w}?from=${encodeURIComponent(`/galaxy/${w}`)}`]));

export const gameMenuFor = (system) => GAME_MENU[system] ?? null;

export const freeRoamOnly = (system) => Boolean(GAME_MENU[system]);

export function wayDown(system, district = null, { free = false } = {}) {
  const menu = free ? null : gameMenuFor(system);
  if (menu) return { to: menu, game: true };
  const query = [district && `district=${encodeURIComponent(district)}`, free && 'mode=free'].filter(Boolean).join('&');
  return { to: `/galaxy/${system}/surface${query ? `?${query}` : ''}`, game: false };
}

export function waysDown(system) {
  const battlefront = gameMenuFor(system);
  return battlefront ? { battlefront, world: wayDown(system, null, { free: true }).to } : null;
}

// Where the battle on a world is fought on the ground (the war card's link):
// the engine for a world it plays, else the assault its briefing lists
// (systems.js's `game.also`), else nowhere. Takes the system's row, since
// systems.js reads this file.
export const groundBattle = (system) => (system && landKind(system.id) !== 'closed' ? (gameMenuFor(system.id) ?? system.game?.also?.find((a) => a.id === 'assault' && a.to)?.to ?? null) : null);

// (written out here, as GAME_MENU is: this file is read in Node and imports no site)
export const MAP_WORLDS = ['tatooine', 'hoth', 'endor', 'kashyyyk', 'naboo', 'kamino', 'geonosis', 'scarif', 'bespin', 'kessel'];

export function landKind(id, { engine = ENGINE_WORLDS } = {}) {
  if (engine.includes(id)) return 'engine';
  return MAP_WORLDS.includes(id) ? 'closed' : 'world';
}

export function surfaceTo(id) {
  const kind = landKind(id);
  if (kind === 'engine') return gameMenuFor(id);
  return kind === 'closed' ? `/galaxy/${id}` : null;
}

const SURFACE = /^\/galaxy\/([^/?#]+)\/surface(?:[/?#]|$)/;
export function groundOpen(to) {
  const m = typeof to === 'string' ? SURFACE.exec(to) : null;
  return !m || landKind(m[1]) === 'world';
}
