// The universe's HUD wears a character (the owner, 2026-12-07: “the ship you
// fly BUT if we enter a specific region it shifts (glitches like matrix) and
// shifts it to be like the theme of the world/region it’s near … this is for
// gui and menus and stuff”). Pure, tested in Node: HudShift.jsx puts the
// answer on <html> and plays the shift; skins.css and frames.css draw each skin.
//
// The skin is the ship's dress (menu/dress.js: the cruiser, the X-wing, the
// Falcon, the RV; the house look with no ship), until the ship is in a
// hand-made world's region: then it's that world's, the nearest one's
// (a region holds a few: Hero Reach has Avengers HQ, Invincible and
// Cybertron). At your own crew's world your ship's dress stays; another
// crew's world wears that crew's ship (the Falcon at C-137 is in the
// cruiser's green). With no ship, the place the camera is at decides.
//
// In a region is regions.js's reckoning: within LINK of a world's reach
// (its sphere of the map). Out again a quarter further on, so a ship on the
// line doesn't flicker; from one world to another only once the other is
// SWITCH nearer. The Curve's pocket (layout.js's rickmorty sector) is Rick
// and Morty's all through.
//
// worldNear({ x, y, z }, was?) → a hand-made world's id, or null
// hudSkin({ ship, world }) → { skin, corners, world }
//   skin: one of SKINS; corners: index.css's look (decisions/2026-12-07-corners-by-character.md)
// rainColumns(width, rand?) → the shift's rain, [{ key, text, head, delay, fall }] (HudShift.jsx draws it)
// SHIFT: the shift, { outMs, inMs, lit, faint }; PARTS: what it fades (HudShift.jsx plays it)
// shiftFor({ busy, settling, same }) → what a new skin asked for does: 'none', 'now', 'shift' or 'wait'

import { POSITIONS, REACH, mapSectorOf } from './layout';
import { LINK } from './regions';
import { UNIVERSES } from './universes';
import { dressFor } from './menu/dress';
import { routeCorners } from '../../theme/themes';

export const NEAR = LINK;
export const NEAR_LEAVE = LINK * 1.25;
const SWITCH = 600;

// the crews' own worlds
export const SHIP_WORLD = Object.freeze({ cruiser: 'rickmorty', xwing: 'starwars', falcon: 'starwars', rv: 'breakingbad' });

// each hand-made world's skin: a crew's ship where the world is a crew's
export const WORLD_SKIN = Object.freeze({
  rickmorty: 'cruiser',
  starwars: 'xwing',
  breakingbad: 'rv',
  middleearth: 'shire',
  potter: 'hogwarts',
  marvel: 'stark',
  invincible: 'invincible',
  transformers: 'cybertron',
  office: 'office',
  caribbean: 'tortuga',
  travel: 'earth',
  music: 'stage',
  gaming: 'arcade',
});

const FANDOMS = UNIVERSES.filter((u) => u.kind === 'fandom');
const ROUTE_OF = Object.fromEntries(FANDOMS.map((u) => [u.id, u.to]));

export const SKINS = ['house', 'cruiser', 'xwing', 'falcon', 'rv', ...new Set(Object.values(WORLD_SKIN).filter((s) => !['cruiser', 'xwing', 'rv'].includes(s)))];
// the skins only a world wears: the menu in one is drawn by the skin (a ship's
// dress draws its own, menu/dresses.css), FlightMenu.jsx's .fm-skinned
export const WORLD_SKINS = SKINS.filter((s) => s !== 'house' && !(s in SHIP_WORLD));

// a skin's corners: a world's are its address's; a ship's its fandom's
// (round only Rick and Morty's); the music room, which has no game look, soft
const OWN_CORNERS = { house: 'tight', cruiser: 'round', xwing: 'hairline', falcon: 'hairline', rv: 'tight', stage: 'soft' };
export const SKIN_CORNERS = Object.freeze(
  Object.fromEntries(
    SKINS.map((skin) => {
      const world = Object.keys(WORLD_SKIN).find((w) => WORLD_SKIN[w] === skin);
      return [skin, OWN_CORNERS[skin] ?? routeCorners(ROUTE_OF[world]) ?? 'tight'];
    }),
  ),
);

// whose faces a skin borrows (ThemeProvider's loaders, theme/themeFonts.js), or null for the site's own
// (the ships' dresses bring their own faces: menu/dresses.css)
export const SKIN_FONTS = Object.freeze({
  house: null,
  cruiser: 'portal',
  xwing: null,
  falcon: null,
  rv: 'dunder',
  shire: 'shire',
  hogwarts: 'shire',
  stark: 'stark',
  invincible: 'stark',
  cybertron: 'optimus',
  office: 'dunder',
  tortuga: 'tortuga',
  earth: null,
  stage: 'raga',
  arcade: 'arcade',
});

export function worldNear(pos, was = null) {
  if (!pos || ![pos.x, pos.y, pos.z].every(Number.isFinite)) return null;
  if (mapSectorOf(pos.x, pos.y, pos.z) === 'rickmorty') return 'rickmorty';
  let best = null;
  let bestGap = Infinity;
  let wasGap = Infinity;
  for (const { id } of FANDOMS) {
    const at = POSITIONS[id];
    if (!at) continue;
    const gap = Math.hypot(pos.x - at[0], pos.y - at[1], pos.z - at[2]) - REACH[id];
    if (gap < bestGap) {
      bestGap = gap;
      best = id;
    }
    if (id === was) wasGap = gap;
  }
  const stays = was && wasGap <= NEAR_LEAVE;
  if (stays && !(best !== was && bestGap <= NEAR && bestGap < wasGap - SWITCH)) return was;
  return bestGap <= NEAR ? best : null;
}

export function hudSkin({ ship = null, world = null } = {}) {
  const own = dressFor(ship);
  const there = world && WORLD_SKIN[world] ? world : null;
  const skin = there && SHIP_WORLD[ship] !== there ? WORLD_SKIN[there] : own;
  return { skin, corners: SKIN_CORNERS[skin], world: there };
}

const GLYPHS = '0123456789ABCDEFΞΣΛΔΨΩ=+*<>:|';

// the rain's columns, one every 36 px: a string of glyphs falling, a bright
// glyph at its head, each at its own pace and start
// The shift is a dissolve, not a cut (the owner: “make the transition to the
// new region theme smooth, not abrupt”): the HUD's parts (PARTS) ease down
// to a glimmer (lit to faint, outMs) through a fall of code, the new skin is
// put on, and they come back up in it (inMs). Each step waits for the one
// before: the swap for the parts to be faint, the way back for the swap, so
// a page busy loading a world holds the HUD faint longer, never swaps it
// lit. With reduced motion there's no shift: the new skin goes straight on.
export const SHIFT = Object.freeze({ outMs: 560, inMs: 760, lit: 'opacity(1) blur(0px) brightness(1)', faint: 'opacity(0.06) blur(3px) brightness(1.5)' });
// (the kit's HUD, the top row, the labels, the cluster and the hold, the
// comms, the prompts, the notes, the menu if it's up, and the nav map on its
// own; skins.css eases their colours over with the same list)
export const PARTS = Object.freeze(['.hud', '.universe-toprow', '.universe-labels', '.universe-cluster', '.universe-cargo', '.universe-comms', '.universe-prompt', '.universe-hint', '.universe-earn', '.hud-pause-tabs', '.hud-pause-panel', '.navmap:not([data-embedded])']);

// A new skin asked for: the one shown already ('none'); on at once while the
// map is coming up ('now'); a shift ('shift'); or, with one under way, it
// waits ('wait'): the swap ahead takes the newest, or, past it, another
// shift follows once this one is done. So a ship crossing two regions at
// speed never cuts a shift short or swaps with the HUD lit.
export function shiftFor({ busy = false, settling = false, same = false }) {
  if (busy) return 'wait';
  if (same) return 'none';
  return settling ? 'now' : 'shift';
}

export function rainColumns(width, rand = Math.random) {
  const n = Math.max(8, Math.round(width / 36));
  const glyph = () => GLYPHS[Math.floor(rand() * GLYPHS.length)];
  return Array.from({ length: n }, (_, i) => ({
    key: i,
    text: Array.from({ length: 10 + Math.floor(rand() * 16) }, glyph).join('\n'),
    head: glyph(),
    delay: Math.round(rand() * 320),
    fall: 0.75 + rand() * 0.4,
  }));
}
