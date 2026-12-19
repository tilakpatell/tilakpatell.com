// The cloud lane's proof shots, the part that needs no browser: which views a
// run takes, of which world, and what each picture is called. Pure; tested in
// cloud-shots.test.mjs. scripts/astra-clouds-shots.mjs drives a page with it.
//
// A view: a site on a world (degrees), a height in km, a pitch from level
// (radians, up positive), the sun (its hour angle at the site in radians, 0 at
// noon, or `sunUp`, its height over the horizon in degrees, which the driver
// finds the hour for) and where the camera faces: a compass heading
// in radians, or 'toward' / 'away' / 'across' by the sun's own azimuth there.
// A weather view names what falls (`precip`, src/astra/precip.js's frame); a fog view
// its fog (`fog`, src/astra/fog.js's { perKm, depth, cover }, and `temp`, degrees C, for its ice); a storm
// front view its squall line (`squall`, src/astra/squall.js's { along, across, power }); a lightning view its flash
// (`lightning`, src/astra/bolt.js's { power, along }).
// Every picture is named for what it shows; `old` is main's picture (every
// switch off), `new` the lane's (SWITCHES on).

const PELARA = 'u1:mw:0:2';
const FOREST = [-160.2, -28.2]; // broken cumulus at the survey's noon
const TAIGA = [-140.64, -47.8]; // under a deck
const TUNDRA = [-152.64, -49.75]; // in it at 2 km
const DUNES = [-146.4, -27.18]; // the dune sea (src/astra/events.js's dust storm site)
export const SWITCHES = Object.freeze(['air', 'clouds']);
export const SETS = Object.freeze({ old: Object.freeze([]), new: SWITCHES });

export const VIEWS = Object.freeze([
  { name: 'orbit-noon', shows: 'the planet from orbit at noon: the decks, the fronts and the clear air between', at: PELARA, site: FOREST, h: 'orbit', sun: 0 },
  { name: 'above-the-deck-60km', shows: 'an overcast deck from 60 km, the judge\'s camera over the taiga', at: PELARA, site: TAIGA, h: 60, look: -0.45, sun: 0, face: 0 },
  { name: 'flight-over-cumulus-9km', shows: 'broken cumulus from flight height, across the sun: lit tops, shaded sides and their shadows on the ground', at: PELARA, site: FOREST, h: 9, look: -0.3, sunUp: 50, face: 'across' },
  { name: 'ground-looking-up', shows: 'cumulus from the ground at eye level, looking up at the bases with the sun behind the camera', at: PELARA, site: FOREST, h: 0.0017, look: 0.5, sunUp: 50, face: 'away' },
  { name: 'ground-horizon', shows: 'the ground at eye level, level with the horizon: the air between here and the far land', at: PELARA, site: FOREST, h: 0.0017, look: 0.03, sunUp: 50, face: 'across' },
  { name: 'inside-the-cloud-2km', shows: 'inside the deck at 2 km over the tundra', at: PELARA, site: TUNDRA, h: 2, look: -0.1, sun: 0, face: 0 },
  { name: 'low-sun-toward', shows: 'cumulus against a sun 8 degrees up: lit rims, dark bodies', at: PELARA, site: FOREST, h: 0.6, look: 0.12, sunUp: 8, face: 'toward' },
  { name: 'low-sun-away', shows: 'cumulus with a sun 8 degrees up behind the camera: the lit faces warm, the shade grey-violet', at: PELARA, site: FOREST, h: 0.6, look: 0.12, sunUp: 8, face: 'away' },
  // the weather: what falls, as a host with a forecast gives it (mm an hour of water, the share that is snow)
  { name: 'weather-rain-under-the-deck', shows: 'steady rain under the taiga\'s deck from 250 m: grey curtains, the far ground closing in a few km', at: PELARA, site: TAIGA, h: 0.25, look: 0.02, sun: 0.4, face: 'across', precip: { rate: 8, snow: 0 } },
  { name: 'weather-snow-on-the-tundra', shows: 'heavy snow on the tundra at eye level: the view closed to a few hundred metres', at: PELARA, site: TUNDRA, h: 0.0017, look: 0.02, sun: 0.4, face: 'across', precip: { rate: 2.5, snow: 1 } },
  { name: 'weather-showers-under-cumulus', shows: 'showers under broken cumulus from 500 m, the sun across them: curtains under the clouds, sunlit ground between', at: PELARA, site: FOREST, h: 0.5, look: 0.05, sunUp: 35, face: 'across', precip: { rate: 6, snow: 0, far: 14 } },
  // fog on the ground (src/astra/fog.js), each from the same camera without and with it, as a host gives it:
  // a dawn's dense radiation fog in banks over seven tenths of the ground, the sun 3 degrees up toward the camera's
  // right, so its light comes through the cloud above in shafts and the fog's forward glow is in the frame
  ...[0.008, 0.06, 0.3].flatMap((h) => [
    ['clear', { perKm: 0 }, 'the same view without fog: the pair\'s other half'],
    ['fog', { perKm: 12, depth: 120, cover: 0.7 }, 'a dense dawn fog in banks, lit through the cloud above in shafts, glowing toward the low sun'],
  ].map(([kind, fog, shows]) => ({ name: `dawn-${Math.round(h * 1000)}m-${kind}`, shows: `${shows}, from ${Math.round(h * 1000)} m over the open tundra`, at: PELARA, site: TUNDRA, h, look: h < 0.05 ? 0.03 : -0.08, sunUp: 3, face: 'toward', fog }))),
  // desert dust (air.js's dust in the march, beside the measured haze): the dune sea on a calm day
  { name: 'desert-dust-ground', shows: 'the dune sea at eye level, the sun 30 degrees up across the view: the far dunes going into a yellow-brown haze, the zenith still blue', at: PELARA, site: DUNES, h: 0.0017, look: 0.03, sunUp: 30, face: 'across' },
  { name: 'desert-dust-from-9km', shows: 'the dune sea from 9 km across the sun: the dust a layer near 1.6 km deep under a blue sky, its top a soft line on the horizon', at: PELARA, site: DUNES, h: 9, look: -0.25, sunUp: 40, face: 'across' },
  // the ice halos (src/astra/halo.js): the sun 25 degrees up in the frame's middle, so the 22 degree ring
  // stands just inside its sides, in whatever cirrus is there
  // diamond dust (src/astra/halo.js): a thin ice fog at -15 C over the tundra, the place's sun low,
  // each from the same camera without and with it: from the ground the sundogs 22 degrees either side of the
  // sun and a short pillar through it; from 600 m over it the subsun, the sun in the plates' faces under the horizon
  ...[
    ['diamond-dust-ground', { h: 0.0017, look: 0.06, sunUp: 4 }, 'from the ground, the sun 4 degrees up: the sundogs either side of it, red inside, and a pillar through it'],
    ['diamond-dust-from-above', { h: 0.6, look: -0.2, sunUp: 12 }, 'from 600 m over the dust, the sun 12 degrees up: the subsun as far under the horizon'],
  ].flatMap(([name, at, shows]) => [
    ['clear', { perKm: 0 }, 'the same view without the dust: the pair\'s other half'],
    ['dust', { perKm: 0.8, depth: 250, cover: 1, temp: -15 }, shows],
  ].map(([kind, fog, said]) => ({ name: `${name}-${kind}`, shows: `${said}, over the open tundra`, at: PELARA, site: TUNDRA, ...at, face: 'toward', fog }))),
  { name: 'cirrus-halo-toward', shows: 'the sun 25 degrees up through high thin cirrus over the open tundra: the 22 degree ring, red inside, at the frame\'s sides', at: PELARA, site: TUNDRA, h: 0.0017, look: 0.44, sunUp: 25, face: 'toward' },
  // a storm front (src/astra/squall.js): a squall line a host places, its towers reaching the tropopause and
  // spreading into anvils, raining under them; from over the anvils and from the ground ahead of it
  { name: 'storm-front-from-above', shows: 'a squall line 60 km ahead from 14 km, over its anvils: towers through the tropopause, the anvils\' flat tops spreading, the rain under them in the shade', at: PELARA, site: FOREST, h: 14, look: -0.12, sunUp: 35, face: 0, squall: { along: Math.PI / 2, across: -60, power: 1 }, precip: { rate: 0, snow: 0, far: 30 } },
  { name: 'storm-front-from-below', shows: 'a squall line from the open tundra at eye level, 30 km ahead of it: the dark base and the rain curtains under it, the anvil overhead reaching toward the camera', at: PELARA, site: TUNDRA, h: 0.0017, look: 0.12, sunUp: 25, face: Math.PI, squall: { along: Math.PI / 2, across: 30, power: 1 }, precip: { rate: 0, snow: 0, far: 30 } },
  // lightning (src/astra/bolt.js): the same squall line by night from the tundra, 15 km off, dark and in a flash
  // straight ahead in it: the cloud lit from inside round the channel, its base and the rain under it glowing
  ...[['dark', 0, 'the squall line at night, 15 km off, between flashes'], ['flash', 1, 'the same at a flash straight ahead in it: the cloud lit from inside round the channel, the base and the rain under it glowing']].map(([kind, power, shows]) => ({
    name: `storm-night-${kind}`, shows: `${shows}, from the open tundra`, at: PELARA, site: TUNDRA, h: 0.0017, look: 0.12, sunUp: -20, face: Math.PI,
    squall: { along: Math.PI / 2, across: 15, power: 1 }, precip: { rate: 0, snow: 0, far: 30 }, lightning: { power, along: 0 },
  })),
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
