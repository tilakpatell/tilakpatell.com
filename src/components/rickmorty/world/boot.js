// Dimension C-137's load, as rules: what the first frame waits for, and what
// is fetched ahead of Morty as he walks.
//
// A street visit builds the street first. A direct planet landing builds
// that planet first. The street, annex and arcade fetch their props when
// their area is built. A door starts its fetch NEAR_DOOR metres away.
//
// NEAR_DOOR is 8 m: at his run (rules.js's MORTY.run, 7 m/s) that is over a
// second (8 / 7 ≈ 1.14 s) before he can reach the ring, and the door's fade
// (260 ms) on top, for the room to be fetched and built before he's through;
// walking (3.6 m/s), 2.2 s. proofs/Proofs/Doors.lean proves the lead.

export const BOOT_AREA = 'street';
// the street's own models (street.js: the house, the school, Shoney's; visitors.js: the limo and the Federation's ship)
export const STREET_MODELS = ['smith-house', 'school', 'shoneys', 'limo', 'fedship'];
export const NEAR_DOOR = 8;

// Only these three areas use the model files under /models/c137/.
const AREA_MODELS = new Map([['street', STREET_MODELS], ['annex', ['arcade']], ['arcade', ['roy-cabinet']]]);
export const modelsForArea = (id) => AREA_MODELS.get(id) ?? [];

// On software graphics a standalone moon draws its 3D at 70% of each CSS
// dimension. The HUD stays at display resolution above the game canvas.
export const softwareMoonRatio = (planetId, dev) => (planetId && dev.tier === 'low' && dev.why.includes('software') ? 0.7 : undefined);

// The areas behind the doors of Morty's area whose rings he is within
// `near` metres of and that aren't built yet, each once (a door to a page
// of its own, the Citadel, isn't an area of this world).
// `resolve(link)` is the link as it leads now (the garage portal, to where
// the dial is set: dimensions/destinations.js's linkTarget).
export function doorsNear(links, { area, x, z }, built, near = NEAR_DOOR, resolve = (l) => l) {
  const out = [];
  for (const k of links) {
    if (k.area !== area) continue;
    const l = resolve(k);
    if (l.page || built.has(l.to) || out.includes(l.to)) continue;
    if (Math.hypot(x - l.x, z - l.z) <= l.r + near) out.push(l.to);
  }
  return out;
}

// On a tablet (lib/device's `phone`: a phone never gets here, lib/handheld)
// or a low device, the places built are held to KEEP_ON_TABLET; past that the
// least recently seen goes (toFree), never the street, the area Morty's in,
// nor one asked for (the dial's). Elsewhere, every place stays built.
export const KEEP_ON_TABLET = 3;
export const keepPlaces = (dev) => (dev.phone || dev.tier === 'low' ? KEEP_ON_TABLET : Infinity);

// `seen`: each built area and when it was last shown (or fetched); the ones
// to free, least recently seen first, so that no more than `keep` stay
// besides the street (the current area and the pinned count among them, but
// are never freed, so more may stay while they alone are over it).
export function toFree(seen, keep, { current, pinned = [] } = {}) {
  const built = Object.keys(seen).filter((id) => id !== BOOT_AREA);
  const held = new Set([current, ...pinned]);
  const free = built.filter((id) => !held.has(id)).sort((a, b) => seen[a] - seen[b]);
  return free.slice(0, Math.max(0, Math.min(free.length, built.length - keep)));
}

