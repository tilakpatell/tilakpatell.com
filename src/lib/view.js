import { MOONS, UNIVERSES, byId } from '../components/universe/universes';
import { parseSpaceId, spaceId } from './space/address'; // planet flight
import { WORDS } from './words';

// The two ways to look round the site: the universe (the map, where every
// page is a place to fly to) and the classic site (the pages as pages). The
// front door (/) opens on whichever the visitor last picked, kept under
// START_KEY as 'universe' or 'home'; the switch in the nav moves between them
// from anywhere, landing on the same place in the other view.

export const START_KEY = 'tp-start';

export const isMapPath = (pathname) => pathname === '/' || pathname === '/universe' || pathname.startsWith('/universe/');

const CLASSIC = /^\/(home|experience|projects|resume|contact|travel|terminal|changes|worlds)(\/|$)/;

// The worlds the site routes to (App.jsx), each a place reached from either
// view. A world added there is added here (view.test.js reads the routes).
const WORLD = /^\/(albuquerque|avengers|battlefront|c-137|caribbean|curve|cybertron|deathstar|dickansh|dot-matrix|earth|fly|galaxy|hogwarts|invincible|middle-earth|music|scranton|stream)(\/|$)/;

// The view a page is in: 'universe' (the map), 'world' for a world (a place
// reached from either view, which belongs to neither, whatever the visitor
// picked), and 'classic' for the pages, /changes and /worlds among them (they
// wear the classic bar and footer), and for a page that is not there (the
// 404 wears them too). (Callers still pass the pick; it has no say here,
// homeView has.)
export function viewOf(pathname) {
  if (isMapPath(pathname)) return 'universe';
  if (CLASSIC.test(pathname)) return 'classic';
  if (WORLD.test(pathname)) return 'world';
  return 'classic';
}

// The view a world's way out leads to: the classic site for a visitor who
// kept it, the universe otherwise (it's where the site opens until they pick).
// A phone is shown the classic site alone (lib/handheld), so its way out is
// always the pages, whatever it kept on a bigger screen.
export const homeView = (start, phone = false) => (phone || start === 'home' ? 'classic' : 'universe');

// What the switch shows, the universe first, for the view of the page
// (`view`) and the view its way out leads to (`home`). In a view that one is
// pressed. In a world neither is: both are ways back (`back`), named as that,
// and the one `home` names leads (`lead`: by weight, never by a fill or a box).
const FACES = [
  { id: 'universe', label: WORDS.universeSwitch, is: `${WORDS.universeSwitch}: fly through the site in 3D`, back: WORDS.backToMap },
  { id: 'classic', label: WORDS.classicSite, is: `${WORDS.classicSite}: the site as pages to read`, back: WORDS.backToClassic },
];
export const switchFaces = (view, home) =>
  FACES.map(({ id, label, is, back }) => {
    const away = view === 'world';
    return { id, label, pressed: view === id, back: away, lead: away && home === id, title: away ? back : is };
  });

// Where the wordmark goes: the front of the view you're in (of the way out's
// view, in a world). The universe's front is the front door only for whoever
// picked it, so the door doesn't ask them again.
// A phone's front is always the home page.
export const frontOf = (view, start, phone = false) => (phone || (view === 'world' ? homeView(start) : view) === 'classic' ? '/home' : start === 'universe' ? '/' : '/universe');

const under = (pathname, to) => pathname === to || pathname.startsWith(`${to}/`);

// The place on the map a page belongs to: its station, or its world's planet
// (however deep in it you are). The classic travel page is the travel planet.
// The Rick and Morty sector's planets come first: their worlds are under
// C-137's path (/c-137/squanch), but they're out in their own sector.
function placeFor(pathname) {
  if (under(pathname, '/travel')) return byId('travel');
  return MOONS.find((m) => under(pathname, m.to)) ?? UNIVERSES.find((u) => under(pathname, u.to) || u.pages?.some((p) => under(pathname, p.to)));
}

// planet flight: begin
// (a generated planet's flight goes back to that planet, in orbit; a rogue world's, to it)
const FLOWN = /^\/fly\/(e:[^/?#]+)/i;
const flownBack = (pathname) => {
  const p = parseSpaceId(FLOWN.exec(pathname)?.[1] ?? '');
  if (p?.wonder !== undefined) return `/universe/${spaceId([p.sx, p.sy, p.sz], { wonder: p.wonder })}`;
  return p && p.planet !== undefined ? `/universe/${spaceId([p.sx, p.sy, p.sz], p.system, p.planet, ...(p.moon !== undefined ? [p.moon] : []))}` : null;
};
// planet flight: end

// Where the universe button goes from a page: its place on the map, picked.
export function universePathFor(pathname) {
  // planet flight: begin
  const back = flownBack(pathname);
  if (back) return back;
  // planet flight: end
  if (isMapPath(pathname)) return pathname === '/' ? '/universe' : pathname;
  const u = placeFor(pathname);
  return u ? `/universe/${u.id}` : '/universe';
}

// Where the classic button goes: a station's own page (and the travel
// planet's), the page you're on if it's already classic, the home page from
// anywhere else.
export function classicPathFor(pathname) {
  if (CLASSIC.test(pathname)) return pathname;
  const id = pathname.startsWith('/universe/') ? pathname.slice('/universe/'.length) : null;
  const u = id ? byId(id) : null;
  if (u?.kind === 'core') return u.to;
  if (u?.id === 'travel') return '/travel';
  return '/home';
}

// The visitor's pick, 'universe' or 'home' (null until they make one). A new
// pick is told to every switch on the page (and in other tabs, by storage).
export const VIEW_EVENT = 'tp:view';

export function readStart() {
  try {
    const v = JSON.parse(window.localStorage.getItem(START_KEY));
    return v === 'universe' || v === 'home' ? v : null;
  } catch {
    return null;
  }
}

export function saveStart(where) {
  try {
    window.localStorage.setItem(START_KEY, JSON.stringify(where));
  } catch {
    /* storage unavailable: the pick lasts this page */
  }
  window.dispatchEvent(new CustomEvent(VIEW_EVENT, { detail: where }));
}
