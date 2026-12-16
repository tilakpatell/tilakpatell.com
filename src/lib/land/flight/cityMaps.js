// A city world's map, as data: the planet's macro shell (the owner, 2026-12-16: "a planetary heightmap/district
// zone map … that defines mega-sectors (Senate District, Industrial Works, Deep Trench Canyons)"; "they are still
// subject to the size ofthe planet which is data we have and thus we can map these worlds"). Each district is a
// disc on the sphere with its purpose, each place a point in the flight's own metres from the map's origin; the
// planet's size turns one into the other. A generator reads the districts for what to build where; the flight reads
// the places. docs/superpowers/specs/2026-12-16-coruscant-mapped.md is the same map in words, with its sources.
//
// A district's `kind` is its purpose zone: 'capital' (monuments in their courts), 'precinct' (kept low round a
// monument), 'high' (the tallest and densest), 'towers', 'mixed', 'works' (flat, burnt out, smoke), 'port',
// 'villas', 'old', 'ice', 'sea', 'ruin'. `rise` is its roofs' usual height over the surface, in metres.
//
// CITY_MAPS → { <world id>: { radius (m), origin: { lat, lon }, levels, districts, places, beyond } }
// cityMapOf(id) → a world's map, or null
// latLonOf(map, [x, z]) → { lat, lon }: a point of the flight's metres (x east, z south) on the planet
// metresOf(map, { lat, lon }) → [x, z]: and back, near the origin
// arcBetween(map, a, b) → metres along the sphere between two { lat, lon }
// districtAt(map, { lat, lon }) → the smallest district that holds a point, or null (the city between: 'mixed')

const DEG = Math.PI / 180;

const district = (id, name, kind, at, radius, rise, note) => Object.freeze({ id, name, kind, at: Object.freeze(at), radius, rise, note });
const place = (id, name, at, level, district) => Object.freeze({ id, name, at: Object.freeze(at), level, district });

const CORUSCANT = Object.freeze({
  radius: 6120000,
  // (the Senate's dome: the Federal District is in the northern hemisphere)
  origin: Object.freeze({ lat: 30, lon: -60 }),
  // (counted up from the ancient ground: the surface is the top, the towers stand over it)
  levels: Object.freeze({ surface: 5127, lamps: 5000, deep: 3000, underworld: 1313, ruins: 50, towers: 6000 }),
  districts: Object.freeze([
    district('federal', 'The Federal District', 'capital', [0, -1500], 6500, 900, 'the Senate, its plaza and avenue, 500 Republica: government towers round wide courts'),
    district('temple', 'The Temple Precinct', 'precinct', [0, -6000], 2500, 40, 'roofs kept low so the Temple rules the skyline for kilometres; Monument Plaza and the Processional Way inside it'),
    district('financial', 'The Financial District', 'high', [7500, 0], 3100, 2600, '30 square kilometres of banks: the densest and tallest'),
    district('works', 'The Works', 'works', [15000, 2500], 5000, 120, 'the old industrial quarter: flat, burnt out, stacks and smoke, trenches'),
    district('verity', 'The Verity District', 'towers', [-8000, -1500], 3000, 1800, 'noted for its towers; on the Black Line maglev from the Federal District'),
    district('uscru', 'The Uscru District', 'mixed', [3000, -4500], 1800, 700, 'the opera above, the clubs a thousand levels down: signs'),
    district('coco', 'CoCo Town', 'old', [-5000, 6000], 2200, 250, 'working streets on the surface, worn, a shuttle route'),
    district('sahc', 'Sah’c Town', 'towers', [-3500, 3500], 1500, 1100, 'sector H-46: a canyon lined with towers and a maglev'),
    district('westport', 'Westport', 'port', [-7000, -3000], 1600, 150, 'a starport’s pads'),
    district('ambassadorial', 'The Ambassadorial Sector', 'villas', [21000, -21000], 2800, 60, '25 square kilometres of embassy villas with a small port, 30 km from the Senate'),
  ]),
  places: Object.freeze([
    place('senate', 'The Galactic Senate', [0, 0], 5127, 'federal'),
    place('senate-plaza', 'The Senate Plaza and the Avenue of the Core Founders', [0, -1600], 5127, 'federal'),
    place('republica', '500 Republica', [-3200, -800], 5127, 'federal'),
    place('platform', 'A landing platform', [-1900, 900], 5127, 'federal'),
    place('monument-plaza', 'Monument Plaza', [0, -5000], 5127, 'temple'),
    place('processional-way', 'The Processional Way', [0, -5500], 5127, 'temple'),
    place('jedi-temple', 'The Jedi Temple', [0, -6000], 5127, 'temple'),
    place('outlander', 'The Outlander Club', [3000, -4500], 4000, 'uscru'),
    place('dex', 'Dex’s Diner', [-5000, 6000], 5127, 'coco'),
    place('portal', 'An underworld portal', [4500, 3500], 5127, null),
    place('level-1313', 'Level 1313', [4500, 3500], 1313, null),
  ]),
  // (the planet past the flight's reach, on the sphere alone)
  beyond: Object.freeze([
    Object.freeze({ id: 'north-cap', name: 'The northern melt stations', kind: 'ice', lat: 86, lon: 0, radius: 420000 }),
    Object.freeze({ id: 'south-cap', name: 'The southern melt stations', kind: 'ice', lat: -86, lon: 0, radius: 420000 }),
    Object.freeze({ id: 'western-sea', name: 'The Western Sea', kind: 'sea', lat: 28, lon: -110, radius: 260000 }),
    Object.freeze({ id: 'factory', name: 'The Factory District', kind: 'ruin', lat: -30, lon: 120, radius: 600000 }),
    Object.freeze({ id: 'southern-underground', name: 'The Southern Underground', kind: 'old', lat: -82, lon: 40, radius: 90000 }),
  ]),
});

export const CITY_MAPS = Object.freeze({ coruscant: CORUSCANT });
export const cityMapOf = (id) => CITY_MAPS[id] ?? null;

export function latLonOf(map, [x, z]) {
  const per = map.radius * DEG;
  return { lat: map.origin.lat - z / per, lon: map.origin.lon + x / (per * Math.cos(map.origin.lat * DEG)) };
}

export function metresOf(map, { lat, lon }) {
  const per = map.radius * DEG;
  return [(lon - map.origin.lon) * per * Math.cos(map.origin.lat * DEG), (map.origin.lat - lat) * per];
}

export function arcBetween(map, a, b) {
  const s = Math.sin(a.lat * DEG) * Math.sin(b.lat * DEG) + Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.cos((a.lon - b.lon) * DEG);
  return map.radius * Math.acos(Math.min(1, Math.max(-1, s)));
}

export function districtAt(map, at) {
  let best = null;
  for (const d of map.districts) if (arcBetween(map, latLonOf(map, d.at), at) <= d.radius && (!best || d.radius < best.radius)) best = d;
  if (best) return best;
  for (const d of map.beyond) if (arcBetween(map, d, at) <= d.radius && (!best || d.radius < best.radius)) best = d;
  return best;
}
