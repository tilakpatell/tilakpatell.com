import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { local, useDocumentTitle, useReducedMotion } from '../lib/hooks';
import { audioContext } from '../lib/audio';
import { byId } from '../components/universe/universes';
import { arrivalOf } from '../components/universe/playAs';
import { parseId } from '../components/universe/layout';
import { DIVE_MS, backOnMap, beyondPlan, crashPlan, divingNow, enterPlan, landAction, landPlan } from '../components/universe/flight';
import { beyondOf, parseWonder } from '../components/universe/deep';
import { DRIVE_KEY, destinationById, distanceTo, parseDrive, tourFrom } from '../components/universe/nav';
import { FLY_PAST } from '../components/universe/words';
import { dockAct } from '../components/universe/dockAct';
import { canonicalPlace, isPlaceId } from '../components/universe/places/ids';
import { cardRow } from '../components/universe/places/pageCard';
import { SHIP_KEY, crewById, parseShip } from '../components/universe/crews';
import { useShipyardPage } from '../components/universe/shipyard/useShipyardPage';
import { useAchievements } from '../components/Achievements';
import { VIEW_EVENT, addressNow, isMapPath, saveStart } from '../lib/view';
import { useView } from '../components/ViewSwitch';
import { portalSound } from '../components/universe/sounds';
import { handJumpTill, holdFor, holdJump, letHandedGo } from '../components/hyperspace3d/timeline';
import { CROSS_JOIN } from '../components/hyperspace3d/crossing';
import { canRide, warmCrossing } from '../components/hyperspace3d/load';
import { jumpEvent, warmCrewJump } from '../components/jumps/styles';
import { jumpOut } from '../components/jumps/jumpOut';
import { coverWay } from '../components/jumps/wayCover';
import { noteLanded } from '../lib/homeLanded';
import { mayFetchAhead, pageAhead } from '../lib/pageAhead';
import { worldCheck } from '../lib/device';
import { handheld } from '../lib/handheld';
import { WORLD_MB, worldAt } from '../components/worlds/worlds';
import { cutsceneWay, nearWorld, pressWorld, readyWays } from '../components/cutscene/wayIn';
import { fromPick, fromSave, wayIn } from '../components/curve/wayIn';
import { forgetSaved, readSaved, shipOfWhere } from '../components/universe/arrival/where';
import { onCurveReady } from '../components/curve/ready';
import UniverseMap from '../components/universe/UniverseMap';
import UniversePanel from '../components/universe/UniversePanel';
import Comms from '../components/universe/Comms';
import StartChoice from '../components/universe/StartChoice';
import Beyond from '../components/universe/Beyond';
import Online from '../components/universe/online/Online';
// the Hangar (the crew, the arms, the powers and the shipyard), in its own chunk: opened with H, or C on the crew
const HangarPanel = lazy(() => import('../components/hangar/HangarPanel'));
import { TAB_KEY, readTab } from '../components/hangar/hangarRules';
import { useSkills } from '../components/hangar/skills/useSkills';
import { useOnline } from '../components/universe/online/useOnline';
import EarnNote from '../components/universe/EarnNote';
import ArriveLine from '../components/universe/ArriveLine';
import CardMark from '../components/universe/CardMark';
import { ARRIVE_MS, CARD_KEY, arriveLine, cardAfter, cardMarkShown } from '../components/universe/stationCard';
import { usePay } from '../components/universe/useEarn';
import { goodStanding } from '../components/universe/economy';
import { createPayLedger } from '../components/universe/earnRules';
import { pocketOf, registerPocket } from '../components/expanse/pocket';
import { createRegistry } from '../components/worlds/registry';
import { useTouring } from '../components/tour/useTouring';
import { localSaves, runtime, worldStore } from '../runtime';
import DescentProgress from '../components/universe/landing/DescentProgress';
import { createDescent } from '../components/universe/landing/descent';
import FlightBackdrop from '../components/universe/menu/FlightBackdrop';
import FlightMenu from '../components/universe/menu/FlightMenu';
import { useFlightMenu, useFlightMode } from '../components/universe/menu/useFlightMenu';
import HudShift from '../components/universe/HudShift';
import { useHudSkin } from '../components/universe/useHudSkin';
import { flightQuiet } from '../components/universe/menu/dress';
import LookPrompt from '../components/universe/menu/LookPrompt';
import { useControls } from '../components/universe/useControls';
import { placeMarket } from '../components/universe/market/trade';

const PORTAL = '#97ce4c';
// the phone outside the home system (universe/phone.js): its lock screen, fetched
// only when it's picked up, and the saffron wash into what it unlocks
const PhoneOverlay = lazy(() => import('../components/dickansh/PhoneOverlay'));
// (the nav map, M: fetched the first time it opens)
const NavMap = lazy(() => import('../components/universe/NavMap'));
const SAFFRON = '#ff9a2a';
const PHONE_MS = 700;
// The colour the page washes out in as it leaves (`leaving`, as it's set): the cloud a dive came
// down through, the phone's saffron, the portal's green, the black on the way beyond, a dive's or a
// crash's place's own. The next page comes up under the same colour (components/jumps/wayCover.js)
const fadeOf = (leaving) =>
  leaving?.colour ?? (leaving?.mode === 'phone' ? SAFFRON : leaving?.mode === 'portal' ? PORTAL : leaving?.mode === 'beyond' ? '#000' : leaving?.mode === 'dive' || leaving?.mode === 'crash' ? byId(leaving.id).palette.base : undefined);
const PANEL_KEY = 'tp-universe-panel'; // 'tucked' once the panel's been put away
// In a narrow touch viewport the open panel covers the flight controls.
// Tuck it on launch only where thumbs.css hides the grid.
const PANEL_COVERS_CONTROLS = '(pointer: coarse) and (max-width: 767px) and (min-height: 501px), (pointer: coarse) and (max-height: 500px) and (max-width: 739px)';
// (the page you go into knows you came from the map, so its way out can be
// back to space: the Citadel's)
const FROM_MAP = { state: { from: 'universe' } };
const hasCruiserArrival = (to) => to === '/c-137' || to?.startsWith('/c-137/');
const groundEntry = (to, ship, approach = 'land') =>
  hasCruiserArrival(to) ? { state: { from: 'universe', ship, approach } } : FROM_MAP;
// how long at most the Star Wars gate's hyperspace waits for the galaxy to
// draw, the tunnel held (past 4 s with the galaxy's loading line in it,
// hyperspace3d/timeline.js): the crawl that used to cover a slow load is gone
const GATE_HOLD = 20000;
// and the Curve's portal ride, held in its vortex for the Curve to draw
// (curve/ready.js): the ride is its loading
const CURVE_HOLD = 20000;
// and the menu's still, as it goes, for the map's next frame under it (its 'uncovered' event): at most
const STILL_LIFT = 300;

// The galaxy's page and its scene, fetched once its gate is picked or
// flown into, so the jump into it isn't waiting on them (App.jsx loads the
// page lazily, and the page its scene), as galaxy/travel.js fetches a
// world's surface on the way down to it.
let galaxyFetched = null;
const prefetchGalaxy = () => (galaxyFetched ??= Promise.all([import('./Galaxy'), import('../components/galaxy/scene')]).catch(() => (galaxyFetched = null)));
// and the Curve's, as a crossing into it begins
let curveFetched = null;
const prefetchCurve = () => (curveFetched ??= Promise.all([import('./Curve'), import('../components/curve/scene')]).catch(() => (curveFetched = null)));
// A page's code, its world's and its scene's, asked for at the press that goes into it (lib/pageAhead.js, by the
// loaders App.jsx hands over), so the way out of the map covers the download and the page finds them there. Not
// where the world gate would ask first (worlds/WorldGate.jsx: the visitor has not said yes yet), not on a phone,
// not with no scene drawn (`three`: the map flat, and the page changes at once)
const fetchAhead = (to, three) => {
  if (!to) return;
  const path = to.split(/[?#]/)[0];
  const mb = WORLD_MB[worldAt(path)?.to ?? path] ?? 0; // (a page inside a world is that world's download: a C-137 planet, a star system)
  if (mayFetchAhead({ ask: worldCheck(mb).ask, phone: handheld(), three })) pageAhead(to);
};

// The universe map: every fandom on the site is a planet, and you travel
// between them, flying a ship of your choice (remembered between visits,
// each fitted out in the hangar its own way: outfit.js) or letting the
// camera take you. The URL is the selection (/universe/marvel),
// swapped in place so a link shares the view and Back leaves the map in one
// press. The page accent follows the selected universe, so the panel
// recolours as you go. Fly into a planet too fast and the crash takes you
// into its page; fall into the black hole out in deep space and you're
// through to a friend's universe, their own site (deep.js's `beyond`).
// Gone online (online/), everyone else flying it right then is there too,
// in their own ships: allies, or fair game. The nav map (M, or its button:
// NavMap.jsx) charts it all and sends you anywhere by the drive picked
// there (nav.js: hyperspeed, super speed or cruise; kept between visits),
// which is how picking a place anywhere else on the page goes too.
export default function Universe({ ask = false }) {
  const { pathname, search, state: routeState } = useLocation();
  // (come back up out of a generated planet, from its ground: the ship starts over that planet's air, climbing on)
  const risen = routeState?.from === 'fly';
  const atRoot = pathname === '/';
  // a pocket universe (/universe?seed=marble): the Expanse past the rim made
  // from its own seed, and kept on /worlds (expanse/pocket.js)
  const pocketWord = pocketOf(search).word;
  const pocket = useMemo(() => pocketOf(`?seed=${encodeURIComponent(pocketWord)}`), [pocketWord]);
  useEffect(() => {
    if (pocket.pocket) registerPocket(createRegistry(worldStore()), pocket).catch(() => {});
  }, [pocket]);
  useDocumentTitle(atRoot ? null : 'The universe'); // the front door keeps the site's own title
  const navigate = useNavigate();
  const param = useParams().id;
  const selected = parseId(param);
  const selectedRef = useRef(selected); // (for the scene's events, which keep their first render's closure)
  selectedRef.current = selected;
  const universe = byId(selected);
  // a link out to a wonder (/universe/aurelia): the ship starts parked beside it, and the panel shows it
  const wonder = parseWonder(param);
  const wonderDest = wonder ? destinationById(wonder) : null;
  // a link out to a generated place (/universe/E:1,0:0:0): the scene finds it (the page never makes a sector), and the ship starts there
  const place = wonder ? null : canonicalPlace(param);
  const placeRef = useRef(place); // (for the scene's events, as selectedRef)
  placeRef.current = place;
  // The map no longer flies its old pocket of the Curve, the Curve being its
  // own universe: a link to one of its places (/universe/nuptia, the Citadel) opens that
  // place in the Curve, and a pilot whose save is inside it takes off in the
  // Curve, by the place nearest (curve/wayIn.js's fromPick and fromSave; the
  // spawn doesn't resume there either, arrival/start.js). The save is
  // forgotten as it goes, so a way home from the Curve lands on the map
  // rather than being sent back
  useEffect(() => {
    if (pocket.pocket) return;
    if (param) {
      const to = fromPick(selected ?? wonder);
      if (to) navigate(to, { replace: true });
      return;
    }
    const saves = localSaves();
    const saved = readSaved(saves);
    const to = saved ? fromSave(shipOfWhere(saved)) : null;
    if (!to) return;
    forgetSaved(saves);
    navigate(to, { replace: true });
  }, [param, selected, wonder, pocket.pocket, navigate]);
  const [mapState, setMapState] = useState('loading'); // ('live', 'loading' or 'flat': whether a scene runs to find it)
  const [found, setFound] = useState(null); // ({ id, dest }: what the scene found for a place, dest null for nothing there)
  const [docked, setDocked] = useState(null); // (the station the ship's docked at)
  const [inStation, setInStation] = useState(false); // (on foot in a station's inside: the menu's Leave the station)
  const [at, setAt] = useState(null); // (and the hand-made place it's at)
  const reduced = useReducedMotion();
  const map = useRef({ live: false, dive: () => 0, escape: () => false, whole: () => false, travel: () => false, useAid: () => null, where: () => null, place: () => null, fetchPlace: async () => null, nearby: () => [], chart: () => null, look: null }); // the 3D map, while it's drawing
  const comms = useRef(null);
  const [ship, setShip] = useState(() => parseShip(local.get(SHIP_KEY)));
  const crew = crewById(ship);
  const online = useOnline(); // (OnlineProvider, above the pages: the link stays up off the map)
  const { setKind, setLoadout } = online;
  useEffect(() => setKind(ship), [setKind, ship]);
  // (the crew's own jump and Rick's portal, which any ship flies into here, fetched as the map opens: jumps/styles.js)
  useEffect(() => {
    warmCrewJump(crew?.jump);
    warmCrewJump('portal');
  }, [crew?.jump]);
  // The great portals' crossings (hyperspace3d/crossing.js): the ships that
  // come out of them, fetched while the map is loading (most
  // are the map's own traffic's files, loaded once for both), and a crossing
  // home from the galaxy or the Curve, held inside its portal till the map
  // has come up under it (or given up on its scene)
  useEffect(() => {
    if (mapState === 'loading') {
      // (fetched behind the map's loading page, not in its first seconds: the
      // owner's "Dont load in until EVERYTHING is loaded"; scripts/reveal-check.mjs)
      warmCrossing('gate');
      warmCrossing('rift');
      return undefined;
    }
    letHandedGo();
    if (mapState !== 'live') return undefined;
    const t = setTimeout(() => {
      warmCrossing('gate');
      warmCrossing('rift');
    }, 4000);
    return () => clearTimeout(t);
  }, [mapState]);
  // the wallet (economy.js): what the scene pays for, a good standing
  // reached and an alliance made earn into it, with a note over the HUD
  const { pay, notes: earned } = usePay({ client: online.client });
  // (a level is paid for once a visit: lost and won back with a shot at the
  // law and a hunter down, it's no living)
  const [stood] = useState(createPayLedger);
  // each ship's paint job (kept between visits), while it's still earned
  const { unlocked, unlock } = useAchievements();
  // (the paint jobs, the Shipyard's door and what Apply does: shipyard/useShipyardPage.js, which the galaxy uses too)
  const { loadout, yard, setYard, applyDraft, yardNote, live } = useShipyardPage({ ship, unlocked });
  const { fx: skillFx, picks: powerPicks } = useSkills(); // (the skill tree's effects and the powers picked, the Hangar's: on the ship as its loadout is)
  useEffect(() => setLoadout(loadout), [setLoadout, loadout]);
  // the Hangar's tab, the one last used (this browser's: hangarRules.js's TAB_KEY)
  const [hangarTab, setHangarTabState] = useState(() => readTab(local.get(TAB_KEY)));
  const setHangarTab = useCallback((t) => {
    setHangarTabState(t);
    local.set(TAB_KEY, t);
  }, []);
  // the nav map, and the drive picked on it (kept between visits)
  const [charting, setCharting] = useState(false);
  const [phone, setPhone] = useState(false); // the phone picked up: its lock screen
  const [drive, setDriveState] = useState(() => parseDrive(local.get(DRIVE_KEY)));
  const driveRef = useRef(drive); // (for the tour's later legs: the drive as it is then)
  driveRef.current = drive;
  const setDrive = (d) => {
    const next = parseDrive(d);
    setDriveState(next);
    local.set(DRIVE_KEY, next);
  };
  const jumped = useRef(false); // the crew's had their say about a jump this visit
  const skyHold = useRef(null); // a jump held in its tunnel while the sky of where it comes out is made (universe/mapSky.js)
  const lengthHold = useRef(null); // and for its length (it lets itself go)
  const [leaving, setLeaving] = useState(null); // { id, mode } once Enter is pressed
  const [diving, setDiving] = useState(null); // a generated planet the scene dives into, till its hand-off or a give-up (flight.js's divingNow)
  // the front door's choice, on a first arrival; never under the intro (the
  // welcome asks it, and a dialog hidden under the cover would take its focus)
  const [asking, setAsking] = useState(() => ask && !['covered', 'intro'].some((k) => k in document.documentElement.dataset));
  // the panel, put away to give the map the room (remembered between visits)
  const [tucked, setTucked] = useState(() => local.get(PANEL_KEY) === 'tucked');
  const tuck = (on) => {
    setTucked(on);
    local.set(PANEL_KEY, on ? 'tucked' : 'open');
  };
  // (a site tour brings the panel out, put away or not, and the page makes
  // room for it as the panel does: UniversePanel.jsx)
  const siteTour = useTouring();
  // the quiet HUD (spec: docs/superpowers/specs/2026-11-18-quiet-hud-design.md): on the drawn map, ship or camera, the side panel,
  // the nav and the corner's tools go, and the flight menu (Esc) has them; with no ship, LookPrompt's line has what the panel was for
  // (from the loading on, menu/dress.js's flightQuiet, as the galaxy's: nothing up over the loading that goes as the map comes)
  const quiet = flightQuiet(mapState);
  // (docked at a station, or at a hand-made place that keeps a market, the side panel comes back with the place's card:
  // its market, its hangar; it goes again as the ship leaves)
  // (flying, and on foot in a station, the panel is asked for and never opens by itself: stationCard.js. Its key and its
  // mark open it; docking, leaving and Esc shut it. What it holds, the Market with it, is as it was)
  const [cardOpen, setCardOpen] = useState(false);
  const cardOn = useRef(false); // (for Escape's listener)
  cardOn.current = cardOpen;
  const card = (what) => setCardOpen((o) => cardAfter(o, what));
  const panelNow = !quiet || siteTour || cardOpen;
  const tuckedNow = (quiet ? !panelNow : tucked || !panelNow) && !siteTour;
  // arriving at a station: its name and its page's own line, four seconds (stationCard.js's arriveLine)
  const [arrival, setArrival] = useState(null);
  useEffect(() => {
    if (!arrival) return undefined;
    const t = setTimeout(() => setArrival(null), ARRIVE_MS);
    return () => clearTimeout(t);
  }, [arrival]);
  const [controls, setControls] = useControls(); // (the flight settings: the scene's, and the menu's Settings tab)
  // the menu: over the flying, not over a dive, the nav map, the Hangar, the phone or the front door's choice
  const menuOk = quiet && !leaving && !diving && !charting && !phone && !yard && !asking;
  const menu = useFlightMenu({ enabled: menuOk });
  // the HUD's character: the ship's dress, or the world's whose region it's in (universe/hudSkin.js)
  const readWhere = useCallback(() => map.current.where?.() ?? null, []);
  const look = useHudSkin({ ship, read: readWhere });
  // (within a world's reach, its entry cutscene readied: its script, whether this browser can play it, its first clip)
  useEffect(() => readyWays(), []); // (whether this browser can play an entry cutscene, asked once the map is quiet: cutscene/wayIn.js)
  useEffect(() => void (look.world && nearWorld(byId(look.world)?.to)), [look.world]);
  const menuOn = useRef(false); // (for Escape's listener, made once a change of what it reads)
  menuOn.current = menuOk;
  const { openMenu, closeMenu, openShip } = menu;
  // the nav map's door (M, J with nowhere picked, the corner's button): flying, the menu on its Map tab, which is the
  // nav map (and again, back to flying); with no ship, the nav map's own dialog
  const onChart = menu.open && menu.tab === 'map';
  const toMap = () => {
    if (!menuOn.current) setCharting((o) => !o);
    else if (onChart) closeMenu();
    else openMenu('map');
  };
  const toMapNow = useRef(toMap); // (for the scene's events, which keep their first render's closure)
  // The menu's still (FlightBackdrop, an opaque picture of the map as it opened) while the menu or the nav map is
  // up: the map steps under it but isn't drawn (`covered`, the scene's underStill.js). As it goes, the still waits
  // for the map's next frame (its 'uncovered' event), so what it lifts off is the map now, not the frame it was
  // copied from; or STILL_LIFT ms at most, should no frame come (a menu opened and shut inside one of them).
  const stillWanted = (menu.open || charting) && !leaving && mapState === 'live';
  const [stillHeld, setStillHeld] = useState(false);
  useEffect(() => {
    if (stillWanted) return void setStillHeld(true);
    const id = setTimeout(() => setStillHeld(false), STILL_LIFT);
    return () => clearTimeout(id);
  }, [stillWanted]);
  const stillUp = stillWanted || (stillHeld && !leaving && mapState === 'live');
  // a controller's Start (and B while it's up): the menu opened and shut, as Esc's is (universe/controls.js's PAD_PRESSES)
  const padMenu = (what) => {
    if (what === 'close' || menu.open) closeMenu();
    else if (menuOn.current) openMenu();
  };
  const padMenuNow = useRef(padMenu);
  padMenuNow.current = padMenu;
  toMapNow.current = toMap;
  // a trip asked for in the menu (its map's go, a delivery's Fly there): the map is frozen under the menu, and a
  // frozen scene takes no trip (trips.js). So the menu shuts, and the trip is made once the scene has heard (its
  // props reach it in the map's own effect, which runs before this one)
  const afterMenu = useRef(null);
  useEffect(() => {
    if (menu.open) return;
    const run = afterMenu.current;
    afterMenu.current = null;
    run?.();
  }, [menu.open]);
  const fromMenu =
    (fn) =>
    (...a) => {
      audioContext(); // (inside the press, so the trip can sound: it's made a moment after it)
      afterMenu.current = () => fn(...a);
      closeMenu();
    };
  // (kept through a way out too: the nav dropping back in over a dive's wash, gone again with the world, was a flicker)
  useFlightMode(quiet);
  const timer = useRef(0);
  const asked = useRef(false); // (a dive's route asked of the router: past that, a give-up leaves the page covered)
  const trip = useRef(null); // a jump out (jumps/jumpOut.js): this page gone first, its dark coming late changes nothing
  // Back on the map before the world went up (flight.js's backOnMap): this page, still mounted under
  // a world not up yet, thaws, its leave's timer let go so the route it asked for can't go after all
  // (read off the window's own address, and on its step back: React's location may never have shown the world's)
  useEffect(() => {
    const look = () => {
      if (!backOnMap({ leaving, asked: asked.current, map: isMapPath(addressNow() ?? pathname) })) return;
      clearTimeout(timer.current);
      asked.current = false;
      setLeaving(null);
      map.current?.undive?.(); // (and the scene's own dive let go: its camera back where it began, the ship flying again)
    };
    look();
    window.addEventListener('popstate', look);
    return () => window.removeEventListener('popstate', look);
  }, [leaving, pathname]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      trip.current?.cancel();
    },
    [],
  );
  // a trip on through the gate: to a star system picked on the nav map, the
  // ship flies to the gate, and when it parks there the page goes on in
  const onward = useRef(null); // { via, to }
  // the grand tour (nav.js's tourFrom): every place in turn, the crew talking
  const tour = useRef(null); // { ids, i, timer }
  const [touring, setTouring] = useState(null); // { i, n, next } for the pill
  const stopTour = useCallback(() => {
    if (!tour.current) return;
    clearTimeout(tour.current.timer);
    tour.current = null;
    setTouring(null);
  }, []);
  useEffect(() => () => clearTimeout(tour.current?.timer), []);

  // flying to another pilot (the roster's “Fly to”, or its “Go” from
  // another page: useOnline's follow): once the ship's in and they're
  // flying here in sight, the autopilot takes it to them (scene.js's
  // `pilot:<id>`, by the drive picked). Tried till it goes; the trip's end
  // (there, gone, or the stick taken back) or the follow's own minute
  // forgets it
  const { followId, follow } = online;
  const followRef = useRef(null); // the pilot whose trip is under way
  useEffect(() => {
    if (!followId || !ship) return undefined;
    const go = () => {
      if (followRef.current === followId) return true;
      if (!map.current.live || !map.current.travel(`pilot:${followId}`, driveRef.current)) return false;
      followRef.current = followId;
      stopTour();
      onward.current = null;
      setCharting(false);
      return true;
    };
    if (go()) return undefined;
    const t = setInterval(() => go() && clearInterval(t), 500);
    return () => clearInterval(t);
  }, [followId, ship, stopTour]);
  useEffect(() => {
    if (!followId) followRef.current = null;
  }, [followId]);

  // out of the cockpit's launch (components/launch, or ⌘K's replay): flying the
  // ship it was, with no question first. Sat down in the cockpit with no
  // ship yet (a first visit), that one's made under it as you sit there
  // (tp:board, again if you change seats), so the flash comes out on a
  // ship that's ready; a replay keeps the ship it's flying until the flash.
  const boarding = useRef(false);
  const flyingNow = useRef(ship);
  flyingNow.current = ship;
  useEffect(() => {
    const arrive = (e) => {
      boarding.current = false;
      const id = parseShip(e.detail?.ship);
      if (id) setShip(id);
      setAsking(false);
    };
    const board = (e) => {
      const id = parseShip(e.detail?.ship);
      if (!id || (flyingNow.current && !boarding.current)) return;
      boarding.current = true;
      setShip(id);
      setAsking(false);
    };
    // a pick made anywhere else (the first visit's welcome, the view switch)
    // answers the front door's choice
    const picked = () => setAsking(false);
    window.addEventListener('tp:arrive', arrive);
    window.addEventListener('tp:board', board);
    window.addEventListener(VIEW_EVENT, picked);
    return () => {
      window.removeEventListener('tp:arrive', arrive);
      window.removeEventListener('tp:board', board);
      window.removeEventListener(VIEW_EVENT, picked);
    };
  }, []);

  // (not once the page is on its way out: the scene's last word as it's torn
  // down, or a key pressed on the way, mustn't pull the address back to the
  // map from the page it's leaving for)
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  const select = useCallback(
    (id) => {
      if (gone.current) return;
      navigate(id ? `/universe/${id}` : '/universe', { replace: true });
    },
    [navigate],
  );
  // a link's place, asked of the scene once it's drawing (off the main thread; dropped if the link or the map changes first)
  useEffect(() => {
    if (!place || mapState !== 'live') return undefined;
    let on = true;
    map.current.fetchPlace(place).then((dest) => on && setFound({ id: place, dest: dest ?? null }));
    return () => {
      on = false;
    };
  }, [place, mapState]);
  // the Star Wars gate picked: the galaxy behind it fetched while you fly there
  const toGalaxy = Boolean(universe?.to?.startsWith('/galaxy'));
  useEffect(() => {
    if (toGalaxy) prefetchGalaxy();
  }, [toGalaxy]);

  const pickShip = (id) => {
    audioContext(); // inside the press, so the engine can start
    setShip(id);
    local.set(SHIP_KEY, parseShip(id) ?? 'destroyer');
  };

  // Preserve the same dressed hull and crew the map last drew. The ticket
  // belongs only to this navigation; ordinary page visits keep their normal UI.
  const homeNavigation = (u, to, { mode, speed, dress, picture, place, colour } = {}) => {
    const kind = dress?.kind ?? ship;
    const label = crewById(kind)?.label;
    const ticket = noteLanded({
      id: u.id, to, place: place ?? u.label, crew: label ? [label] : [], kind,
      picture: picture ?? null, colour: colour ?? u.accent,
      arrival: !reduced && mode && dress ? { mode, speed, dress } : null,
    });
    return ticket ? { state: { ...FROM_MAP.state, homeFlight: ticket } } : FROM_MAP;
  };

  // into a place: the selected one (Enter, E), or a station whose sign was
  // clicked (`to`: somewhere inside it to go on to, a star system through the gate);
  // flown down into (the scene's dive), its fade in the `colour` of the cloud it came through;
  // `beam`: brought into the Star Wars gate's eye by the Maelstrom's pull (its jump joins at the flash);
  // `outcome`: 'crash', flown down into a world too fast, which brings the crash down itself (cutscene/wayIn.js);
  // into a world with somewhere of its own to come down (universes.js's `lands`: Middle-earth's Hobbiton), there
  const go = (u, to = u?.lands ?? u?.to, { colour = null, beam = false, entrySpeed = null, outcome = 'smooth' } = {}) => {
    if (!u || leaving || trip.current) return;
    setCharting(false);
    stopTour();
    let plan = enterPlan(u, { reduced, three: map.current.live, ship });
    // (flown down through its cloud already, the cruiser too washes out in the cloud's colour: a portal opened inside it,
    // in its own green, came after the dive it had)
    if (colour && plan.mode === 'portal') plan = { ...plan, mode: 'dive' };
    if (plan.mode === 'now') {
      navigate(to, groundEntry(to, ship));
      return;
    }
    fetchAhead(to, map.current.live); // (the page's code asked for first thing, under the jump or the dive)
    audioContext(); // inside the press, so the way out can sound
    const leave = { id: u.id, mode: plan.mode, ...(colour && plan.mode === 'dive' ? { colour } : {}) };
    setLeaving(leave);
    if (plan.mode === 'jump') {
      // the page changes under the jump's dark. Into the galaxy, its page
      // and scene are fetched now, and the jump's tunnel is held from the
      // change until the galaxy has drawn, so it clears onto the galaxy,
      // not its loading line
      const galaxy = Boolean(to?.startsWith('/galaxy'));
      if (galaxy) prefetchGalaxy();
      // The Star Wars gate picks its own crossing, whatever the ship: its
      // mouth sucks the ship in and the camera after it, out into the dark
      // between galaxies with ships coming out of it the other way
      // (hyperspace3d/crossing.js's 'gate', the ship riding it:
      // jumps/styles.js's `ride`), joined as the mouth begins to swell where
      // the gate's shot has it framed (from its own start, the mouth opening
      // ahead, flown in by hand), and held up to GATE_HOLD for the galaxy to
      // draw (no crawl comes between: the portal takes you straight into it)
      const gate = u.id === 'starwars';
      trip.current = jumpOut({ style: gate ? 'hyper' : crew?.jump, to, navigate: (page) => navigate(page, FROM_MAP), hold: galaxy, ...(galaxy ? { holdMost: GATE_HOLD } : {}), delay: plan.delay, ...(gate ? { ride: { look: 'gate' }, from: beam ? CROSS_JOIN : 0 } : {}) });
      return;
    }
    if (plan.mode === 'portal') portalSound();
    map.current.dive(u.id);
    const dress = map.current.shipDress?.();
    pressWorld(to, dress, outcome); // (a world with an entry cutscene: its page and its films fetched from the press, cutscene/wayIn.js)
    timer.current = setTimeout(() => {
      asked.current = true; // (the page is on its way: a landing's give-up from here on leaves it covered)
      const arrival = to === (u.lands ?? u.to) ? arrivalOf(u, { crew }) : null; // (and the next page comes up under its colour till its world has drawn: come down into, or flown into; a page of its own past the main one has no way in of its own)
      if (hasCruiserArrival(to)) { // (the cruiser's own arrival shot plays over its page: no cover, no cutscene)
        navigate(to, groundEntry(to, ship));
        return;
      }
      if (!cutsceneWay({ to, colour: fadeOf(leave), dress, arrival, outcome })) coverWay(fadeOf(leave), arrival); // (or its entry cutscene plays over it)
      const nav = Number.isFinite(entrySpeed) && arrival?.how === 'page'
        ? homeNavigation(u, to, { dress, mode: 'smooth', speed: entrySpeed })
        : FROM_MAP;
      navigate(to, nav);
    }, plan.delay);
  };
  // the card's one act (dockAct.js): at a home station “Dock”, which docks parked there and flies there from anywhere
  // else; never the page, which is the card's “Open the page” (openPage); a world's own verb as before
  const enter = () => {
    const act = dockAct(universe, { crew: Boolean(crew), live: map.current.live, at });
    if (act === 'dock') return void map.current.dockAt?.(universe.id);
    if (act === 'fly') return void travel(universe.id, drive);
    go(universe);
  };
  const openPage = () => go(universe);
  // Landed at a home station (places/homeBays.js): into its page, your crew on it (lib/homeLanded.js). Through its
  // screen, the screen filled the view as the scene's last frame, so the picture of the page on it is over the
  // change, and goes as the page comes (WayCover.jsx's 'screen'); straight in, the map washes out in the station's
  // colour as the ship goes on into the mouth (not frozen: 'home' leaves it flying), and the page flies up
  const homePage = (e) => {
    const u = byId(e.id);
    if (!u || leaving || trip.current) return;
    setCharting(false);
    stopTour();
    const to = e.to ?? u.to;
    const colour = e.colour ?? u.accent;
    const dress = map.current.shipDress?.();
    const landed = { dress, place: e.place, picture: e.picture, colour };
    if (e.from !== 'inside' && !reduced) fetchAhead(to, map.current.live); // (through its screen the page changes now)
    audioContext();
    if (e.from === 'inside') {
      asked.current = true;
      setLeaving({ id: u.id, mode: 'screen', colour }); // (and the map's HUD off it: none left standing on the page's picture)
      coverWay(colour, { how: 'screen', picture: e.screen ?? null });
      navigate(to, hasCruiserArrival(to) ? { state: { from: 'universe', arrive: 'station' } } : homeNavigation(u, to, landed));
      return;
    }
    const leave = { id: u.id, mode: 'home', colour };
    setLeaving(leave);
    timer.current = setTimeout(() => {
      asked.current = true;
      if (hasCruiserArrival(to)) {
        navigate(to, groundEntry(to, ship));
        return;
      }
      coverWay(colour, arrivalOf(u, { crew }));
      const mode = e.from === 'runIn' ? (e.crash ? 'crash' : 'smooth') : null;
      navigate(to, homeNavigation(u, to, { ...landed, mode, speed: e.entrySpeed }));
    }, reduced ? 0 : DIVE_MS);
  };
  // Into the Curve, its own universe now (pages/Curve.jsx): a Rick portal
  // onto it (the Curve Rift, or the gun fired at home) takes the page to
  // /curve, at the crossing's peak, where the scene says so ('curve'; the
  // ship held at the way in, never put in the map's old pocket). The crossing's
  // portal ride holds in its vortex till the Curve has drawn (curve/ready.js),
  // CURVE_HOLD at most, so the ride is the Curve's loading. It opens where a
  // trip through it was going, the gun's world, or the Citadel (curve/wayIn.js)
  const curveBound = useRef(false);
  const toCurve = (e) => {
    if (curveBound.current || leaving || trip.current) return;
    curveBound.current = true;
    onward.current = null;
    stopTour();
    setCharting(false);
    prefetchCurve();
    handJumpTill(onCurveReady, CURVE_HOLD);
    navigate(wayIn({ then: e.then }), FROM_MAP);
  };
  // the phone unlocked: the Dickansh and Deekbeggers Universe (its page keeps
  // the password the lock screen kept for it)
  const unlockPhone = () => {
    setPhone(false);
    if (leaving) return;
    setCharting(false);
    stopTour();
    if (reduced || !map.current.live) {
      navigate('/dickansh');
      return;
    }
    audioContext();
    portalSound();
    setLeaving({ id: 'phone', mode: 'phone' });
    timer.current = setTimeout(() => {
      coverWay(SAFFRON);
      navigate('/dickansh');
    }, PHONE_MS);
  };
  // the nav map's "straight in" for a system: the gate's jump, then the system
  const enterDest = (id) => {
    const d = destinationById(id);
    if (d?.via) go(byId(d.via), d.to);
    else go(byId(id));
  };

  // flown into a planet or a station too fast: once the crash has played,
  // on into its page, the screen washing out in its colour (true tells the
  // map the ship isn't coming back; the sun, with no page, sends it back).
  // Fallen into the black hole: on through to what's on its far side, a
  // friend's universe (deep.js's `beyond`), the screen going black on the
  // way, and the site left behind (Back brings you home)
  const crashInto = (id, page = null, impact = null) => {
    if (leaving) return false;
    const far = beyondOf(id);
    if (far) {
      const plan = beyondPlan({ reduced });
      setLeaving({ id, mode: plan.mode });
      timer.current = setTimeout(() => window.location.assign(far.url), plan.delay);
      return true;
    }
    const u = byId(id);
    const plan = crashPlan(u, { reduced });
    if (!plan) return false;
    const leave = { id: u.id, mode: plan.mode };
    setLeaving(leave);
    const to = page ?? u.crashTo ?? u.lands ?? u.to;
    const dress = map.current.shipDress?.();
    const arrival = page ? null : arrivalOf(u, { crew, crash: true }); // (onto a page of its own where it has one: Marvel's, playAs.js's CRASH_PAGES)
    // (a wonder with a page of its own, the Citadel, goes there)
    timer.current = setTimeout(() => {
      asked.current = true;
      if (hasCruiserArrival(to)) {
        navigate(to, groundEntry(to, ship, 'crash'));
        return;
      }
      const colour = fadeOf(leave);
      coverWay(colour, arrival);
      const nav = arrival?.how === 'page' ? homeNavigation(u, to, { mode: 'crash', speed: impact, dress }) : FROM_MAP;
      navigate(to, nav);
    }, plan.delay);
    return true;
  };

  // Dived into a generated planet: the hand-off to the planet flight's page. The page's fade comes up in the cloud you dove
  // through, and a moment on (landPlan's) the route goes, with the planet's row and that cloud in its state. Should the scene
  // give up before the route was asked for (the page never went), the fade lifts and the ship flies on; once asked, the router is
  // on its way to the flight's page and the page stays covered till it comes. A turn-back from a giant is the scene's own line.
  // The one-shot way down (universe/landing/descent.js): from the dive's first frame the flight's world is made behind it, the dive
  // holding in its cloud till that is ready; then the world changes under the cloud and the route goes, the flight's page adopting
  // a world already drawing. No loading card, with less motion too (the dive's view held still:
  // docs/decisions/2026-12-15-no-cover-after-the-descent.md). Where it can't be (a low-memory tablet, a
  // handover that fails), the dive hands off as it always has, below.
  const [filming, setFilming] = useState(null);
  const descentWith = useRef(null);
  descentWith.current = { navigate, reduced };
  const descent = useRef(null);
  descent.current ??= createDescent({
    runtime,
    handle: () => map.current,
    reduced: () => descentWith.current.reduced,
    active: setFilming,
    can: () => !window.matchMedia?.('(hover: none) and (pointer: coarse)').matches || !(navigator.deviceMemory < 4),
    ahead: (to) => pageAhead(to),
    go: (to, state) => {
      asked.current = true;
      descentWith.current.navigate(to, { state });
    },
  });
  useEffect(() => () => descent.current?.stop(), []);
  const landed = (e) => {
    descent.current.heard(e);
    setDiving((was) => divingNow(was, e));
    const a = landAction(e, { asked: asked.current });
    if (a?.leave && !leaving) {
      asked.current = false;
      setCharting(false);
      stopTour();
      setLeaving(a.leave);
      timer.current = setTimeout(() => {
        asked.current = true;
        coverWay(fadeOf(a.leave)); // (the flight's page has its own cover in the same cloud: wayCover's goes once it's up)
        navigate(a.to, { state: a.state });
      }, landPlan({ reduced }).delay);
    } else if (a?.thaw && leaving?.mode === 'dive' && leaving.id === e.id) {
      clearTimeout(timer.current);
      setLeaving(null);
    }
  };

  // the front door's choice: fly, or the home page; kept if asked to
  const start = (where, remember) => {
    if (remember) saveStart(where);
    // (kept, / sends you on to /home from now on: Back to it would only come back)
    if (where === 'home') navigate('/home', remember ? { replace: true } : undefined);
    else setAsking(false);
  };
  const { switchTo } = useView();

  const whole = () => {
    if (!map.current.whole()) select(null);
  };

  // what the scene says: the nav map (M), a jump to lightspeed (the site's
  // own jump plays over the map, or the crew's own way across it, Rick's
  // portal or the RV's Blue Sky: the scene has the ship out at the place
  // under its flash either way), through a gate, or something for the crew to say
  const onEvent = (e) => {
    // (on foot, the pointer lost unasked: the browser's Esc, which no page code hears, opens the menu in that one press)
    if (e.type === 'lookLost') return menuOn.current && !document.querySelector('[aria-modal="true"]') && openMenu();
    if (e.type === 'uncovered') return setStillHeld(false); // (the map drawn under the still as it is now: the still may go)
    if (e.type === 'land') return landed(e);
    if (e.type === 'homePage') return homePage(e);
    if (e.type === 'flyTo') return void travel(e.id, drive); // (E on a home station's name, or at the start Home: homeMarks.js)
    if (e.type === 'foot' && ['out', 'off', 'in'].includes(e.id)) setInStation(e.id === 'out' && e.where === 'station');
    // (the hand-made place the ship is at, for a market on its card: market/trade.js's placeMarket)
    if (e.type === 'arrive') setAt(e.id);
    else if (e.type === 'depart') setAt((was) => (was === e.id ? null : was));
    // (the card shut as you dock or leave; the arrival's line as you come in: stationCard.js)
    if (e.type === 'berth' && e.what === 'in') card('berth');
    if (e.type === 'depart') {
      card('depart');
      setArrival(null);
    }
    if (e.type === 'arrive') {
      const line = arriveLine(byId(e.id));
      if (line) setArrival({ ...line, at: e.id, n: Date.now() });
    }
    if (e.type === 'earn') {
      pay(e.what, e.n, e.side, { danger: e.danger });
      return;
    }
    // a generated place: found, arrived at, left, docked at (the hangar opens for a trip that ended there)
    if (e.type === 'place') {
      if (e.what === 'found') setFound({ id: e.id, dest: e.dest ?? null });
      else if (e.what === 'arrive') select(e.id);
      else if (e.what === 'leave' && placeRef.current === e.id) select(null);
      else if (e.what === 'dock') {
        setDocked(e.id);
        if (e.open && quiet) openShip('shipyard'); // (flying, the Hangar is the menu's: its Shipyard page)
        else if (e.open) {
          setHangarTab('shipyard');
          setYard(true);
        }
      } else if (e.what === 'undock') setDocked(null);
      return;
    }
    // walking a station, at its outfitter (docks lane 4d, places/spots.js): the Hangar's Shipyard, as a dock opens it
    if (e.type === 'yard') {
      if (quiet) openShip('shipyard');
      else {
        setHangarTab('shipyard');
        setYard(true);
      }
      return;
    }
    if (e.type === 'launch' && !tucked && window.matchMedia?.(PANEL_COVERS_CONTROLS).matches) tuck(true);
    // (the hello says what you are to the others: useOnline.js reads it again)
    if (e.type === 'event' && e.id === 'standing') window.dispatchEvent(new Event('tp:standing'));
    // (a portal open ahead: its jump's code fetched now, so flying in doesn't wait on it; and, at home, the Curve it goes into)
    if (e.type === 'event' && e.id === 'portalgun') warmCrewJump('portal');
    if (e.type === 'event' && e.id === 'portalgun' && e.sub === 'out') prefetchCurve();
    if (e.type === 'event' && e.id === 'standing' && goodStanding(e.sub) && stood.once(`${e.side}:${e.sub}`)) pay('standingUp', 1, e.side);
    // a trip to a pilot over (with them, gone, or the stick taken back): the follow's done
    if ((e.type === 'arrived' || e.type === 'jumped' || e.type === 'lost') && followRef.current && e.id === `pilot:${followRef.current}`) follow(null);
    // a trip ended: on through the gate, or the tour's next leg
    if (e.type === 'arrived' || e.type === 'jumped') {
      const done = e.type === 'jumped' || e.done;
      // the trip on through the gate: only an arrival at the gate goes on; any other trip ending forgets it
      const on = onward.current;
      if (on) {
        onward.current = null;
        if (e.id === on.via && done) go(byId(on.via), on.to);
      }
      const t = tour.current;
      if (t && e.id === t.ids[t.i]) {
        if (!done) stopTour();
        else if (t.i + 1 >= t.ids.length) {
          unlock('grandtour');
          stopTour();
        } else {
          const next = t.ids[t.i + 1];
          const stop = map.current.where?.()?.ship;
          setTouring({ i: t.i + 1, n: t.ids.length, next: destinationById(next)?.name ?? next });
          t.timer = setTimeout(() => {
            if (tour.current !== t) return;
            // (still parked where it arrived? a pilot who flew off in the meantime has the stick)
            const ship = map.current.where?.()?.ship;
            if (!ship || !stop || Math.hypot(ship.x - stop.x, ship.y - stop.y, ship.z - stop.z) > 80) return stopTour();
            t.i += 1;
            if (!travel(next, driveRef.current, { tour: true })) stopTour();
          }, 6000);
        }
      }
    } else if (e.type === 'crash' || e.type === 'destroyed' || e.type === 'rifted') {
      onward.current = null;
      stopTour();
    }
    if (e.type === 'map') toMapNow.current();
    else if (e.type === 'menu') padMenuNow.current(e.what);
    else if (e.type === 'crossing') {
      // into a Rick portal (the gun's, or a sector's): his portal jump over
      // the map from the goo filling the view, and the ship out the far side
      // under its flash (the scene goes anyway if this never says); quiet,
      // for the gun was heard as it fired and the portal's swirl is heard as
      // the ship comes out (Comms, on 'sector')
      // The Curve Rift's crossing is its own (hyperspace3d/crossing.js's
      // 'rift'): the goo swells over the view and gulps the ship and the camera
      // down a flume through the Curve, Rick's saucers coming the other way,
      // joined as the mouth begins to swell where the Rift's shot has it
      // framed (where it can't play, no 3D or less motion, its 2D portal as before)
      const ride = e.ride && canRide() ? { look: e.ride } : null;
      prefetchCurve(); // (a Rick portal goes into the Curve, its own page now: below, on 'curve')
      const ev = ride ? jumpEvent('hyper', { from: CROSS_JOIN, ride, quiet: true, onPeak: () => map.current.crossNow?.() }) : jumpEvent('portal', { from: e.from, quiet: true, onPeak: () => map.current.crossNow?.() });
      window.dispatchEvent(ev);
      // (App.jsx has it and will call the flash, however the overlay ends: the map waits on that, not its own
      // clock, so a cold overlay still loading never finds the ship already out the far side)
      if (ev.detail.taken) map.current?.crossHold?.();
    } else if (e.type === 'jumpShot') {
      warmCrewJump(crewById(e.kind)?.jump);
    } else if (e.type === 'jump') {
      window.dispatchEvent(jumpEvent(crewById(e.kind)?.jump, { from: e.from, onPeak: e.onPeak, onExit: e.onExit, strain: e.strain }));
      // (held in its tunnel until the scene says the sky there is made, or two
      // and a half seconds whatever happens: it clears onto the finished sky;
      // and for the jump's length, how far it goes: lib/flight/jump.js)
      skyHold.current?.();
      skyHold.current = holdJump(2500);
      lengthHold.current?.();
      lengthHold.current = e.seconds > 0 ? holdJump(holdFor(e.seconds, e.from)) : null;
      if (!jumped.current) {
        jumped.current = true;
        comms.current?.handle({ type: 'event', id: 'hyperspeed' });
      }
    } else if (e.type === 'sky') {
      skyHold.current?.();
      skyHold.current = null;
    } else if (e.type === 'portal') {
      // The gate's pull can bring the ship through before its plotted trip finishes.
      const on = onward.current;
      onward.current = null;
      go(byId(e.id), on?.via === e.id ? on.to : undefined, { beam: Boolean(e.beam) });
    }
    else if (e.type === 'phone') {
      if (e.what === 'open') setPhone(true);
    }
    else if (e.type === 'siege' && e.what === 'down' && e.mine) {
      unlock('citadelfall'); // (you helped bring it down)
      comms.current?.handle(e);
    } else if (e.type === 'rifted') unlock('rifted'); // (the crew's line comes as an event of its own)
    else if (e.type === 'curve') toCurve(e);
    else if (e.type === 'sector') {
      // through a portal into the other sector of the map: a place picked on
      // this side is let go (a trip on through it picked where it's going)
      const sel = selectedRef.current;
      if (sel && destinationById(sel)?.sector !== e.id) select(null);
      comms.current?.handle(e);
    }
    else if (e.type === 'event' && e.id === 'removerDown') {
      unlock('remover'); // (the NX-5 shot down before it fired)
      comms.current?.handle(e);
    }
    else {
      if (e.type === 'kill' && e.hunter && (e.kind === 'slave1' || e.kind === 'phoenixperson')) unlock('wanted'); // (a bounty hunter shot down: not Slave I going by as traffic)
      comms.current?.handle(e);
    }
  };

  // off from the nav map: with a ship, it flies (or jumps) there, and a station or a world is picked too, so the panel
  // shows it; without one (or with the 3D off), the camera takes you to a station or a world
  // (true if the ship's flying there; false with no ship or the 3D off, when the camera goes instead)
  const travel = (id, d, { tour: onTour = false, keep = false } = {}) => {
    if (!keep) setDrive(d); // (the nav map's Home jumps, and leaves the drive picked as it was)
    setCharting(false);
    audioContext(); // inside the press, so the jump and the engine can sound
    if (!onTour) stopTour();
    const dest = destinationById(id, { place: map.current.place });
    const flies = Boolean(ship && map.current.live);
    // a star system: to the gate, and on through it once the ship's parked there (the camera: just the gate)
    onward.current = dest?.via && flies ? { via: dest.via, to: dest.to } : null;
    if (dest?.via) id = dest.via;
    const u = byId(id);
    if (flies) {
      const going = map.current.travel(id, d, { through: Boolean(onward.current) }); // (on through the gate: parked at its mouth)
      select(u || isPlaceId(id) ? id : null); // (a wonder has no card: the panel goes back to the map's; a generated place's stays up)
      if (!going) onward.current = null;
      return going;
    }
    if (u || isPlaceId(id)) select(id);
    return false;
  };
  // the grand tour: every station, world and wonder from here, nearest first
  // (not the one you're parked at: that's seen)
  const startTour = () => {
    const w = map.current.where?.();
    if (!w?.ship || !ship) return;
    const ids = tourFrom(w.ship).filter((id) => id !== w.at && (distanceTo(w.ship, id) ?? Infinity) > 60);
    if (!ids.length) return;
    stopTour();
    const t = { ids, i: 0, timer: 0 };
    tour.current = t;
    if (!travel(ids[0], drive, { tour: true })) return stopTour();
    setTouring({ i: 0, n: ids.length, next: destinationById(ids[0])?.name ?? ids[0] });
  };

  // Escape: back from the map view or the autopilot first, then out of the
  // universe; unless something took it already or a dialog is open. Heard on
  // the window, since a click on the map leaves the focus where it was.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || leaving || diving) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      // (the place's card, asked for, first: stationCard.js)
      if (cardOn.current) {
        e.preventDefault();
        card('esc');
        return;
      }
      if (tour.current) {
        // the tour first, and the trip it was on: the ship stays where it is
        e.preventDefault();
        stopTour();
        map.current.escape();
        return;
      }
      if (map.current.escape()) {
        e.preventDefault();
        return;
      }
      // (with no ship, a place picked is let go first: the camera's line says Esc Back)
      if (!ship && (selected || wonder || place)) {
        e.preventDefault();
        select(null);
        return;
      }
      // (then the menu, which has the place picked on its Map tab, flying)
      if (menuOn.current) {
        e.preventDefault();
        openMenu();
        return;
      }
      if (!selected) return;
      e.preventDefault();
      select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [leaving, diving, selected, wonder, place, ship, select, stopTour, openMenu]);

  // the nav map (NavMap.jsx): flying, the flight menu's Map tab (`inMenu`: drawn in the tab, and going
  // anywhere from it shuts the menu); with no ship, a dialog of its own
  const navMap = (inMenu) => {
    const shut = (fn) => (inMenu ? fromMenu(fn) : fn);
    return (
      <Suspense fallback={inMenu ? <p className="fm-muted fm-map-wait" role="status">Unrolling the chart…</p> : null}>
        <NavMap
          embedded={inMenu}
          where={map.current.live ? map.current.where : null}
          chart={map.current.live ? map.current.chart : null}
          look={map.current.live ? map.current.look : null}
          fetchPlace={map.current.live ? map.current.fetchPlace : null}
          drive={drive}
          onDrive={setDrive}
          selected={selected ?? place}
          live={map.current.live}
          onTravel={shut((id, d, o) => travel(id, d, o))}
          onHelm={(pose) => Boolean(map.current.moveTo?.(pose))}
          fit={{ loadout }}
          onEnter={shut(enterDest)}
          onTour={shut(startTour)}
          onWhole={shut(() => {
            setCharting(false);
            whole();
          })}
          onClose={() => setCharting(false)}
        />
      </Suspense>
    );
  };
  // the station's market the ship's parked at, for the menu's Cargo tab as the side panel has it (a hand-made
  // place's, market/trade.js's placeMarket; a generated station's card, docked at): a controller trades there
  const dockMarketOf = () => {
    const made = at && placeMarket(at);
    if (made) return { station: made, name: made.label };
    const card = docked ? (wonderDest ?? cardRow(place, found, mapState)) : null;
    return card && card.id === docked && card.kind === 'station' ? { dest: card, name: card.name } : null;
  };
  // the side panel (UniversePanel.jsx), beside the map: with no ship, or docked
  const panelOf = () => {
    return (
      <UniversePanel
        universe={universe}
        wonder={wonderDest ?? cardRow(place, found, mapState)}
        docked={docked}
        at={at}
        onFly={ship ? (id) => travel(id, drive) : null}
        onSelect={select}
        onEnter={enter}
        onPage={openPage}
        onWhole={whole}
        leaving={Boolean(leaving)}
        ship={ship}
        loadout={loadout}
        onShip={pickShip}
        onHangar={() => {
          setHangarTab('shipyard');
          setYard(true);
        }}
        onClassic={() => switchTo('classic')}
        tucked={quiet ? false : tucked}
        onTuck={quiet ? (on) => on && card('close') : tuck}
        onNav={toMap}
      />
    );
  };

  // (what the camera's line names: a station or a world goes in; a wonder or a generated place, as the panel's card has it, takes a ship)
  const far = universe ? null : (wonderDest ?? (place ? cardRow(place, found, mapState) : null));
  const looking = universe ? { name: universe.label, goIn: true } : far ? { name: far.name ?? 'This place', goIn: false } : null;
  const accent = universe ? { '--accent': universe.accent, '--accent-text': universe.accent, '--btn-bg': universe.accent } : undefined;
  // the place's card, asked for (stationCard.js): of where the ship is parked, else of the place picked; its key
  // (CARD_KEY, flying or on foot) and its mark at the frame's edge open it, picking the place it is of
  const cardOf = at ?? docked ?? universe?.id ?? wonderDest?.id ?? null;
  const cardName = byId(cardOf)?.label ?? (wonderDest?.id === cardOf ? (wonderDest?.name ?? null) : null);
  const openCard = (what) => {
    if (cardOf && cardOf !== selected && byId(cardOf)) select(cardOf);
    card(what);
  };
  const openCardNow = useRef(openCard); // (for the key's listener)
  openCardNow.current = openCard;
  const cardKeyOk = quiet && Boolean(ship) && !leaving && !menu.open && !charting && !phone && !yard;
  useEffect(() => {
    if (!cardKeyOk) return undefined;
    const onKey = (e) => {
      if (e.key?.toLowerCase() !== CARD_KEY || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      if (e.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      openCardNow.current('key');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cardKeyOk]);
  // the home stations' names (homeNames.js): the scene writes them into this element each frame; a press flies there
  const namesRef = useRef(null);
  const flyToNow = useRef(null);
  flyToNow.current = (id) => travel(id, drive);
  useEffect(() => {
    if (mapState !== 'live') return undefined;
    const scene = map.current;
    scene.homeNames?.(namesRef.current, (id) => flyToNow.current?.(id));
    return () => scene.homeNames?.(null);
  }, [mapState]);
  const coarse = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const fade = fadeOf(leaving);

  return (
    <div className="dark-scope universe-page" style={accent} data-leaving={leaving?.mode} data-card={universe ? '' : undefined} data-tucked={tuckedNow ? '' : undefined} data-quiet={quiet ? '' : undefined}>
      <h1 className="sr-only">Tilak Patel: the whole site as a universe</h1>
      <p className="sr-only" aria-live="polite">
        {universe ? `${universe.label}: selected` : ''}
      </p>
      {filming && <DescentProgress key={filming} descent={descent.current} />}
      <UniverseMap
        key={pocket.word}
        universe={pocket.universe}
        pocket={pocket.pocket}
        pocketName={pocket.name}
        selected={selected}
        onSelect={select}
        onOpen={(id, o) => go(byId(id), undefined, o)}
        handle={map}
        frozen={(Boolean(leaving) && leaving.mode !== 'home') || (menu.open && !online.on)}
        covered={stillWanted}
        quiet={quiet}
        skin={look.skin}
        arrival={arrival}
        earnNotes={earned}
        yardNote={yardNote}
        touring={touring}
        onStopTour={stopTour}
        controls={controls}
        onControls={setControls}
        ship={ship}
        onShip={pickShip}
        loadout={loadout}
        skillFx={skillFx}
        powerPicks={powerPicks}
        canFit={Boolean(ship)}
        hangar={yard}
        onHangar={setYard}
        net={online.client}
        onEvent={onEvent}
        drive={drive}
        charting={charting || phone || onChart}
        onMap={toMap}
        onLand={openPage} // (the scene's own E at a place with no dock of its own: the page's way in, never the card's Dock, which calls the scene)
        onCrash={crashInto}
        startAt={wonder ?? place}
        risen={risen && Boolean(place)}
        onLive={setMapState}
      />
      {pocket.pocket && !leaving && (!quiet || mapState !== 'live') && (
        <p className="universe-pocket" role="status">
          Pocket universe · {pocket.name}
        </p>
      )}
      {touring && !leaving && (!quiet || mapState !== 'live') && (
        <div className="universe-tour" role="status">
          <span>
            {FLY_PAST.pill(touring.i + 1, touring.n, touring.next)}
          </span>
          <button type="button" onClick={stopTour}>
            Stop <kbd className="hud-cap map-key universe-tour-key">Esc</kbd>
          </button>
        </div>
      )}
      {crew && <Comms control={comms} crew={crew} reduced={reduced} />}
      {!leaving && (!quiet || mapState !== 'live') && <EarnNote note={yardNote} notes={earned} />}
      {ship && !leaving && !quiet && (
        <Suspense fallback={null}>
          <HangarPanel
            open={yard}
            onOpen={setYard}
            tab={hangarTab}
            onTab={setHangarTab}
            enabled={!charting}
            ship={ship}
            shipName={crew?.ship ?? ''}
            live={live}
            onApply={applyDraft}
          />
        </Suspense>
      )}
      {!asking && !leaving && <Online online={online} ship={ship} />}
      {stillUp && <FlightBackdrop />}
      {!leaving && <HudShift skin={look.skin} corners={look.corners} dress={look.dress} />}
      {quiet && !leaving && (
        <FlightMenu
          skin={look.skin}
          open={menu.open}
          tab={menu.tab}
          onTab={menu.setTab}
          onOpen={openMenu}
          onClose={closeMenu}
          enabled={menuOk}
          ship={ship}
          loadout={loadout}
          picks={powerPicks}
          carry={skillFx?.carry}
          fx={skillFx}
          route="/universe"
          where="universe"
          map={onChart ? navMap(true) : null}
          controls={controls}
          onControls={setControls}
          shipName={crew?.ship ?? ''}
          page={menu.page}
          onPage={menu.setPage}
          hangarTab={hangarTab}
          onHangarTab={setHangarTab}
          live={live}
          onApply={applyDraft}
          onShip={pickShip}
          onFly={fromMenu((id) => travel(id, drive))}
          dockMarket={dockMarketOf()}
          onAid={(good) => map.current.useAid?.(good) ?? null}
          leave={inStation ? { label: 'Leave the station', back: 'Back to the station', run: () => map.current?.leave?.() } : null}
          here={() => map.current.where?.()?.ship ?? null}
          pod={() => (map.current.live ? (map.current.where?.()?.pod ?? false) : null)}
          mapKey
          paused={!online.on}
          online={online}
          // (a touch screen's: the view and Rick's portal gun aren't thumb buttons while flying, the menu's Settings tab has them)
          acts={[
            { label: 'Change view', note: 'the cockpit, or behind the ship', run: () => map.current.seat?.() },
            { label: 'Rick’s portal gun', note: 'a portal ahead, to his dimension or home', run: () => map.current.portalGun?.() },
          ]}
        />
      )}
      {panelNow && panelOf()}
      {cardMarkShown({ flying: cardKeyOk, ship: Boolean(ship), open: cardOpen, leaving: Boolean(leaving), place: cardName }) && <CardMark name={cardName} cap={coarse ? null : CARD_KEY.toUpperCase()} onOpen={() => openCard('mark')} />}
      {quiet && !leaving && mapState !== 'live' && arrival && <ArriveLine key={arrival.n} line={arrival} />}
      <div ref={namesRef} className="home-names" hidden={!quiet || Boolean(leaving) || menu.open || charting || !ship} aria-label="The home stations" role="group" />
      {quiet && !ship && !panelNow && !leaving && !asking && !touring && !charting && !phone && (
        <LookPrompt where="universe" picked={looking} onAct={(id) => ({ enter, back: () => select(null), map: toMap, ship: () => openShip('overview') })[id]?.()} />
      )}
      {charting && !leaving && navMap(false)}
      {phone && !leaving && (
        <Suspense fallback={null}>
          <PhoneOverlay onClose={() => setPhone(false)} onUnlock={unlockPhone} />
        </Suspense>
      )}
      {asking && <StartChoice onPick={start} />}
      <div className="universe-fade" aria-hidden="true" style={{ background: fade }} />
      {leaving?.mode === 'beyond' && <Beyond far={beyondOf(leaving.id)} />}
    </div>
  );
}
