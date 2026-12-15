// The cloud lane's proof shots, the part that needs no browser: which views a
// run takes, of which world, and what each picture is called. Pure; tested in
// cloud-shots.test.mjs. scripts/astra-clouds-shots.mjs drives a page with it.
//
// A view: a site on a world (degrees), a height in km, a pitch from level
// (radians, up positive), the sun (its hour angle at the site in radians, 0 at
// noon, or `sunUp`, its height over the horizon in degrees, which the driver
// finds the hour for) and where the camera faces: a compass heading
// in radians, or 'toward' / 'away' / 'across' by the sun's own azimuth there.
// Every picture is named for what it shows; `old` is main's picture (every
// switch off), `new` the lane's (SWITCHES on).

const PELARA = 'u1:mw:0:2';
const FOREST = [-160.2, -28.2]; // broken cumulus at the survey's noon
const TAIGA = [-140.64, -47.8]; // under a deck
const TUNDRA = [-152.64, -49.75]; // in it at 2 km
export const SWITCHES = Object.freeze(['air', 'clouds']);
export const SETS = Object.freeze({ old: Object.freeze([]), new: SWITCHES });

export const VIEWS = Object.freeze([
  { name: 'orbit-noon', shows: 'the planet from orbit at noon: the decks, the fronts and the clear air between', at: PELARA, site: FOREST, h: 'orbit', sun: 0 },
  { name: 'above-the-deck-60km', shows: 'an overcast deck from 60 km, the judge\'s camera over the taiga', at: PELARA, site: TAIGA, h: 60, look: -0.45, sun: 0, face: 0 },
  { name: 'flight-over-cumulus-9km', shows: 'broken cumulus from flight height, across the sun: lit tops, shaded sides and their shadows on the ground', at: PELARA, site: FOREST, h: 9, look: -0.3, sunUp: 50, face: 'across' },
  { name: 'ground-looking-up', shows: 'cumulus from the ground at eye level, looking up at the bases with the sun behind the camera', at: PELARA, site: FOREST, h: 0.0017, look: 0.5, sunUp: 50, face: 'away' },
  { name: 'ground-horizon', shows: 'the ground at eye level, level with the horizon: the air between here and the far land', at: PELARA, site: FOREST, h: 0.0017, look: 0.03, sunUp: 50, face: 'across' },
  { name: 'inside-the-cloud-2km', shows: 'inside the deck at 2 km over the tundra', at: PELARA, site: TUNDRA, h: 2, look: -0.1, sun: 0, face: 0 },
  { name: 'low-sun-toward', shows: 'cumulus against a sun 8 degrees up: lit rims, dark bodies', at: PELARA, site: FOREST, h: 2.5, look: 0.05, sunUp: 8, face: 'toward' },
  { name: 'low-sun-away', shows: 'cumulus with a sun 8 degrees up behind the camera: the lit faces warm, the shade grey-violet', at: PELARA, site: FOREST, h: 2.5, look: 0.05, sunUp: 8, face: 'away' },
].map(Object.freeze));

/** Low's one round: the views every level must draw as the same cloud. */
export const LOW_VIEWS = Object.freeze(['flight-over-cumulus-9km', 'above-the-deck-60km']);

/** A list from the environment ("a,b"), or every name when it is empty; an unknown name is refused. */
export function pick(text, all, what) {
  const asked = String(text ?? '').split(',').map((v) => v.trim()).filter(Boolean);
  const unknown = asked.filter((v) => !all.includes(v));
  if (unknown.length) throw new Error(`${what}: no such ${unknown.join(', ')} (there are ${all.join(', ')})`);
  return asked.length ? asked : [...all];
}

/** The pictures a run takes, in order: old then new, Ultra, then Low once for the new picture. */
export function plan({ sets = Object.keys(SETS), views = VIEWS.map((v) => v.name), low = true } = {}) {
  const rows = [];
  for (const set of sets) for (const view of VIEWS.filter((v) => views.includes(v.name))) rows.push({ set, level: 'ultra', view, file: `${set}.${view.name}.ultra.png` });
  if (low) for (const set of sets.filter((s) => s === 'new')) for (const view of VIEWS.filter((v) => views.includes(v.name) && LOW_VIEWS.includes(v.name))) rows.push({ set, level: 'low', view, file: `${set}.${view.name}.low.png` });
  return rows;
}

/** A row's worlds grouped so a page loads a world and a site once: [{ set, at, site, rows }]. */
export function pages(rows) {
  const out = [];
  for (const row of rows) {
    const key = `${row.set}|${row.view.at}|${row.view.site.join(',')}`;
    let page = out.find((p) => p.key === key);
    if (!page) out.push((page = { key, set: row.set, at: row.view.at, site: row.view.site, rows: [] }));
    page.rows.push(row);
  }
  return out;
}

/** The compass heading (radians, north 0, east a quarter turn) a view faces, given the sun's azimuth at the site. */
export function headingOf(face, sunAzimuth) {
  if (typeof face === 'number') return face;
  if (face === 'toward') return sunAzimuth;
  if (face === 'away') return sunAzimuth + Math.PI;
  if (face === 'across') return sunAzimuth + Math.PI / 2;
  return 0;
}
