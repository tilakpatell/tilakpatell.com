// Dimension C-137's load, as rules: what the first frame waits for, and what
// is fetched ahead of Morty as he walks.
//
// The first frame waits for the street (BOOT_AREA), the models it draws
// (STREET_MODELS: the rest of ./scene.js's MODELS are fetched after, and an
// area that uses one waits for it before it's built) and Morty. Every other
// area, the rooms of AREA_BUILDERS as much as the places of LAZY, is built
// the first time it's wanted, behind the fade its door already has
// (RmWorld's door waits on ensureArea), or before that, once Morty is within
// NEAR_DOOR metres of the ring of a door to it (doorsNear).
//
// NEAR_DOOR is 8 m: at his run (rules.js's MORTY.run, 7 m/s) that is over a
// second (8 / 7 ≈ 1.14 s) before he can reach the ring, and the door's fade
// (260 ms) on top, for the room to be fetched and built before he's through;
// walking (3.6 m/s), 2.2 s. proofs/Proofs/Doors.lean proves the lead.

export const BOOT_AREA = 'street';
// the street's own models (street.js: the house, the school, Shoney's; visitors.js: the limo and the Federation's ship)
export const STREET_MODELS = ['smith-house', 'school', 'shoneys', 'limo', 'fedship'];
export const NEAR_DOOR = 8;

// of the world's models, those the first frame waits for
export const bootModels = (models) => models.filter((n) => STREET_MODELS.includes(n));

// The areas behind the doors of Morty's area whose rings he is within
// `near` metres of and that aren't built yet, each once (a door to a page
// of its own, the Citadel, isn't an area of this world).
export function doorsNear(links, { area, x, z }, built, near = NEAR_DOOR) {
  const out = [];
  for (const l of links) {
    if (l.area !== area || l.page || built.has(l.to) || out.includes(l.to)) continue;
    if (Math.hypot(x - l.x, z - l.z) <= l.r + near) out.push(l.to);
  }
  return out;
}
