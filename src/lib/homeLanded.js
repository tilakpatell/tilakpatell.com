// Landed at a home station (the site’s own pages round the sun on the
// universe map, universe/places/homeBays.js): who came down onto its page,
// for the page to show them there (HomeLanded.jsx, the crew’s picture and
// the ways back), and, once they go back, which bay the map comes up at and
// how: the ship launching out of it, or running in again for you to walk the
// station. Kept for this tab only.
//
//   noteLanded({ id, to, place, crew, kind, picture, colour }) → kept: the station, its page, its name,
//     the crew’s names, the ship’s kind, a picture of the lead (a data URL, or null) and the station’s colour
//   landedOn(pathname) → the record when the page is the one landed on (or one under it), else null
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
  return {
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
  try {
    if (good) store()?.setItem(LANDED_KEY, JSON.stringify(good));
  } catch {
    // (too big for the store: kept without the picture)
    try {
      store()?.setItem(LANDED_KEY, JSON.stringify({ ...good, picture: null }));
    } catch {
      /* storage unavailable */
    }
  }
}

export function landedOn(pathname) {
  try {
    const raw = store()?.getItem(LANDED_KEY);
    const got = raw ? readLanded(JSON.parse(raw)) : null;
    if (!got || typeof pathname !== 'string') return null;
    return pathname === got.to || pathname.startsWith(`${got.to}/`) ? got : null;
  } catch {
    return null;
  }
}

export function dropLanded() {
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
