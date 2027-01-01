import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import { ThemeProvider } from './theme/ThemeProvider';
import { markPages } from './lib/pages';
import { AchievementProvider, useAchievements } from './components/Achievements';
import { FunProvider } from './fun/FunProvider';
import OnlineProvider from './components/universe/online/OnlineProvider';
import EconomyProvider from './components/universe/EconomyProvider';
import { inHq, movedTo } from './components/avengers/world/links';
import SkillsProvider from './components/hangar/skills/SkillsProvider';
import ErrorBoundary, { Shut } from './components/ErrorBoundary';
import Nav from './components/Nav';
import PadNavigation from './components/games/PadHost.jsx'; // (the pad's navigation, fetched once a pad is)
import Footer from './components/Footer';
import ScrollSaber from './components/ScrollSaber';
import Guide from './components/Guide';
import TourHost from './components/tour/TourHost';
// (hyperspace3d/load.js fetches the 3D jump ahead of time, the intro's, and three.js's once a page has it:
// itself fetched at idle on a bigger screen, below, so graphics tiering isn't in the shell)
import { audioContext } from './lib/audio';
import { isTypingTarget, local, onIdle, prefersReducedMotion } from './lib/hooks';
import { readStart, viewOf } from './lib/view';
import { mayFetchMap, mayProbeMap } from './lib/viewWay';
import { VISITED_KEY, addVisited } from './lib/visited';
import { isPaletteKey } from './lib/palette';
import { guideKeyFor } from './components/guide/routes';
import { jumpFrom, jumpStyle, rideOf, warmJump } from './components/jumps/styles';
import { setJumpCover } from './components/hyperspace3d/timeline';
// (the colour a page left in, held over the next till its world has drawn: small, and with the shell from the start)
import WayCover from './components/jumps/WayCover.jsx'; // wayCover.js sits beside it
import StrainCover from './components/jumps/StrainCover.jsx'; // strain.js sits beside it
import { strainOf } from './components/jumps/strain';
import HomeLanded from './components/HomeLanded.jsx'; // your crew on a page landed on from the universe map
import Cutscene from './components/cutscene/Cutscene.jsx'; // (an entry cutscene over the way in: cutscene/store.js)
// (the way between the two views, the pages and the map: lib/viewWay.js)
import ViewWay from './components/ViewWay';
import Ambience from './components/ambience/Ambience';
import { categoryAt, isFeedMove } from './components/feed/feed';
import SettingsHost from './components/settings/SettingsHost';
// a phone gets the classic site, and a card for the universe (lib/handheld)
import Handheld from './components/handheld/Handheld';
import { bigScreenOnly, worldPage } from './components/handheld/rules';
import { handheld } from './lib/handheld';
import PageWorldSlot from './runtime/PageWorldSlot';
import { setPageLoaders } from './lib/pageAhead';
import { PageSkeleton, SheetSkeleton } from './components/LoadingSkeleton';

// Feed.jsx, named in full: feed.js sits beside it, and a case-blind disk
// (Windows, macOS) would pick that
const Launch = lazy(() => import('./components/launch/Launch'));
// (the C-137 pages' layout, lazy as they are: statically it brought lib/gpu and the cruiser's arrival into the shell)
const ArrivalRoute = lazy(() => import('./components/rickmorty/ArrivalRoute'));
const WorldGate = lazy(() => import('./components/worlds/WorldGate'));
const loadFeed = () => import('./components/feed/Feed.jsx');
const Feed = lazy(loadFeed);
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'));
const loadCaribbean = () => import('./pages/Caribbean');
const Caribbean = lazy(loadCaribbean);
const loadInvincible = () => import('./pages/Invincible');
const Invincible = lazy(loadInvincible);
const loadHogwarts = () => import('./pages/Hogwarts');
const Hogwarts = lazy(loadHogwarts);
const loadTerminal = () => import('./pages/Terminal');
const Terminal = lazy(loadTerminal);
const loadDeathStar = () => import('./pages/DeathStar');
const DeathStar = lazy(loadDeathStar);
const loadDeathStarInside = () => import('./pages/DeathStarInside');
const DeathStarInside = lazy(loadDeathStarInside);
const loadGalaxy = () => import('./pages/Galaxy');
const Galaxy = lazy(loadGalaxy);
const loadCurve = () => import('./pages/Curve');
const Curve = lazy(loadCurve);
const GalaxyMission = lazy(() => import('./pages/GalaxyMission'));
const loadGalaxySurface = () => import('./pages/GalaxySurface');
const GalaxySurface = lazy(loadGalaxySurface);
const loadMusic = () => import('./pages/Music');
const Music = lazy(loadMusic);
const loadMiddleEarth = () => import('./pages/MiddleEarth');
const MiddleEarth = lazy(loadMiddleEarth);
const loadTheRoad = () => import('./pages/TheRoad');
const TheRoad = lazy(loadTheRoad);
const loadRedBook = () => import('./pages/RedBook');
const RedBook = lazy(loadRedBook);
const loadScranton = () => import('./pages/Scranton');
const Scranton = lazy(loadScranton);
const loadAvengers = () => import('./pages/Avengers');
const Avengers = lazy(loadAvengers);
const loadAvengersCompound = () => import('./pages/AvengersCompound');
const AvengersCompound = lazy(loadAvengersCompound);
const loadMarvelCitadel = () => import('./pages/MarvelCitadel');
const MarvelCitadel = lazy(loadMarvelCitadel);
const loadCybertron = () => import('./pages/Cybertron');
const Cybertron = lazy(loadCybertron);
const loadAlbuquerque = () => import('./pages/Albuquerque');
const Albuquerque = lazy(loadAlbuquerque);
const loadRickMorty = () => import('./pages/RickMorty');
const RickMorty = lazy(loadRickMorty);
const loadCitadel = () => import('./pages/Citadel');
const Citadel = lazy(loadCitadel);
const loadRmPlanet = () => import('./pages/RmPlanet');
const RmPlanet = lazy(loadRmPlanet);
const loadDotMatrix = () => import('./pages/DotMatrix');
const DotMatrix = lazy(loadDotMatrix);
const loadMario64 = () => import('./pages/Mario64');
const Mario64 = lazy(loadMario64);
const loadMinecraft = () => import('./pages/Minecraft');
const Minecraft = lazy(loadMinecraft);
const Fly = lazy(() => import('./pages/Fly')); // planet flight (scripts/flight-island.mjs removes this row)
const loadEarth = () => import('./pages/Earth');
const Earth = lazy(loadEarth);
const loadBattlefront = () => import('./pages/Battlefront');
const Battlefront = lazy(loadBattlefront);
const loadUniverse = () => import('./pages/Universe');
const Universe = lazy(loadUniverse);
const Changes = lazy(() => import('./pages/Changes'));
const Worlds = lazy(() => import('./pages/Worlds'));
const Dickansh = lazy(() => import('./pages/Dickansh'));
const Tatooine = lazy(() => import('./pages/Tatooine'));
const StreamView = lazy(() => import('./components/stream/StreamView.jsx')); // lane R2's spike: a dev route, linked from nowhere
const NotFound = lazy(() => import('./pages/NotFound'));
const CommandPalette = lazy(() => import('./components/CommandPalette'));
const Hyperspace = lazy(() => import('./components/Hyperspace'));
// and the crews' own ways across the universe map (components/jumps/styles.js)
const PortalJump = lazy(() => import('./components/jumps/PortalJump'));
const BlueSkyJump = lazy(() => import('./components/jumps/BlueSkyJump'));
const JUMPS = { hyper: Hyperspace, portal: PortalJump, bluesky: BlueSkyJump };

// The six classic portfolio pages, owned here so Feed.jsx and main.jsx never
// import src/pages/* directly (scripts/health/boundary-breaks.mjs).
const FEED_LOADERS = {
  home: () => import('./pages/Home'),
  experience: () => import('./pages/Experience'),
  projects: () => import('./pages/Projects'),
  resume: () => import('./pages/Resume'),
  travel: () => import('./pages/Travel'),
  contact: () => import('./pages/Contact'),
};

// The universe at the front door (/) and at /universe/:id. A kept classic pick
// redirects straight to /home without fetching Universe first.
function Front() {
  const atRoot = useLocation().pathname === '/';
  const start = readStart();
  if (atRoot && start === 'home') return <Navigate to="/home" replace />;
  return <Universe ask={atRoot && start !== 'universe'} />;
}

// Every world’s page, fetched ahead at the press that goes into it (pages/Universe.jsx’s go(), and the entry
// cutscene’s cutscene/ahead.js, through lib/pageAhead.js: only this file imports a page), by the loader its
// route uses. A row names the page’s deep parts too, where they are dynamic imports that would otherwise be
// asked for one after another once the page is up (its world’s component, then that component’s scene): the
// same files those imports name, so the chunks are shared. '/x/*' is every page one part deeper.
const galaxyParts = () => [loadGalaxy(), import('./components/galaxy/scene')];
const compoundParts = () => [loadAvengersCompound(), import('./components/avengers/world/scene')];
const feedParts = (id) => () => [loadFeed(), FEED_LOADERS[id]];
setPageLoaders({
  '/universe': () => [loadUniverse(), import('./components/universe/scene')],
  '/home': feedParts('home'),
  '/experience': feedParts('experience'),
  '/projects': feedParts('projects'),
  '/resume': feedParts('resume'),
  '/contact': feedParts('contact'),
  '/travel': feedParts('travel'),
  '/terminal': loadTerminal,
  '/battlefront': loadBattlefront,
  '/battlefront/*': loadBattlefront,
  '/galaxy': galaxyParts,
  '/galaxy/*': galaxyParts,
  '/galaxy/*/surface': loadGalaxySurface,
  '/curve': () => [loadCurve(), import('./components/curve/scene')],
  '/deathstar': () => [loadDeathStar(), import('./components/deathstar/DeathStar3D')],
  '/deathstar/inside': () => [loadDeathStarInside(), import('./components/deathstar/inside/Inside.jsx'), import('./components/deathstar/inside/scene/index.js')],
  '/fly': () => import('./pages/Fly'), // planet flight (scripts/flight-island.mjs removes this row)
  '/fly/*': () => import('./pages/Fly'), // planet flight (scripts/flight-island.mjs removes this row)
  '/music': () => [loadMusic(), import('./components/music/world/scene')],
  '/middle-earth': loadRedBook,
  '/middle-earth/study': loadRedBook,
  '/middle-earth/road': loadTheRoad,
  '/middle-earth/map': loadMiddleEarth,
  '/middle-earth/shire': () => [loadMiddleEarth(), import('./components/middleearth/shire/ShireWorld'), import('./components/middleearth/shire/scene'), import('./components/middleearth/rush/Rush'), import('./components/middleearth/rush/scene')],
  '/scranton': () => [loadScranton(), import('./components/office/world/OfficeWorld'), import('./components/office/world/scene')],
  '/avengers': loadAvengers,
  '/avengers/compound': compoundParts,
  '/avengers/compound/*': compoundParts,
  '/avengers/citadel': () => [loadMarvelCitadel(), import('./components/avengers/citadel/module')],
  '/cybertron': () => [loadCybertron(), import('./components/cybertron/game/scene')],
  '/albuquerque': () => [loadAlbuquerque(), import('./components/albuquerque/world/scene')],
  '/c-137': () => [loadRickMorty(), import('./components/rickmorty/world/scene')],
  '/c-137/citadel': () => [loadCitadel(), import('./components/rickmorty/citadel/CitadelWorld'), import('./components/rickmorty/citadel/scene')],
  '/c-137/*': () => [loadRmPlanet(), import('./components/rickmorty/world/scene')],
  '/dot-matrix': () => [loadDotMatrix(), import('./components/dotmatrix/scene')],
  '/dot-matrix/64': () => [loadMario64(), import('./components/mario64/Mario64')],
  '/dot-matrix/minecraft': () => [loadMinecraft(), import('./components/minecraft/Minecraft')],
  '/earth': () => [loadEarth(), import('./components/earth/scene')],
  '/caribbean': loadCaribbean,
  '/invincible': loadInvincible,
  '/hogwarts': loadHogwarts,
});

// A chunk fetched ahead of need, whose failure is nobody's: a 503 from
// Pages, or a file gone in a deploy, would otherwise show as an uncaught
// error in the console. The visit that needs the chunk asks for it again
// through React's lazy, where a failure is the error boundary's (a reload
// from the new build, lib/stale), as Feed's own fetch-ahead does.
const ahead = (p) => p.catch(() => {});

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

function ScrollToTop() {
  const location = useLocation();
  const navType = useNavigationType();
  const { pathname, search } = location;
  // the feed (components/feed) moves the address as you scroll: not a new page
  const feed = isFeedMove(location, navType);
  // a game opening or closing over Avengers HQ (/avengers/compound to /avengers/compound/gate and
  // back) is the same page: no jump to the top, and the page's clips play on;
  // a load or a reload has was === pathname, so its scroll is as before
  const was = useRef(pathname);
  const hq = was.current !== pathname && inHq(pathname) && inHq(was.current);
  // and so is a phone's trip to the universe and straight back, to the page
  // it was on (components/handheld)
  const away = handheld() && (bigScreenOnly(pathname) || bigScreenOnly(was.current));
  // a link to one role (/experience/aws) lands on that role, not the top
  const top = !hq && !feed && !away && !search.includes('role=') && !/^\/(experience|universe)\/[^/]+$/.test(pathname);
  // Both only on a new path, read through a ref: a page's own search params
  // (a filter, a tab) change neither. As dependencies, a filter picked after
  // the feed had moved the address flipped them, which threw the visitor to
  // the top of the feed (the page it started on) and stopped the page's music.
  const now = useRef({ top, feed, hq, away });
  now.current = { top, feed, hq, away };
  // (before the new page is painted: after it, its first frame showed at the old page's scroll)
  useLayoutEffect(() => {
    if (now.current.top) window.scrollTo(0, 0);
  }, [pathname]);
  // a page's music and lines stop when you leave it
  useEffect(() => {
    if (!now.current.feed && !now.current.hq && !now.current.away) import('./lib/clips').then((c) => c.stopPageClips());
  }, [pathname]);
  // every page shown, the feed's included, for the guide's checklist: the
  // page, and its guide's key when that's another (a place in a world ticks
  // the world's things; a project still ticks its own)
  useEffect(() => {
    if (handheld() && bigScreenOnly(pathname)) return;
    // ('/' is the front door, which may be the map or send you to /home: not a visit to the map)
    const key = pathname === '/' ? null : guideKeyFor(pathname);
    let list = addVisited(local.get(VISITED_KEY, []), pathname);
    if (key && key !== pathname) list = addVisited(list, key);
    local.set(VISITED_KEY, list);
  }, [pathname]);
  useEffect(() => {
    was.current = pathname;
  }, [pathname]);
  return null;
}

// ↑ ↑ ↓ ↓ ← → ← → B A — jump to lightspeed. The tp:hyperspace event plays
// the same, or, by the style in its detail (components/jumps/styles.js), a
// crew's own way across the universe map: Rick's portal, Walt and Jesse's
// Blue Sky. With reduced motion every one of them is the site's crossfade.
// A page that changes under the jump says what to do once it's dark (the
// event's onPeak): it's called at the jump's flash, or at its end, or when
// another jump takes its place, whichever is first, and the event is marked
// `taken` so the page knows it will be. It's coming from the moment it's
// asked for, and hides the page from its flash till its way out
// (timeline.js's setJumpCover: the universe HUD changes its skin under it).
// A jump torn out of a black hole's grip (its detail's `strain`) carries the
// hole on over whichever plays, till the tunnel opens (jumps/StrainCover.jsx).
function Lightspeed() {
  const { unlock } = useAchievements();
  const [on, setOn] = useState(0);
  const [style, setStyle] = useState('hyper');
  const [from, setFrom] = useState(0); // (ms along its timeline a jump starts at: jumps/styles.js's jumpFrom)
  const [ride, setRide] = useState(null); // (the ship through a great portal with it: jumps/styles.js’s rideOf)
  const [tunnel, setTunnel] = useState(null); // (optional tunnel name forwarded to Jump)
  const [seed, setSeed] = useState(0); // (optional trip seed forwarded to Jump)
  const [quiet, setQuiet] = useState(false); // (without its own sound: the page plays the moment's)
  const [strain, setStrain] = useState(0); // (a black hole's grip it was torn out of, carried on over it: jumps/strain.js)
  const seq = useRef([]);
  const waiting = useRef(null); // the page's onPeak, till it's called
  const leaving = useRef(null); // and its onExit (a crew's overlay's way out begun: jumps/styles.js)
  const exit = useCallback(() => {
    setJumpCover('none');
    const fn = leaving.current;
    leaving.current = null;
    fn?.();
  }, []);
  const peak = useCallback(() => {
    const fn = waiting.current;
    waiting.current = null;
    fn?.();
  }, []);
  // (its flash: dark over the whole page till its way out begins)
  const flash = useCallback(() => {
    setJumpCover('hides');
    peak();
  }, [peak]);
  useEffect(() => {
    const jump = (e) => {
      audioContext(); // inside the key press, so the sound may play
      peak(); // (one jump taking another's place: whoever waited on that one goes now)
      setJumpCover('coming'); // (a new one starts from the page, not its dark)
      if (typeof e?.detail?.onPeak === 'function') {
        waiting.current = e.detail.onPeak;
        e.detail.taken = true;
      }
      leaving.current = typeof e?.detail?.onExit === 'function' ? e.detail.onExit : null; // (one cut short never says)
      const reduced = prefersReducedMotion();
      setStyle(reduced ? 'hyper' : jumpStyle(e?.detail?.style));
      setFrom(reduced ? 0 : jumpFrom(e?.detail?.from));
      setRide(reduced ? null : rideOf(e?.detail?.ride));
      setTunnel(!reduced && typeof e?.detail?.tunnel === 'string' && e.detail.tunnel ? e.detail.tunnel : null);
      setSeed(!reduced && Number.isFinite(e?.detail?.seed) ? e.detail.seed : 0);
      setStrain(reduced ? 0 : strainOf(e?.detail?.strain));
      setQuiet(Boolean(e?.detail?.quiet));
      setOn(Date.now());
    };
    const onKey = (e) => {
      if (isTypingTarget(e.target)) return;
      seq.current = [...seq.current, e.key.length === 1 ? e.key.toLowerCase() : e.key].slice(-KONAMI.length);
      if (seq.current.join() === KONAMI.join()) {
        seq.current = [];
        unlock('konami');
        jump();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('tp:hyperspace', jump);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('tp:hyperspace', jump);
      setJumpCover('none');
    };
  }, [unlock, peak]);
  const end = useCallback(() => {
    setJumpCover('none');
    peak();
    setOn(0);
  }, [peak]);
  if (!on) return null;
  const Jump = warmJump(style) ?? JUMPS[style] ?? Hyperspace; // (a crew's overlay fetched ahead draws without suspending)
  // (a jump whose file won't come, or that fails as it draws, just ends: the page waiting on its
  // peak, the universe's way out under its dark, goes on, and the site isn't blanked)
  return (
    <ErrorBoundary key={on} fallback={<Shut onClose={end} />}>
      <Suspense fallback={null}>
        <Jump sound={!quiet} from={from} ride={ride} tunnel={tunnel} seed={seed} onPeak={flash} onExit={exit} onDone={end} />
      </Suspense>
      {strain > 0 && <StrainCover strain={strain} from={from} />}
    </ErrorBoundary>
  );
}

// ⌘K / Ctrl+K anywhere, or the search button in the nav. Its file is
// fetched the first time it opens: gone after a deploy, that reloads for the
// new build (ErrorBoundary), and anything else wrong in it just closes it,
// so ⌘K can try again, instead of blanking the page.
function ClearIntro() {
  useEffect(() => {
    delete document.documentElement.dataset.intro;
  }, []);
  return null;
}
function PaletteHost() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    const onKey = (e) => {
      if (isPaletteKey(e)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('tp:palette', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('tp:palette', onOpen);
    };
  }, []);
  if (!open) return null;
  return (
    <ErrorBoundary fallback={<Shut onClose={close} />}>
      <Suspense fallback={<SheetSkeleton kind="palette" label="Loading command palette" />}>
        <CommandPalette onClose={close} />
      </Suspense>
    </ErrorBoundary>
  );
}

// The universe map is the front door (/) and keeps one page while its URL
// follows the selection (/universe/marvel). Both routes render the same
// element (Front, which holds the map), so React keeps the one map across
// them: picking a planet at /, or the wordmark from /universe/marvel, moves
// the camera instead of building the universe again. Middle-earth's places
// (/middle-earth/moria) keep one page the same way, so its map stays up,
// and so do the galaxy's systems (/galaxy/hoth), so a jump from one to the
// next keeps the one scene (its missions' briefings are pages of their own).
// Avengers HQ's buildings (/avengers/compound/gate) keep one page the same way, so the
// compound stays loaded while a game opens and closes over it.
// The portfolio's six pages are one feed (components/feed): reach the end of
// one and the next begins under it, with the address following the scroll, so
// they share a key too.
const pageKey = (pathname) =>
  pathname === '/' || pathname.startsWith('/universe')
    ? '/universe'
    : pathname.startsWith('/middle-earth')
      ? '/middle-earth'
      : inHq(pathname)
        ? '/avengers/compound'
        : /^\/galaxy(\/[a-z0-9-]+)?$/.test(pathname)
        ? '/galaxy'
        : categoryAt(pathname)
          ? '/feed'
          : pathname;

// the core pages, fetched ahead so a click on one opens at once (a bigger
// screen's: a phone's feed fetches its next page as it's read, Feed.jsx)
const fetchPages = () => {
  ahead(loadFeed());
  Object.values(FEED_LOADERS).forEach((load) => ahead(load()));
  ahead(import('./components/Hyperspace'));
  // so the first ⌘K opens at once, instead of showing nothing while it loads
  ahead(import('./components/CommandPalette'));
};
// at the first reach for the nav, a link or ⌘K: a project's own page (a
// card's click opened onto a blank while it came), and on a phone, which
// fetches nothing at idle, the palette (the nav's search) and the jump too
const fetchReached = (phone) => {
  ahead(import('./pages/ProjectDetail'));
  if (!phone) return;
  ahead(import('./components/CommandPalette'));
  ahead(import('./components/Hyperspace'));
};
// (at the front door, after this long if nothing's asked for them sooner)
const PAGES_LATER_MS = 20000;

// a view's code, fetched as the veil between the two views comes (ViewWay.jsx),
// so the router has less to wait for once it's told: the feed, or the map's page and, where a
// scene will be drawn (not on a phone, which stays on Classic; not with 3D off), the map's scene
// and the runtime under it, which the page would otherwise ask for only once it was up
// (as the launch does on its way to the map: launch/Launch.jsx)
const warmView = (view) => {
  if (view !== 'universe') return void ahead(loadFeed());
  ahead(loadUniverse());
  if (handheld()) return;
  // (the chip's grade fetched here, not in the shell: lib/gpu brings the
  // device tables and the probe, about 10 kB gzipped every visit would parse)
  ahead(
    import('./lib/gpu').then((g) => {
      if (!g.resolve3D(g.mode3D(), g.gpu())) return;
      ahead(import('./components/universe/scene'));
      ahead(import('./runtime'));
    }),
  );
};

// The map made ahead while a classic page is read (the two sites a step
// apart: docs/decisions/2026-12-13-the-map-is-kept-under-a-classic-page.md).
// Its code (the page, the scene, the renderer) is fetched once the page is
// idle, and the rest (the ship's model) as the switch is reached for, so a
// first switch waits on less. Only on a device that may have the map and
// would not be asked first (lib/viewWay's mayFetchMap): never a phone, not
// with 3D off, not on a limited budget or with Data Saver on, and only from a
// classic page. The graphics chip is looked at here, at idle, not in the shell.
let mapCode = null;
let mapRest = null;
// Check the address before fetching the probe, then again in case it changed.
const currentView = () => viewOf(window.location.hash.slice(1).split(/[?#]/)[0] || '/');
const mayMap = () =>
  !mayProbeMap(handheld(), currentView())
    ? Promise.resolve(false)
    : Promise.all([import('./lib/gpu'), import('./lib/device'), import('./components/worlds/worlds')]).then(([g, d, w]) => {
        const three = g.resolve3D(g.mode3D(), g.gpu()); // (the chip looked at first, so a weak one counts: WorldGate's look)
        return mayFetchMap({ phone: handheld(), three, ask: d.worldCheck(w.WORLD_MB['/universe'] ?? 6, d.device()).ask, view: currentView() });
      });
const fetchMap = () => (mapCode ??= Promise.all([loadUniverse(), import('./components/universe/scene'), import('./runtime/browser')]).catch(() => (mapCode = null)));
const fetchMapRest = () =>
  (mapRest ??= Promise.all([import('./components/universe/crews'), import('./components/universe/shipLoad')])
    .then(([c, m]) => {
      const ship = c.parseShip(local.get(c.SHIP_KEY));
      if (ship) m.shipAhead(ship);
    })
    .catch(() => (mapRest = null)));
const mapAhead = (rest = false) =>
  ahead(
    mayMap().then((ok) => {
      if (!ok) return;
      fetchMap();
      if (rest) fetchMapRest();
    }),
  );

// A foldable can cross the phone threshold while the site is open.
function watchScreen(changed) {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
}

// An address the compound had before it moved under /avengers/compound (a
// building's, /avengers/gate) goes on to its new one, and anything else under
// the page to the page (avengers/world/links.js's movedTo), the old entry replaced.
function AvengersMoved() {
  const { pathname, search } = useLocation();
  return <Navigate to={`${movedTo(pathname) ?? '/avengers'}${search}`} replace />;
}

function Gate({ pathname, children }) {
  return bigScreenOnly(pathname) ? <WorldGate pathname={pathname}>{children}</WorldGate> : children;
}

function Shell() {
  const phone = useSyncExternalStore(watchScreen, handheld, handheld);
  const { pathname } = useLocation();
  const page = pageKey(pathname);
  const controllerPath = pathname.replace(/\/+$/, '') || '/';
  const firstPage = useRef(page);
  // (the pages that are pages wear html[data-pages], from before the first
  // paint: index.html marks the address it opened at, this keeps it true)
  useLayoutEffect(() => markPages(pathname), [pathname]);
  // (a world on a bigger screen is the game alone: html[data-world] puts the
  // site's bar away and gives its room to the world, the view switch left on
  // the HUD's glass in the corner, Nav.jsx; a phone keeps the bar, over the
  // card that says the world needs a bigger screen)
  const world = !phone && worldPage(pathname);
  // Avengers Doomsday & HQ wear html[data-world='avengers'] for their Stark night look (styles/extras.css);
  // owning it here keeps data-world intact when moving directly between Avengers and another world.
  const worldAttr = !world ? null : pathname === '/avengers' || pathname === '/avengers/compound' || pathname.startsWith('/avengers/compound/') ? 'avengers' : '';
  useLayoutEffect(() => {
    const html = document.documentElement;
    if (worldAttr == null) return undefined;
    html.dataset.world = worldAttr;
    return () => {
      delete html.dataset.world;
    };
  }, [worldAttr]);

  useEffect(() => {
    const phone = handheld();
    // (the 3D jump's loader, hyperspace3d/load.js, at idle on a bigger screen; a phone takes it with a jump)
    const cancelWarm = phone ? null : onIdle(() => ahead(import('./components/hyperspace3d/load')), { timeout: 4000 });
    // At the front door the universe map's own code, maps and models come
    // first (the page is idle in between, so the idle callback came while
    // they were still loading): the pages are fetched once you reach for
    // the nav or ⌘K, or a while later. (A phone's front door is the home
    // page: components/handheld.)
    const door = firstPage.current === '/universe' && !phone;
    let cancelPages = phone || door ? null : onIdle(fetchPages);
    // (and the map's code after them, on a classic page: mapAhead above; never a phone)
    const cancelMap = phone || door ? null : onIdle(() => mapAhead(), { timeout: 8000 });
    // (the rest as the switch is reached for: a pointer over it, or the focus on it)
    const reachMap = (e) => !phone && e.target.closest?.('.view-switch') && mapAhead(true);
    document.addEventListener('pointerover', reachMap);
    document.addEventListener('focusin', reachMap);
    let reached = false;
    const go = () => {
      if (reached) return;
      reached = true;
      stop();
      if (!door) return fetchReached(phone);
      cancelPages = onIdle(() => {
        fetchPages();
        fetchReached(false);
      });
    };
    const key = (e) => (e.metaKey || e.ctrlKey) && go();
    // (on a phone the nav and a project's card alone: a touch that starts a scroll is over a link as often as not)
    const reach = (e) => e.target.closest?.(phone ? 'header, nav, a[href*="/projects/"]' : 'header, nav, a[href]') && go();
    const timer = door ? setTimeout(go, PAGES_LATER_MS) : null;
    const stop = () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', key);
      document.removeEventListener('pointerover', reach);
      document.removeEventListener('focusin', reach);
    };
    window.addEventListener('keydown', key);
    document.addEventListener('pointerover', reach);
    document.addEventListener('focusin', reach);
    return () => {
      stop();
      document.removeEventListener('pointerover', reachMap);
      document.removeEventListener('focusin', reachMap);
      cancelPages?.();
      cancelMap?.();
      cancelWarm?.();
    };
  }, []);

  return (
    // (the wallet outside the link to the other pilots: the roster reads it too)
    <EconomyProvider>
    <SkillsProvider>
    <OnlineProvider>
      <div className="backdrop" aria-hidden="true" />
      <Ambience />
      <PageWorldSlot />
      <ScrollToTop />
      <PadNavigation mixedRoute={/^\/(avengers|scranton|cybertron|albuquerque|c-137|dot-matrix)(?:\/|$)/.test(controllerPath) && !controllerPath.startsWith('/dot-matrix/') ? controllerPath : ''} scenePointer={controllerPath === '/middle-earth'} pageControls={!bigScreenOnly(controllerPath) || ['/music', '/deathstar', '/invincible', '/avengers', '/middle-earth', '/caribbean'].includes(controllerPath)} />
      <Nav world={world} />
      <main id="main" tabIndex={-1} className="relative z-10 outline-none">
        {/* (every feed page shares a page key, so it's the path that lets the nav's links clear an error) */}
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<PageSkeleton />}>
            <Handheld pathname={pathname}>
            <div key={page} className="page-enter">
              <Gate pathname={pathname}>
              <Routes>
                <Route path="/" element={<Front />} />
                {/* the portfolio: six pages, one feed */}
                <Route path="/home" element={<Feed loaders={FEED_LOADERS} />} />
                <Route path="/experience/:roleId?" element={<Feed loaders={FEED_LOADERS} />} />
                <Route path="/projects" element={<Feed loaders={FEED_LOADERS} />} />
                <Route path="/projects/:id" element={<ProjectDetail />} />
                <Route path="/resume" element={<Feed loaders={FEED_LOADERS} />} />
                <Route path="/contact" element={<Feed loaders={FEED_LOADERS} />} />
                <Route path="/travel" element={<Feed loaders={FEED_LOADERS} />} />
                <Route path="/caribbean" element={<Caribbean />} />
                <Route path="/invincible" element={<Invincible />} />
                <Route path="/hogwarts" element={<Hogwarts />} />
                <Route path="/terminal" element={<Terminal />} />
                <Route path="/deathstar" element={<DeathStar />} />
                <Route path="/deathstar/inside" element={<DeathStarInside />} />
                <Route path="/galaxy/:system?" element={<Galaxy />} />
                <Route path="/curve" element={<Curve />} />
                <Route path="/galaxy/:system/mission" element={<GalaxyMission />} />
                <Route path="/galaxy/:system/surface" element={<GalaxySurface />} />
                <Route path="/fly/:planet?" element={<Fly />} /> {/* planet flight */}
                <Route path="/music" element={<Music />} />
                <Route path="/middle-earth/road" element={<TheRoad />} />
                <Route path="/middle-earth" element={<ToBagEnd />} />
                <Route path="/middle-earth/study" element={<RedBook />} />
                <Route path="/middle-earth/map" element={<MiddleEarth />} />
                <Route path="/middle-earth/:place" element={<MiddleEarth />} />
                <Route path="/scranton" element={<Scranton />} />
                <Route path="/avengers" element={<Avengers />} />
                <Route path="/avengers/compound/:place?" element={<AvengersCompound />} />
                <Route path="/avengers/citadel" element={<MarvelCitadel />} />
                <Route path="/avengers/*" element={<AvengersMoved />} />
                <Route path="/cybertron" element={<Cybertron />} />
                <Route path="/albuquerque" element={<Albuquerque />} />
                <Route element={<ArrivalRoute />}>
                  <Route path="/c-137" element={<RickMorty />} />
                  <Route path="/c-137/citadel" element={<Citadel />} />
                  <Route path="/c-137/:planet" element={<RmPlanet />} />
                </Route>
                <Route path="/dot-matrix" element={<DotMatrix />} />
                <Route path="/dot-matrix/64" element={<Mario64 />} />
                <Route path="/dot-matrix/minecraft" element={<Minecraft />} />
                <Route path="/earth" element={<Earth />} />
                <Route path="/battlefront/:level?/:mode?" element={<Battlefront />} />
                <Route path="/universe/:id?" element={<Front />} />
                <Route path="/changes" element={<Changes />} />
                <Route path="/worlds" element={<Worlds />} />
                <Route path="/dickansh" element={<Dickansh />} />
                <Route path="/tatooine" element={<Tatooine />} />
                <Route path="/stream" element={<StreamView />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              </Gate>
            </div>
            </Handheld>
          </Suspense>
        </ErrorBoundary>
      </main>
      {pathname !== '/terminal' && pathname !== '/tatooine' && pathname !== '/deathstar' && pathname !== '/deathstar/inside' && page !== '/universe' && page !== '/galaxy' && page !== '/curve' && !pathname.endsWith('/surface') && !pathname.startsWith('/battlefront') && <Footer />}
      <ScrollSaber />
      <Guide />
      <TourHost />
      <Lightspeed />
      <WayCover />
      <HomeLanded />
      <Cutscene />
      <ViewWay warm={warmView} />
      <PaletteHost />
      <SettingsHost />
      {!phone && (
        <ErrorBoundary fallback={<ClearIntro />}>
          <Suspense fallback={null}>
            <Launch />
          </Suspense>
        </ErrorBoundary>
      )}
    </OnlineProvider>
    </SkillsProvider>
    </EconomyProvider>
  );
}

// Middle-earth's front door is Bilbo's desk in Hobbiton, the Red Book open at the page asked
// (docs/decisions/2026-12-13-the-red-book-is-read-in-bag-end.md); the study page is /middle-earth/study
// (the Road's end, ?from=road, still lands in the study, where the Road is won and its journal written)
function ToBagEnd() {
  const [q] = useSearchParams();
  if (q.get('from')) return <Navigate replace to={`/middle-earth/study?${q}`} />;
  return <Navigate replace to={`/middle-earth/shire?read=${encodeURIComponent(q.get('page') || 'bag-end')}`} />;
}

export default function App() {
  return (
    <HashRouter>
      <ThemeProvider>
        <AchievementProvider>
          <FunProvider>
            <Shell />
          </FunProvider>
        </AchievementProvider>
      </ThemeProvider>
    </HashRouter>
  );
}
