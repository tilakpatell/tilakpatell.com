import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { local, useDocumentTitle, useReducedMotion } from '../lib/hooks';
import { audioContext } from '../lib/audio';
import { SHIP_KEY, crewById, parseShip } from '../components/universe/crews';
import { jumpEvent, warmCrewJump } from '../components/jumps/styles';
import { jumpOut } from '../components/jumps/jumpOut';
import { useShipyardPage } from '../components/universe/shipyard/useShipyardPage';
import { useAchievements } from '../components/Achievements';
import Comms from '../components/universe/Comms';
import Online from '../components/universe/online/Online';
import { useOnline } from '../components/universe/online/useOnline';
import EarnNote from '../components/universe/EarnNote';
import { usePay } from '../components/universe/useEarn';
import { FIRST, goalsOf, parseSystem, systemById } from '../components/galaxy/systems';
import { LAST_KEY } from '../components/galaxy/lastSystem'; // (the system you were last in)
import '../components/galaxy/wilds'; // (the uncharted systems: their ids are ones parseSystem knows, the URL's and the last one's)
import { SITES, canLand } from '../components/galaxy/surface/sites';
import { wayDown, waysDown } from '../components/galaxy/gameLevels';
import { WANTS, landChoice } from '../components/galaxy/landChoice';
import LandChoice from '../components/galaxy/LandChoice.jsx'; // (named in full: landChoice.js is beside it)
import { engineSupport, probeBrowser } from '../lib/bf2web/engineSupport.js';
import { starfighterAt } from '../components/galaxy/surface/missions/starfighterMaps';
import galaxyModule from '../components/galaxy/module';
import surfaceModule from '../components/galaxy/surface/module';
import { prefetchSurface, surfaceProps } from '../components/galaxy/travel';
import { runtime, usePrepareProgress } from '../runtime';
import LoadingVeil from '../components/worlds/LoadingVeil';
import { usePrepareWait } from '../components/worlds/usePrepareWait';
import { galaxyCrew } from '../components/galaxy/lines';
import { battleSay } from '../components/galaxy/warVoice';
import { groundEffects } from '../components/galaxy/siteWar';
import { mine, onWar, warNow } from '../components/galaxy/warState';
import { SIDE_KEY, current as currentOath, readAllegiance, setTheatre, suggestSide, swear } from '../components/galaxy/allegiance';
import { HERO_KEY, readHero } from '../components/galaxy/heroes';
import { readCrewStyle } from '../components/galaxy/heroStyle';
import { localSaves } from '../runtime/local';
import { RANKS, rankOf } from '../components/galaxy/ranks';
import GalaxyView from '../components/galaxy/GalaxyView';
import GalaxyPanel from '../components/galaxy/GalaxyPanel';
import { holdJump } from '../components/hyperspace3d/timeline';
import { CROSS_JOIN } from '../components/hyperspace3d/crossing';
import { canRide, warmCrossing } from '../components/hyperspace3d/load';
import HoloMap from '../components/galaxy/HoloMap';
import { createHoloLink } from '../components/galaxy/holo/link';
import { readFound } from '../components/galaxy/places';
import { HOME_GATE, HOME_NOTE_KEY, homeNoteDue } from '../components/galaxy/homeGate';
import '../components/galaxy/galaxy.css';
import { thud } from '../lib/sfx';
import { createImpacts } from '../lib/impact';

// the Hangar (the crew, the arms, the powers and the universe map's own shipyard), in its own chunk: opened with H, or C on the crew
const HangarPanel = lazy(() => import('../components/hangar/HangarPanel'));
import { TAB_KEY, readTab } from '../components/hangar/hangarRules';
import { useSkills } from '../components/hangar/skills/useSkills';
import FlightBackdrop from '../components/universe/menu/FlightBackdrop';
import FlightMenu from '../components/universe/menu/FlightMenu';
import { useFlightMenu, useFlightMode } from '../components/universe/menu/useFlightMenu';
import { flightQuiet } from '../components/universe/menu/dress';
import LookPrompt from '../components/universe/menu/LookPrompt';
import { useControls } from '../components/universe/useControls';
// a bump's and a crash's thud, by the hit law (lib/impact.js)
const knockLaw = createImpacts();

const FOUND_KEY = 'tp-galaxy-found'; // the places found out in the open, per system (places.js; the scene writes it)
const PANEL_KEY = 'tp-galaxy-panel'; // 'tucked' once the panel's been put away
const DIVE_MAX = 4000; // ms at most the landing waits for the dive's end
const HOME_HOLD = 9000; // ms at most the crossing home waits inside the gate for the map to come up

// A galaxy far, far away: the Star Wars galaxy as a universe of its own,
// inside the universe map (the Star Wars planet there jumps you here). You
// fly the same ship, the same way, one star system at a time (Tatooine,
// Hoth, Endor, Yavin, Coruscant, Naboo, Nevarro… twenty-four of them), and jump
// to lightspeed between them from the galaxy map (HoloMap.jsx, M). The URL is
// the system you're in (/galaxy/hoth), swapped in place as you arrive, so a
// link drops you out of hyperspace there, and a link to another system
// while you're here sends you jumping to it. Each system's card (the
// panel) has its era and films, the moment it's shown at, and its mission:
// a briefing for the game it'll be (/galaxy/hoth/mission), or the way into
// one that's here already (the Death Star's trench run). Online, the pilots
// in the same system are there with you.
export default function Galaxy() {
  const navigate = useNavigate();
  const param = parseSystem(useParams().system);
  // up from a world's surface, flown (its page handed the world over to this
  // one before the route changed): the sky's glare it climbed into still on, going
  const [exit] = useState(() => runtime().current?.module === galaxyModule);
  const [current, setCurrent] = useState(() => param ?? parseSystem(local.get(LAST_KEY)) ?? FIRST);
  const sys = systemById(current);
  useDocumentTitle(`${sys.name} · A galaxy far, far away`);
  const reduced = useReducedMotion();
  const view = useRef({ live: false, jump: () => false, goTo: () => false, flyTo: () => false, starfighter: () => false, escape: () => false, dive: () => false, host: () => null });
  const comms = useRef(null);
  const [ship, setShip] = useState(() => parseShip(local.get(SHIP_KEY)));
  const crew = crewById(ship);
  const online = useOnline();
  const { setKind, setLoadout, setBuild: tellBuild } = online;
  useEffect(() => setKind(ship), [setKind, ship]);
  // (the crew's own jump fetched as the galaxy opens, so its first jump's overlay isn't late: jumps/styles.js)
  useEffect(() => {
    warmCrewJump(crew?.jump);
  }, [crew?.jump]);
  // the ships that come out of the gate home as you go through it (hyperspace3d/crossing.js), once the galaxy has had its moment
  useEffect(() => {
    const t = setTimeout(() => warmCrossing('gatehome'), 8000);
    return () => clearTimeout(t);
  }, []);
  // flying to another pilot in this system (the roster's “Fly to”, or its
  // “Go” from another page: useOnline's follow): once the ship's in and
  // they're flying here in sight, the autopilot takes it to them (the
  // scene's flyTo). Tried till it goes; the trip's end, or the follow's
  // own minute, forgets it. The HUD's line says how it ended: the name is
  // React's text, never markup
  const { followId, follow } = online;
  const followRef = useRef(null); // the pilot whose trip is under way
  const [pilotNote, setPilotNote] = useState(null);
  const noteTimer = useRef(0);
  useEffect(() => () => clearTimeout(noteTimer.current), []);
  const notePilot = useCallback((text) => {
    clearTimeout(noteTimer.current);
    setPilotNote(text);
    noteTimer.current = setTimeout(() => setPilotNote(null), 3500);
  }, []);
  useEffect(() => {
    if (!followId || !ship) return undefined;
    const go = () => {
      if (followRef.current === followId) return true;
      if (!view.current.live || !view.current.flyTo(followId)) return false;
      followRef.current = followId;
      return true;
    };
    if (go()) return undefined;
    const t = setInterval(() => go() && clearInterval(t), 500);
    return () => clearInterval(t);
  }, [followId, ship]);
  useEffect(() => {
    if (!followId) followRef.current = null;
  }, [followId]);
  // a battle asked for by the link (the landing menu's Starfighter Assault,
  // the briefing's card: /galaxy/endor?battle=starfighter&side=rebel): once
  // the scene's in the system, the space level's battle there in place of
  // the war's (surface/missions/starfighterMaps.js says where there's one).
  // Tried till it goes, then dropped from the link, so a reload's the war again
  const [query, setQuery] = useSearchParams();
  const asked = query.get('battle');
  const askedSide = query.get('side');
  useEffect(() => {
    if (asked !== 'starfighter' || !starfighterAt(current)) return undefined;
    const go = () => {
      if (!view.current.live || !view.current.starfighter(current, { side: askedSide })) return false;
      setQuery({}, { replace: true });
      return true;
    };
    if (go()) return undefined;
    const t = setInterval(() => go() && clearInterval(t), 500);
    return () => clearInterval(t);
  }, [asked, askedSide, current, setQuery]);
  // the wallet (economy.js): the war's points and wins pay into it, and an alliance made
  const { pay, notes: earned } = usePay({ client: online.client });
  // the ship as it's fitted in the universe map's hangar: its paint and parts
  const { unlocked, unlock } = useAchievements();
  // the oath (allegiance.js): which war you fight in and the side you swore
  // to in it, kept for the campaign; the scene, the holotable and the panel
  // all read it
  const [oathKept, setOathKept] = useState(() => readAllegiance(local.get(SIDE_KEY)));
  const oath = useMemo(() => currentOath(oathKept), [oathKept]);
  const keepOath = useCallback((next) => {
    setOathKept(next);
    local.set(SIDE_KEY, next);
    window.dispatchEvent(new Event('tp:oath')); // (your hello says it: useOnline.js)
  }, []);
  const onSwear = useCallback(
    (side) => {
      const next = swear(oathKept, side);
      if (next === oathKept) return;
      keepOath(next);
      unlock('gcwSworn');
      if (currentOath(next).turncoat) unlock('gcwTurncoat');
    },
    [oathKept, keepOath, unlock],
  );
  const onTheatre = useCallback((war) => keepOath(setTheatre(oathKept, war)), [oathKept, keepOath]);
  const suggested = useMemo(() => suggestSide({ crew: ship, hero: readHero(local.get(HERO_KEY), ship ?? 'xwing').id }, oath.war), [ship, oath.war]);
  // (for the checks: swear and pick the war from a browser)
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    window.__galaxyOath = { swear: onSwear, theatre: onTheatre, get: () => oath };
    return () => delete window.__galaxyOath;
  }, [onSwear, onTheatre, oath]);
  // the war's achievements: a system you fought for turned your side's, the top rank
  const owners = useRef(null);
  useEffect(() => {
    const check = () => {
      if (!oath.side) return;
      const now = Date.now();
      const table = warNow(now, oath.war);
      const record = mine(oath.war, now);
      if (rankOf(oath.side, record.points)?.id === RANKS[oath.side].at(-1).id) unlock('gcwAdmiral');
      const was = owners.current;
      owners.current = Object.fromEntries(table.systems.map((r) => [r.id, r.owner]));
      if (was && record.systems.some((x) => was[x.id] && was[x.id] !== oath.side && owners.current[x.id] === oath.side)) unlock('gcwLiberator');
    };
    check();
    const id = setInterval(check, 5000);
    const off = onWar(check);
    return () => (clearInterval(id), off());
  }, [oath.side, oath.war, unlock]);
  // the ship as it's fitted, and the hull it flies: stock, or its garage build; and the Shipyard (H) that changes them, which is the
  // universe map's, with the same saves (shipyard/useShipyardPage.js)
  const { loadout, build, tune, garage, dropped, yard, setYard, applyDraft, sellPart, yardNote, live, yardSaves } = useShipyardPage({ ship, unlocked });
  const { fx: skillFx, picks: powerPicks } = useSkills(); // (the skill tree's effects and the powers picked, the Hangar's: on the ship as its loadout is)
  // the Hangar's tab, the one last used (this browser's: hangarRules.js's TAB_KEY)
  const [hangarTab, setHangarTabState] = useState(() => readTab(local.get(TAB_KEY)));
  const setHangarTab = useCallback((t) => {
    setHangarTabState(t);
    local.set(TAB_KEY, t);
  }, []);
  useEffect(() => setLoadout(loadout), [setLoadout, loadout]);
  useEffect(() => tellBuild?.(build), [tellBuild, build]);
  const [at, setAt] = useState(null); // what in the system you're at (its planet, the Death Star…)
  // the places found out in the open here (places.js; the scene keeps the store, and says when one's new)
  const [founds, setFounds] = useState(() => readFound(local.get(FOUND_KEY)));
  const found = founds[current] ?? [];
  const [mapOpen, setMapOpen] = useState(false);
  // the map in 3D: what it and the scene share while it's open (components/galaxy/holo/link.js)
  const [holo] = useState(createHoloLink);
  const [jumping, setJumping] = useState(null); // { to, phase } while a jump's on
  const [held, setHeld] = useState(null); // { to } while an Interdictor's gravity well holds you (galaxy/interdiction.js)
  const [balked, setBalked] = useState(false); // the hyperdrive asked for under the hold, for a moment
  const balk = useRef(0);
  useEffect(() => () => clearTimeout(balk.current), []);
  const [leaving, setLeaving] = useState(null); // { to } once you're on your way out of the page
  const [choosing, setChoosing] = useState(null); // { id, crash } while a world's way down is asked (LandChoice.jsx)
  const [tucked, setTucked] = useState(() => local.get(PANEL_KEY) === 'tucked');
  const timer = useRef(0);
  const gateTrip = useRef(null);
  useEffect(() => () => {
    clearTimeout(timer.current);
    gateTrip.current?.cancel();
  }, []);
  // what a pickup gave, said for a moment over the flight cluster (the scene's 'pickup' event: pickups.js's name and line)
  const [pickupNote, setPickupNote] = useState(null);
  const pickupTimer = useRef(0);
  useEffect(() => () => clearTimeout(pickupTimer.current), []);
  const notePickup = useCallback((text) => {
    clearTimeout(pickupTimer.current);
    setPickupNote(text);
    pickupTimer.current = setTimeout(() => setPickupNote(null), 2200);
  }, []);
  // The Shipyard's doors (its corner button, the panel's link and H) all come through here: shut under the galaxy map, while a jump is
  // on and in the first moments. Open, it holds the scene still, so a jump that begins under it (the course, a star, a link asked for)
  // shuts it: otherwise the jump would stall behind it.
  const openYard = useCallback(
    (on) => {
      if (on && (mapOpen || jumping || leaving || choosing)) return;
      setYard(on);
    },
    [setYard, mapOpen, jumping, leaving, choosing],
  );
  useEffect(() => {
    if (jumping && yard) setYard(false);
  }, [jumping, yard, setYard]);

  // the URL is the system you're in: put it right as you come in
  useEffect(() => {
    if (!param) navigate(`/galaxy/${current}`, { replace: true });
  }, [param, current, navigate]);
  // The system the scene's to be in: where its jumps have taken you, or the
  // URL's when that changes under the page (a link, the back button). Not
  // the URL as it stands: the router puts the page's own URL changes through
  // as transitions, so for a render or two after an arrival it still names
  // the system just left, and the scene would jump straight back there.
  const [wanted, setWanted] = useState(current);
  // the course plotted on the galaxy map (a system's id, or none): the flight HUD points the way and J jumps to it
  const [course, setCourse] = useState(null);
  useEffect(() => setCourse(null), [current]);
  const seen = useRef(param);
  useEffect(() => {
    if (!param || param === seen.current) return;
    seen.current = param;
    setWanted(param);
    // (with no 3D to fly there in, you're there)
    if (!view.current.live) setCurrent(param);
  }, [param]);
  useEffect(() => {
    local.set(LAST_KEY, current);
  }, [current]);

  const tuck = (on) => {
    setTucked(on);
    local.set(PANEL_KEY, on ? 'tucked' : 'open');
  };
  // the quiet HUD (docs/superpowers/specs/2026-11-18-quiet-hud-design.md), as on the universe map: in the drawn galaxy, a ship
  // flying or the camera looking round, the side panel, the site's nav, the corner's tools and the keys card go, and the flight
  // menu (Esc) has them; with no ship, the camera's line at the foot (LookPrompt) has the panel's course and its ships
  // (from the loading on, menu/dress.js's flightQuiet: the panel and the nav were up over "Plotting a course" and went as the galaxy came)
  const [drawn, setDrawn] = useState('loading'); // (how far the 3D has got: GalaxyView's onLive)
  const quiet = flightQuiet(drawn);
  // (at one of the system's places with its port, the side panel comes back while flying, with the port's market on its card:
  // GalaxyPanel's; it goes again as the ship leaves it, as the universe's does docked)
  const atPort = Boolean(ship && at && sys && goalsOf(sys).some((g) => g.id === at));
  const panelNow = !quiet || atPort;
  // the way home, said once a visit as the flying begins (homeGate.js): a line over the HUD's mark; a touch screen's Home button says it (GalaxyView's `homeNew`)
  const [homeNew, setHomeNew] = useState(false);
  useEffect(() => {
    if (drawn !== 'live' || !ship) return undefined;
    let seen = '1';
    try {
      seen = window.sessionStorage.getItem(HOME_NOTE_KEY);
      window.sessionStorage.setItem(HOME_NOTE_KEY, '1');
    } catch {
      /* storage unavailable */
    }
    if (!homeNoteDue(seen)) return undefined;
    setHomeNew(true);
    const t = setTimeout(() => setHomeNew(false), 8000);
    return () => clearTimeout(t);
  }, [drawn, ship]);
  const [controls, setControls] = useControls();
  const menuOk = quiet && !leaving && !choosing && !mapOpen && !jumping && !yard;
  const menu = useFlightMenu({ enabled: menuOk });
  const { openMenu, closeMenu, openShip } = menu;
  const menuOn = useRef(false);
  menuOn.current = menuOk;
  // a controller's Start (and B while it's up): the menu opened and shut, as Esc's is (galaxy/pad.js)
  const padMenu = useRef(null);
  padMenu.current = (what) => {
    if (what === 'close' || menu.open) closeMenu();
    else if (menuOn.current) openMenu();
  };
  useFlightMode(quiet && !leaving);
  const pickShip = (id) => {
    audioContext();
    setShip(id);
    local.set(SHIP_KEY, id);
  };

  // out of the page: the screen fades, and on (down through the air, glowing,
  // when it's onto the planet). Home to the map, through the gate home: its
  // gold mouth sucks the ship in and the camera after it, out over the
  // galaxy falling away below and through the map's own gate
  // (hyperspace3d/crossing.js's 'gatehome'), held inside till the map has
  // come up under it (pages/Universe.jsx lets it go); `through`, flown into
  // the gate (the ship caught up with from its eye), or the portal opening
  // ahead of it, asked for from the menu or the map. The crew's own jump
  // where the crossing can't play.
  const leave = useCallback(
    (to, { jump = false, land = false, through = false } = {}) => {
      if (leaving || gateTrip.current) return;
      // (a crossing home rides over the galaxy as it is: no fade to black under it, hyperspace3d/crossing.js)
      const ride = jump && canRide();
      setLeaving({ to, land, ride });
      if (jump) {
        const cross = ride ? { style: 'hyper', ride: { look: 'gatehome' }, from: through ? CROSS_JOIN : 0, hold: true, holdMost: HOME_HOLD } : { style: crew?.jump };
        gateTrip.current = jumpOut({ to, navigate, delay: 1250, ...cross });
        return;
      }
      timer.current = setTimeout(() => navigate(to), land ? 1500 : 650);
    },
    [leaving, navigate, crew],
  );
  // Flown into the planet: the crash plays, and then you're down on its
  // surface, the screen washing out in the system's colour on the way (as
  // the universe map does it: pages/Universe.jsx's crashInto). True when
  // there's a surface to go down to; otherwise the scene puts you back
  const onCrash = useCallback(
    (id) => {
      if (!id || !canLand(id) || leaving || choosing) return false;
      // (a world bf2-web's engine plays: which way down is asked once the crash has played, with neither side fetched
      // yet; the scene puts the ship back off the planet meanwhile, which is where staying in orbit leaves it)
      if (waysDown(id)) {
        timer.current = setTimeout(() => setChoosing({ id, crash: true }), 700);
        return false;
      }
      const { to } = wayDown(id);
      prefetchSurface();
      setLeaving({ to, crash: true });
      timer.current = setTimeout(() => navigate(to), 700);
      return true;
    },
    [leaving, choosing, navigate],
  );
  // Down onto the planet you're at, flown: the ship dives on it, the air
  // glows round it, and the runtime hands over to the surface's world,
  // built behind the dive and taking over as it ends ('dove'); then the
  // route follows. Without the 3D flying (or a dive it can't make), the
  // old way: the glow, then the surface's page.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true; // (set here, not at first render: React's second run of an effect in development cleans up and comes back)
    return () => void (alive.current = false);
  }, []);
  const dove = useRef(null); // resolves the dive's end
  const landing = usePrepareProgress(surfaceModule); // (the surface's prepare, for Land's loading screen)
  const landingWait = usePrepareWait(surfaceModule, landing, Boolean(leaving?.prep)); // (and why, once it holds)
  const land = useCallback(
    (id, district = null, how = {}) => {
      if (!canLand(id) || leaving) return;
      audioContext();
      // (a world bf2-web's engine plays has two ways down: asked side by side, unless the way is already said: a
      // district, or how.free, is its open world)
      if (!district && !how.free && waysDown(id)) {
        setChoosing({ id });
        return;
      }
      const { to, game } = wayDown(id, district, how);
      // (the engine's menu is reached by the route, with no surface made or handed over; the open world is the
      // surface's like any world's)
      if (game) {
        leave(to, { land: true });
        return;
      }
      prefetchSurface();
      const host = view.current.live ? view.current.host?.() : null;
      // (another of the world's maps lands by the route: the handed-over world is the main one)
      if (!host || district) {
        leave(to, { land: true });
        return;
      }
      // (a surface drawn on another renderer than the galaxy's can't be made behind it: the galaxy draws classic
      // and the surfaces on the node renderer, and the canvas changing under the dive failed the runtime, the
      // landing stuck at its loading screen. The dive is flown here, and the route mounts the surface after it)
      if (!runtime().canHandOver(surfaceModule)) {
        setLeaving({ to, land: true, dive: true });
        new Promise((r) => {
          dove.current = r;
          if (!view.current.dive()) r(); // (a dive it can't make: straight down)
          timer.current = setTimeout(r, DIVE_MAX); // (a dive that never ends still lands)
        }).then(() => {
          if (alive.current) navigate(to);
        });
        return;
      }
      // the surface made and sent to the graphics chip first, behind the
      // landing's loading screen, with the ship holding where it is; then the
      // dive, which has nothing left to load (built behind it, the dive
      // stopped for a second or more)
      setLeaving({ to, prep: true });
      const after = new Promise((r) => (dove.current = r));
      const onBuilt = () => {
        if (!alive.current) return;
        setLeaving({ to, land: true, dive: true });
        if (!view.current.dive()) dove.current?.(); // (a dive it can't make: straight down)
        timer.current = setTimeout(() => dove.current?.(), DIVE_MAX); // (a dive that never ends still lands)
      };
      runtime()
        .handover(surfaceModule, surfaceProps(id, { ship, loadout, build, net: online.client, reduced, effects: groundEffects(id, oathKept, Date.now()), crew: readCrewStyle(localSaves(), local.get(HERO_KEY)), arms: skillFx.arms }), host, { fade: 900, held: true, after, onBuilt })
        .catch(() => false)
        .then(() => after)
        .then(() => {
          if (!alive.current) return; // (gone elsewhere meanwhile: not this page's to steer)
          navigate(to); // (not handed over: the page makes its own)
        });
    },
    [leave, leaving, navigate, ship, loadout, build, online.client, reduced, oathKept, skillFx.arms],
  );
  // The way down picked (LandChoice.jsx): Battlefront by its route, through the landing's glow; the open world as any
  // world's surface, made behind the loading screen and dived on. After a crash there is no ship to dive: either way
  // goes by the route, through the crash's wash.
  const pickWay = useCallback(
    (way) => {
      const asked = choosing;
      if (!asked) return;
      setChoosing(null);
      const world = WANTS[way.id] === 'surface';
      if (world && !asked.crash) {
        land(asked.id, null, { free: true });
        return;
      }
      if (world) prefetchSurface();
      if (!asked.crash) {
        leave(way.to, { land: true });
        return;
      }
      setLeaving({ to: way.to, crash: true });
      timer.current = setTimeout(() => navigate(way.to), 700);
    },
    [choosing, land, leave, navigate],
  );
  // a way meant (a pointer on its tile, the keys moved to it): that side's code comes ahead, and nothing of the other's
  const wantWay = useCallback((way) => {
    if (WANTS[way.id] === 'surface') {
      prefetchSurface();
      import('./GalaxySurface').catch(() => {});
    } else import('./Battlefront').catch(() => {});
  }, []);
  // (whether this browser can run the engine at all, asked of the browser alone: no adapter is requested for a menu)
  const choice = useMemo(() => (choosing ? landChoice(choosing.id, { name: systemById(choosing.id)?.name, runs: engineSupport(probeBrowser(window), { beforeIsolation: true, beforeAdapter: true }) }) : null), [choosing]);

  // near a planet you can land on: the surface's code, and its page's, come ahead
  useEffect(() => {
    if (!(at === 'planet' || at === 'cloudcity') || !canLand(current)) return;
    // (a world bf2-web's engine plays: neither way down is fetched until it is meant, wantWay; the open world never
    // waits on Battlefront's, nor Battlefront on the surface's)
    if (waysDown(current)) return;
    prefetchSurface();
    import('./GalaxySurface').catch(() => {});
  }, [at, current]);

  // The jump to lightspeed between systems is the site's own (App's
  // Hyperspace, the same as the universe map's): played over the scene from
  // the moment the ship spools up, held in its tunnel while the next system's
  // built and the light-years flown, let go when the scene comes out of it
  // (or the Empire's Interdictor pulls it out short).
  const jumpHold = useRef(null);
  const letGo = () => {
    jumpHold.current?.();
    jumpHold.current = null;
  };
  useEffect(() => letGo, []);

  // a course plotted on the map, or J with one: away you go. The scene may refuse (an Interdictor's hold, a crash, a dive: it says why
  // itself, and the map and the course stay as they are); only with no scene to ask is the system's page opened
  const jumpTo = useCallback(
    (id) => {
      audioContext();
      if (view.current.live) {
        if (!view.current.jump(id)) return;
      } else navigate(`/galaxy/${id}`, { replace: true });
      setMapOpen(false);
      setCourse(null);
    },
    [navigate],
  );

  // what the scene says: to the comms, and to the page
  const onEvent = useCallback(
    (e) => {
      if (e.type === 'earn') {
        pay(e.what, e.n, e.side ?? 'galaxy');
        return;
      }
      // a trip to a pilot over: with them, gone, or given up; the follow's done
      if ((e.type === 'arrived' || e.type === 'lost') && typeof e.id === 'string' && e.id.startsWith('pilot:')) {
        if (e.type === 'lost') notePilot(`${e.name ?? 'They'} ${e.name ? 'has' : 'have'} gone`);
        else if (e.done) notePilot(`With ${e.name ?? 'them'}`);
        if (followRef.current && e.id === `pilot:${followRef.current}`) follow(null);
        return;
      }
      if (e.type === 'pickup') {
        notePickup(`${e.name} · ${e.line}`);
        return;
      }
      if (e.type === 'menu') {
        padMenu.current?.(e.what);
        return;
      }
      if (e.type === 'note') {
        notePickup(e.text);
        return;
      }
      if (e.type === 'dove') {
        dove.current?.();
        dove.current = null;
        return;
      }
      if (e.type === 'home') { // (into the gate home, homeGate.js: the crew's own jump, and out at the gate on the universe map)
        leave(e.to, { jump: true, through: true });
        return;
      }
      // (the Shipyard's open: its own keys are the ones that count, and the map and the jump wait)
      if (yard && (e.type === 'map' || e.type === 'jumpKey')) return;
      if (e.type === 'map') {
        setMapOpen((o) => !o);
        return;
      }
      if (e.type === 'jumpKey') {
        // J with the nose on no star: to the course plotted on the map, if there is one, else the map to plot it on
        if (course && course !== current) jumpTo(course);
        else setMapOpen(true);
        return;
      }
      if (e.type === 'jumpCover') {
        window.dispatchEvent(jumpEvent(crewById(e.kind)?.jump, { from: e.from, onPeak: e.onPeak }));
        return;
      }
      if (e.type === 'jump') {
        // asked for under the Interdictor's hold: the panel says why not
        if (e.phase === 'held') {
          setBalked(true);
          clearTimeout(balk.current);
          balk.current = setTimeout(() => setBalked(false), 3000);
          return;
        }
        if (e.phase === 'align') setCourse(null); // (a jump's begun, to the course or not: the plotted course is spent)
        setJumping(e.phase === 'cancel' || e.phase === 'out' ? null : { to: e.to, phase: e.phase });
        if (e.phase === 'spool') {
          letGo();
          jumpHold.current = holdJump();
          // (a crew door's, or a hyperspace ship's launch, covered at its flash: jumpCover, above)
          if (e.shot || e.launch) warmCrewJump(crewById(e.kind)?.jump);
          else window.dispatchEvent(new Event('tp:hyperspace'));
          // (through a black hole, the crew's had their word as it took them: galaxy/holes.js)
          if (e.why !== 'hole') comms.current?.handle({ type: 'event', id: 'jump' });
        } else if (e.phase === 'out' || e.phase === 'cancel') letGo();
        return;
      }
      if (e.type === 'interdicted') {
        setHeld({ to: e.to });
        comms.current?.handle(e);
        return;
      }
      // clear of the Interdictor's well: the drive's back (a crash ends the hold too, but earns nothing)
      if (e.type === 'find') {
        setFounds(readFound(local.get(FOUND_KEY)));
        return;
      }
      if (e.type === 'wellclear') {
        setHeld(null);
        setBalked(false);
        if (e.why === 'crash') return;
        unlock('interdicted');
        comms.current?.handle({ type: 'event', id: 'wellclear' });
        return;
      }
      if (e.type === 'tractor') {
        comms.current?.handle({ type: 'event', id: 'tractor' });
        return;
      }
      if (e.type === 'boarded') {
        comms.current?.handle({ type: 'event', id: 'boarded' });
        return;
      }
      // a moment of the war's battle: the commander on the comms, then the crew (warVoice.js)
      if (e.type === 'event' && e.id === 'battle') {
        const record = mine(e.war);
        if (e.sub === 'won' && record.major) unlock('gcwMajor');
        const lines = battleSay(e, crew?.id, record);
        if (lines.length) comms.current?.handle({ type: 'lines', lines });
        return;
      }
      if (e.type === 'action') {
        const s = systemById(current);
        if (e.id === 'deathstar') leave('/deathstar');
        else if ((e.id === 'planet' || e.id === 'cloudcity') && canLand(s.id)) land(s.id);
        // (an uncharted world has no ground and no mission: nothing to do at it but look)
        else if ((e.id === 'planet' || e.id === 'cloudcity') && s.game) navigate(s.game.status === 'live' && s.game.to ? s.game.to : `/galaxy/${s.id}/mission`);
        return;
      }
      // a knock as hard as it was (galaxy/mapFeel.js's force, the hit law's gain)
      if ((e.type === 'bump' || e.type === 'crash') && e.force) {
        const k = knockLaw.hit(e.force, e.type);
        if (k) thud({ gain: k.gain, pitch: k.pitch });
      }
      comms.current?.handle(e);
    },
    [current, leave, navigate, land, unlock, crew, pay, notePilot, notePickup, follow, course, jumpTo, yard],
  );
  const onArrive = useCallback(
    (id) => {
      setJumping(null);
      setAt(null);
      setCurrent(id);
      setWanted(id);
      seen.current = id;
      navigate(`/galaxy/${id}`, { replace: true });
    },
    [navigate],
  );
  const onBoard = useCallback((path) => leave(path), [leave]);

  // Escape: stop coming round for a jump or flying itself (the map has its own
  // Escape, HoloMap.jsx: it takes the key first, and a dialog open stands this down)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || leaving) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (view.current.escape()) e.preventDefault();
      // (and with nothing to back out of, flying: the menu)
      else if (menuOn.current) {
        e.preventDefault();
        openMenu();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [leaving, openMenu]);

  // the side panel (GalaxyPanel.jsx): beside the galaxy, or, flying, the flight menu's Map tab, whose buttons shut the menu as they go
  const galaxyPanel = (inMenu) => {
    const shut = (fn) => (fn && inMenu ? (...a) => (closeMenu(), fn(...a)) : fn);
    return (
          <GalaxyPanel
            system={sys}
            at={at}
            ship={ship}
            onShip={shut(pickShip)}
            onHangar={
              ship && !jumping
                ? inMenu
                  ? () => openShip('shipyard') // (in the menu, the Hangar is its Ship tab)
                  : () => {
                      setHangarTab('shipyard'); // (the panel's link says the shipyard: the Hangar opens on it)
                      openYard(true);
                    }
                : null
            }
            onMap={shut(() => setMapOpen(true))}
            onGo={shut((id) => view.current.goTo(id))}
            onLeave={shut(() => leave(HOME_GATE.to, { jump: true }))}
            found={found}
            onBoard={shut((path) => leave(path))}
            onLand={canLand(sys.id) ? shut((district, how) => land(sys.id, district, how)) : null}
            districts={SITES[sys.id]?.districts ?? []}
            tucked={inMenu ? false : tucked}
            onTuck={inMenu ? null : tuck}
            jumping={jumping}
            held={held}
            balked={balked}
            oath={oath}
            suggested={suggested}
            onSwear={onSwear}
          />
    );
  };

  // (every system's colour is light, readable on the dark page: so dark on a button)
  const accent = { '--accent': sys.accent, '--accent-text': sys.accent, '--btn-bg': sys.accent, '--btn-ink': '#03040a' };
  return (
    <div className="dark-scope universe-page galaxy-page" style={accent} data-tucked={tucked || !panelNow ? '' : undefined} data-quiet={quiet ? '' : undefined} data-card="" data-leaving={leaving && !leaving.prep && !leaving.ride ? (leaving.land ? 'land' : leaving.crash ? 'crash' : 'fade') : undefined} data-jumping={jumping?.phase} data-held={held ? '' : undefined}>
      <h1 className="sr-only">A galaxy far, far away: {sys.name}</h1>
      <p className="sr-only" aria-live="polite">
        {jumping ? `Jumping to ${systemById(jumping.to)?.name ?? 'lightspeed'}` : held ? `Interdicted short of ${systemById(held.to)?.name ?? sys.name}: an Imperial Interdictor's gravity well holds you` : `In the ${sys.system ?? sys.name} system`}
      </p>
      <GalaxyView
        system={wanted}
        here={current}
        handle={view}
        holo={holo}
        ship={ship}
        loadout={loadout}
        build={build}
        tune={tune}
        skillFx={skillFx}
        powerPicks={powerPicks}
        net={online.client}
        frozen={Boolean(leaving) || Boolean(choosing) || yard || (menu.open && !online.on)}
        quiet={quiet}
        controls={controls}
        onControls={setControls}
        onLive={setDrawn}
        homeNew={homeNew}
        hangar={yard}
        onHangar={jumping ? null : openYard}
        onEvent={onEvent}
        onArrive={onArrive}
        onAt={setAt}
        found={found}
        onBoard={onBoard}
        onCrash={onCrash}
        onMap={() => setMapOpen(true)}
        oath={oath}
        course={course}
      />
      {crew && <Comms control={comms} crew={galaxyCrew(crew)} reduced={reduced} />}
      <EarnNote note={yardNote} notes={earned} />
      {ship && !leaving && !quiet && (
        <Suspense fallback={null}>
          <HangarPanel
            open={yard}
            onOpen={openYard}
            tab={hangarTab}
            onTab={setHangarTab}
            enabled={yard || (!mapOpen && !jumping && !choosing)}
            ship={ship}
            shipName={crew?.ship ?? ''}
            live={live}
            lastBuild={garage[ship] || null}
            saves={yardSaves}
            dropped={dropped}
            onApply={applyDraft}
            onSell={sellPart}
          />
        </Suspense>
      )}
      {(pilotNote || homeNew) && !leaving && (
        <p className="universe-prompt galaxy-note" data-on="" data-plain="" data-home={pilotNote ? undefined : ''} role="status">
          {pilotNote ?? <><kbd className="hud-cap universe-prompt-key">U</kbd>{HOME_GATE.line}</>}
        </p>
      )}
      {pickupNote && !leaving && (
        <p className="galaxy-pickup-note" role="status">
          {pickupNote}
        </p>
      )}
      {!leaving && <Online online={online} ship={ship} />}
      {menu.open && drawn === 'live' && <FlightBackdrop />}
      {quiet && !leaving && (
        <FlightMenu
          open={menu.open}
          tab={menu.tab}
          onTab={menu.setTab}
          onOpen={openMenu}
          onClose={closeMenu}
          enabled={menuOk}
          ship={ship}
          loadout={loadout}
          build={build}
          picks={powerPicks}
          carry={skillFx?.carry}
          fx={skillFx}
          route="/galaxy"
          where="galaxy"
          map={galaxyPanel(true)}
          controls={controls}
          onControls={setControls}
          shipName={crew?.ship ?? ''}
          page={menu.page}
          onPage={menu.setPage}
          hangarTab={hangarTab}
          onHangarTab={setHangarTab}
          live={live}
          lastBuild={garage[ship] || null}
          saves={yardSaves}
          dropped={dropped}
          onApply={applyDraft}
          onSell={sellPart}
          onShip={pickShip}
          paused={!online.on}
          online={online}
          // (a touch screen's: the view isn't a thumb button while flying, the menu's Settings tab has it)
          acts={[{ label: 'Change view', note: 'the cockpit, or behind the ship', run: () => view.current.seat?.() }]}
        />
      )}
      {panelNow && galaxyPanel(false)}
      {quiet && !ship && !leaving && !choosing && !jumping && !mapOpen && <LookPrompt where="galaxy" onAct={(id) => (id === 'map' ? setMapOpen(true) : id === 'ship' && openShip('overview'))} />}
      {mapOpen && <HoloMap holo={holo} current={current} online={online} onJump={jumpTo} onCourse={setCourse} course={course} onClose={() => setMapOpen(false)} onLeave={() => leave(HOME_GATE.to, { jump: true })} oath={oath} oaths={oathKept.oaths} suggested={suggested} onSwear={onSwear} onTheatre={onTheatre} />}
      {ship && !leaving && !choosing && !jumping && at && (at === 'planet' || at === 'cloudcity') && canLand(current) && (
        <button type="button" className="galaxy-land" onClick={() => land(current)}>
          <kbd>E</kbd> Land on {at === 'cloudcity' ? 'Cloud City' : sys.name}
        </button>
      )}
      {ship && !leaving && !jumping && at === HOME_GATE.id && (
        <button type="button" className="galaxy-land" onClick={() => view.current.goTo(HOME_GATE.id)}>
          <kbd>E</kbd> Fly through · the universe
        </button>
      )}
      {choice && <LandChoice choice={choice} onPick={pickWay} onIntent={wantWay} onClose={() => setChoosing(null)} />}
      {exit && <div className="galaxy-exit" aria-hidden="true" />}
      {/* (the surface getting ready before the dive: Land's loading screen) */}
      <LoadingVeil shown={Boolean(leaving?.prep)} progress={landing.value} step={landing.step} title={`Preparing to land on ${sys.name}`} waiting={landingWait.waiting} onSkip={landingWait.onSkip} />
      {leaving?.land && <div className="galaxy-entry" aria-hidden="true" />}
      {leaving?.dive && (
        <p className="galaxy-entry-note" role="status">
          Coming down through the atmosphere…
        </p>
      )}
      <div className="universe-fade" aria-hidden="true" style={{ background: leaving?.crash ? sys.accent : '#000' }} />
    </div>
  );
}
