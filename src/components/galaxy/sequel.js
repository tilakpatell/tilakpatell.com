// What the sequel trilogy (Episodes VII to IX) and its era brought, that the
// site never shows: the owner's rule (docs/health/RULES.md). After Episode VI
// only The Mandalorian, Ahsoka, The Book of Boba Fett, Skeleton Crew and The
// Mandalorian and Grogu are in.
//
// Places, ships and people only the sequel era has. A place is matched in
// any case and as an id is spelt (jakku, ahchto, dqar), since none is an
// English word; a person, ship or order as it's written, capitalised: a
// lower-case “first order” is English, not the Order. Names that are also
// ordinary words or other people's (Rey, Finn, Hux, the Resistance,
// Supremacy, a battle mode of the 2017 game) are kept to the lists that read
// Star Wars lines alone (charted/index.test.js, lib/bf2017/strings.js). Pure.
//
// SEQUEL_PLACES: the worlds and stations, as the official atlas spells them
// SEQUEL_NAMES: the people, ships and orders
// SEQUEL: a regex matching a person, ship or order as a whole word, as written
// SEQUEL_PLACE: a regex matching a place as a whole word, in any case, or as an id spells it
// sequelIn(text) → the first of either in it, or null

export const SEQUEL_PLACES = Object.freeze([
  'Jakku',
  'Takodana',
  'D’Qar',
  "D'Qar",
  'Hosnian Prime',
  'Hosnian',
  'Ahch-To',
  'Crait',
  'Cantonica',
  'Canto Bight',
  'Exegol',
  'Pasaana',
  'Kijimi',
  'Kef Bir',
  'Ajan Kloss',
  'Batuu',
  'Black Spire Outpost',
  'Castilon',
  'Starkiller Base',
  'Ileenium',
]);

export const SEQUEL_NAMES = Object.freeze([
  'First Order',
  'Kylo Ren',
  'Snoke',
  'Poe Dameron',
  'BB-8',
  'Rose Tico',
  'Maz Kanata',
  'Phasma',
  'Starkiller',
  'Knights of Ren',
  'Sith Eternal',
  'Final Order',
]);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const whole = (alts, flags = '') => new RegExp(`(?<![\\w-])(${alts.map(escape).join('|')})(?![\\w-])`, flags);
const idOf = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
export const SEQUEL = whole(SEQUEL_NAMES);
export const SEQUEL_PLACE = whole([...new Set([...SEQUEL_PLACES, ...SEQUEL_PLACES.map(idOf)])], 'i');

export const sequelIn = (text) => {
  if (typeof text !== 'string') return null;
  const place = text.match(SEQUEL_PLACE);
  const name = text.match(SEQUEL);
  if (place && name) return place.index <= name.index ? place[1] : name[1];
  return (place ?? name)?.[1] ?? null;
};
