// Landed at a home station (the site’s own pages round the sun on the
// universe map, universe/places/homeBays.js): who came down onto its page,
// for the page to show them there (HomeLanded.jsx, the crew’s picture and
// the ways back), and, once they go back, which bay the map comes up at and
// how: the ship launching out of it, or running in again for you to walk the
// station. Kept for this tab only.
//
//   noteLanded({ id, to, place, crew, kind, picture, colour, arrival? }) → a flight ticket or null: the station, its page, its name,
//     the crew’s names, the ship’s kind, a picture of the lead (a data URL, or null) and the station’s colour
//   landedOn(pathname) → the record when the page is the one landed on (or one under it), else null
//   takeHomeArrival(pathname, ticket) → the live flight into exactly this page, once
//   dropLanded() → forgotten (the card closed)
//   noteBack(id, way?) → the map to come up at this station’s bay; way: 'launch' (the default), out of it,
//     or 'walk', in through it again and on foot inside
//   takeBack() → { id, way }, once, while fresh (BACK_FRESH), else null
//   readLanded(raw) / readBack(raw, now) → the stored values made good, or null (pure; a way back kept
//     before there were two reads as the launch)

const LANDED_KEY = 'tp-home-landed';
const BACK_KEY = 'tp-home-back';
export const BACK_FRESH = 60000; // ms the way back is good for: the map comes up well inside it
const PICTURE_MOST = 400000; // characters: a picture bigger than this is dropped, the names shown alone

// Only the navigation issued by the flying map holds the matching ticket. The
// tab record can outlive the flight (refresh, Back, a link into a child page).
let pendingFlight = null;
let ticketNumber = 0;
let unsaved = null;

function readArrival(raw, kind) {
  if (!raw || !['crash', 'smooth'].includes(raw.mode) || !Number.isFinite(raw.speed) || raw.speed < 0) return null;
  const d = raw.dress;
  if (!d || d.kind !== kind || !['falcon', 'cruiser', 'rv', 'xwing', 'destroyer'].includes(kind) || !d.loadout || typeof d.loadout !== 'object') return null;
  return { mode: raw.mode, speed: raw.speed, dress: { kind, build: d.build ?? null, loadout: d.loadout, tiers: d.tiers ?? null, ...(d.looks ? { looks: d.looks } : {}), level: d.level ?? 'high' } };
}

const store = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

export function readLanded(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const { id, to, place, crew, kind, picture, colour } = raw;
  if (typeof id !== 'string' || typeof to !== 'string' || !to.startsWith('/')) return null;
  const arrival = readArrival(raw.arrival, kind);
  return {
    ...(arrival && { arrival }),
    id,
    to,
    place: typeof place === 'string' ? place : id,
    crew: Array.isArray(crew) ? crew.filter((c) => typeof c === 'string').slice(0, 4) : [],
    kind: typeof kind === 'string' ? kind : null,
    picture: typeof picture === 'string' && picture.startsWith('data:image/') && picture.length < PICTURE_MOST ? picture : null,
    colour: typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour) ? colour : '#9fb4ff',
  };
}

export function readBack(raw, now) {
  if (!raw || typeof raw.id !== 'string' || typeof raw.at !== 'number') return null;
  if (!(now - raw.at >= 0 && now - raw.at < BACK_FRESH)) return null;
  return { id: raw.id, way: raw.way === 'walk' ? 'walk' : 'launch' };
}

export function noteLanded(record) {
  const good = readLanded(record);
  if (!good) return null;
  const ticket = good.arrival ? `${Date.now().toString(36)}-${++ticketNumber}` : null;
  pendingFlight = ticket ? { ticket, to: good.to, arrival: good.arrival } : null;
  unsaved = null;
  const target = store();
  if (target) {
    try {
      target.setItem(LANDED_KEY, JSON.stringify(good));
      return ticket;
    } catch {
      // A portrait can fill the remaining quota. Preserve the flight and its crew.
      try {
        target.setItem(LANDED_KEY, JSON.stringify({ ...good, picture: null }));
        return ticket;
      } catch { /* use the in-memory record for this visit */ }
    }
  }
  unsaved = ticket ? good : null;
  return ticket;
}

export function takeHomeArrival(pathname, ticket) {
  if (!pendingFlight || pendingFlight.to !== pathname || pendingFlight.ticket !== ticket) return null;
  const { arrival } = pendingFlight;
  pendingFlight = null;
  return arrival;
}

export function landedOn(pathname) {
  try {
    const raw = unsaved ? null : store()?.getItem(LANDED_KEY);
    const got = unsaved ?? (raw ? readLanded(JSON.parse(raw)) : null);
    if (!got || typeof pathname !== 'string') return null;
    return pathname === got.to || pathname.startsWith(`${got.to}/`) ? got : null;
  } catch {
    return null;
  }
}

export function dropLanded() {
  unsaved = null;
  pendingFlight = null;
  try {
    store()?.removeItem(LANDED_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function noteBack(id, way = 'launch') {
  try {
    store()?.setItem(BACK_KEY, JSON.stringify({ id, way, at: Date.now() }));
  } catch {
    /* storage unavailable */
  }
}

export function takeBack() {
  try {
    const raw = store()?.getItem(BACK_KEY);
    if (!raw) return null;
    store()?.removeItem(BACK_KEY);
    return readBack(JSON.parse(raw), Date.now());
  } catch {
    return null;
  }
}
