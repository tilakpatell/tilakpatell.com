// The names the world says that aren't for the public repo: the King's own
// title, the people of the birthday video, the friend whose playlist it
// is and the family whose Tiffin House it is. They're carried inside the sealed value (`names`, ./sealed.json, made
// by scripts/dickansh-seal.mjs) and set here as the world opens, before
// anything is drawn; until then, and for any key the sealed value doesn't
// have, each says its neutral default below. Nothing private is in the code.
//
// setNames(names) — from the opened value (anything not a string is dropped)
// nameOf(key, fallback?) → the sealed name, else fallback, else the default
// upper(key) → the same in capitals, for the signs

export const DEFAULTS = {
  king: 'King Dickansh', // his title: the plate over his head, the big name of the entry, the throne's neon, the cutout, the dosa game's last guest
  kingTe: 'మహారాజు', // the same in Telugu: the throne's neon, the cutout, the fans' flex
  nick: 'Dickansh', // the bare name the fans shout: "JAI …", "…’s cousin" at the dosa stall
  neon: '', // the rave's neon over the throne, its first line (… IN THE HOUSE); empty: the title
  birthday: 'Dickansh’s 16th birthday', // the birthday video's title: the wall's still, the watch card
  birthdayShort: 'Dickansh’s 16th', // the same, short: the reel's player
  playlist: 'Dickansh’s playlist', // the party's playlist, as the music card names it
  playlistBy: 'a friend', // whose playlist it is
  speech: 'His graduation speech', // the speech that comes in over the music: its player's title
  speechNote: 'at graduation', // the line beside “His speech” on its card
  house: 'Dickansh’s', // the Tiffin Room's name on its board and its logo, before TIFFIN ROOM
  houseTe: 'డికాంశ్', // the same in Telugu, before టిఫిన్ రూమ్
  family: 'Dickansh', // whose own the Tiffin House is: the Owner rank's achievement
};

let names = {};

export function setNames(value) {
  names = {};
  if (!value || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value)) if (typeof v === 'string' && v.trim()) names[k] = v.trim();
}

export function nameOf(key, fallback) {
  return names[key] ?? fallback ?? DEFAULTS[key] ?? '';
}

export const upper = (key, fallback) => nameOf(key, fallback).toUpperCase();
