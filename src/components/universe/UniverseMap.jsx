import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { WorldHost, useWorld } from '../../runtime';
import universeModule from './module';
import { useMediaQuery, useReducedMotion } from '../../lib/hooks';
import { useWallet, useWalletValue } from './useWallet';
import { coreOf, tiersOf } from './ships/tiers';
import FlightSettings from './FlightSettings';
import Hangar from './Hangar';
import { UNIVERSES, byId } from './universes';
import { useNavigate } from 'react-router-dom';
import { ORDER, keyStep } from './layout';
import FlatMap from './FlatMap';
import FootHint, { HINT_MS } from './FootHint';
// (a stall's dialog, walking a station: fetched the first time one's opened)
const ShipLift = lazy(() => import('./aboard/ShipLift'));
const ShipSwitchBar = lazy(() => import('./aboard/ShipSwitchBar'));
const DestroyerFlightBar = lazy(() => import('./aboard/DestroyerFlightBar'));
const StallDialog = lazy(() => import('./places/StallDialog'));
const HomeCard = lazy(() => import('./places/HomeCard'));
const HomeDo = lazy(() => import('./places/HomeDo.jsx'));
const HomeSay = lazy(() => import('./places/HomeSay'));
const HomeWay = lazy(() => import('./places/HomeWay'));
const BayFilm = lazy(() => import('./places/BayFilm'));
import CapitalPrompt from './landing/CapitalPrompt';
import UniverseLoading from './UniverseLoading.jsx';
import { crewById } from './crews';
import { forgetMap, mapDrawing, mapLoading, mapReady } from '../../lib/mapReady';
import { settle } from '../../lib/settle';
import { onPadInUse, padInUse } from '../../lib/padInUse';
import { setMoneyShip } from '../../lib/money';
import { RiShieldLine } from 'react-icons/ri';
import PowerBar from './PowerBar';
import AttackSight from './AttackSight';
import SurveyRadar from './explore/SurveyRadar';
// (the kit's parts by their files, not its index: the index brings the
// Battlefront screens and their records, 260 KB of JSON parsed before the
// map's first frame and never used on it; the kit's two sheets the index
// would have brought, brought here)
import '../../runtime/hud/hud.css';
import '../../runtime/hud/cluster.css';
import Abilities from '../../runtime/hud/Abilities.jsx';
import LookPad from '../../runtime/hud/LookPad.jsx';
import FlightHud from '../../runtime/hud/flight/FlightHud.jsx';
import GunnerHud from './ride/GunnerHud.jsx';
import Prompt from '../../runtime/hud/Prompt.jsx';
import Reticle from '../../runtime/hud/Reticle.jsx';
import { PROMPT as LOOK_PROMPT } from '../../runtime/look';
import { CARGO, HOME_WORDS, STATION_ACTS, WAY_HOME } from './words';
import UniverseCalm from './UniverseCalm.jsx';
import { deriveWhere } from './calmHud';
import { pageAhead } from '../../lib/pageAhead';

// The map: the 3D scene (scene.js and planets.js, a world module on the
// world runtime: ./module.js, mounted with useWorld) with the
// planets' names as buttons over it. React renders the names once; the
// scene moves them as it draws. The names are one focus group: the arrow
// keys step through the universes, Home and End jump to the ends. With a
// ship picked there's a ring that shows the drag-to-steer stick, a gauge of
// how high it flies, its shields (while there's trouble about), the
// targeting HUD (the gun line, the lock on a hunter with the lead to shoot
// at and, for the tough ones, what they have left, arrows at the edge for
// the ones coming at you that you can't see, and the way to wherever you're
// going; the scene places them), Boost, Fire (held, it keeps firing), View
// (the cockpit or behind the ship) and nose-up and nose-down buttons on touch
// screens, the flight settings (FlightSettings.jsx, kept between visits),
// the way into the Shipyard (Hangar.jsx, the button; the yard is the
// page's) and a line on how to fly until you do. While the
// 3D loads the box says so (3D first: never the flat map in the meantime);
// if 3D is off, fails or is lost, the flat map (FlatMap.jsx) takes the box. Online,
// the other pilots' callsigns ride over their ships (the scene moves them).
// The map button (and M) opens the nav map (the page's: NavMap.jsx); `drive`
// is the one picked there, how the ship goes anywhere it's sent, and
// `charting` says the nav map's open (the director holds off meanwhile).

// the crew member's two abilities on foot (footAbilities.js), the scene writing their names
const FOOT_ABILITIES = [
  { slot: 'power', key: 'G' },
  { slot: 'second', key: 'V' },
];

export default function UniverseMap({ selected, onSelect, onOpen, handle, frozen, covered = false, quiet = false, skin = null, arrival = null, earnNotes = null, yardNote = null, touring = null, onStopTour = null, controls, onControls, ship, onShip = null, loadout, canFit = false, hangar = false, onHangar, net = null, onEvent, onLand, onCrash, drive = 'super', charting = false, onMap, startAt = null, risen = false, universe = null, pocket = false, pocketName = null, skillFx = null, powerPicks = null, onLive = null }) {
  const labels = useRef({});
  const tags = useRef(null);
  const stick = useRef(null);
  const abilitiesEl = useRef(null); // the crew member's abilities on foot, as a touch screen's buttons (in the cluster on a desktop)
  const powers = useRef(null); // the crew's two powers' tiles in it (PowerBar.jsx; the scene writes them: powers.js)
  const aids = useRef(null); // a fight's aids' touch chips in it, on the powers row (the scene writes them: aidPlay.js)
  const touch = useMediaQuery('(pointer: coarse)');
  const { economy, market, record } = useWallet({ ask: false }); // (the wallet a bounty's paid off from, and the market beside it)
  // the crew's tiers, Mk I to V, as the wallet owns them (ships/tiers.js): Mk I everywhere till it's loaded
  // (ownedAt says what it owns changed, and only that: a kill's credits, a scan or a load in the hold
  // re-render nothing here, where each used to re-render the map, its panel and every face on it)
  const ownedAt = useWalletValue((w) => w.economy?.ownedAt ?? -1, { ask: false });
  const tiers = useMemo(() => (ownedAt >= 0 && economy && ship ? tiersOf(economy.owns, ship) : null), [economy, ownedAt, ship]);
  // the crew's hold is the wallet's cargo, so a Mk IV or Mk V takes its rares from it
  useEffect(() => {
    if (!economy) return undefined;
    economy.setCargo(market && ship ? market.cargo(ship, coreOf(economy, ship).hold) : null);
    return () => economy.setCargo(null);
  }, [economy, market, ship, tiers]);
  // the money every sum is shown in while the map's open: the ship's (lib/money.js), the universe's credits after
  useEffect(() => {
    setMoneyShip(ship);
    return () => setMoneyShip(null);
  }, [ship]);
  const hud = useRef(null);
  const gunner = useRef(null); // the gunner's HUD, on a crewmate's guns (ride/GunnerHud.jsx: the scene writes it)
  const siegeEl = useRef(null); // the Citadel's siege (siege.js)
  const prompt = useRef(null);
  const cargoEl = useRef(null); // the hold's gauge, flying (cargo/gauge.js: the scene writes it)
  const sightEl = useRef(null); // the planet power's attack sight, opened by B (cataclysm/sight.js: the scene writes it)
  const enterBtn = useRef(null); // into the world you're down on (landings/wayin.js): the scene shows it
  // out of the ship on a planet (the controls change), and where you could land
  const [onFoot, setOnFoot] = useState(false);
  const [inStation, setInStation] = useState(false); // (on foot in a station's inside, places/dockScene.js: no gun, no abilities)
  const [looking, setLooking] = useState(null); // the look on foot: its mode, and whether the pointer's locked (scene.js's 'look')
  const [reticle, setReticle] = useState(null); // the crosshair on foot (runtime/hud's reticleState, scene.js's 'reticle')
  const [landable, setLandable] = useState(null);
  const [capital, setCapital] = useState(null);
  const [phoneNear, setPhoneNear] = useState(false); // at the phone in the Vault (phone.js): a touch button to pick it up
  const [footHint, setFootHint] = useState(false);
  const [aboard, setAboard] = useState(false); // (walking your own ship's interior or decks, aboard/)
  const [aboardRoom, setAboardRoom] = useState(null);
  const [aboardBack, setAboardBack] = useState(null); // (a walked ship's own way back to its seat: aboard/walks.js's `back`)
  const [shipLift, setShipLift] = useState(null); // null | 'hangar' | 'bridge'
  const [holoOpen, setHoloOpen] = useState(false);
  const [tactical, setTactical] = useState(null);
  const [flagship, setFlagship] = useState(null);
  const [stall, setStall] = useState(null); // (a stall's dialog open, walking a station: scene.js's 'stall', { spot, dest, vendor })
  // landing at a home station (places/homeBays.js): the way asked as the ship runs in ('homeWay'), the station walked
  // ({ id, colour }, from 'foot' out) and an exhibit's card open in it ('homeCard', { id, slot }), the walk held
  const [homeWay, setHomeWay] = useState(null);
  const [homeBay, setHomeBay] = useState(null); // (its bay's doors and air as the ship comes in and goes out: 'homeBay')
  const [homeIn, setHomeIn] = useState(null);
  const [homeCard, setHomeCard] = useState(null);
  const closeHomeCard = useCallback(() => setHomeCard(null), []);
  // (its things to do, places/HomeDo.jsx: E at a use spot ('homeUse', what the station's scene said), and a sheet up, the walk held)
  const [homeUse, setHomeUse] = useState(null);
  const [homeTodo, setHomeTodo] = useState(null); // (a controller's B there: the list, open and shut, 'homeTodo')
  const [homeHeld, setHomeHeld] = useState(false);
  const [homeSay, setHomeSay] = useState(null); // (someone's line there, E at them: 'homeSay', { name, line }; places/HomeSay.jsx)
  const closeHomeSay = useCallback(() => setHomeSay(null), []);
  const navigate = useNavigate();
  const closeStall = useCallback(() => setStall(null), []);
  const pad = useSyncExternalStore(onPadInUse, padInUse, padInUse); // (a controller in use: the hint on foot names its buttons)
  // the place's name as you come down on a planet (landings.js)
  const [arrive, setArrive] = useState(null);
  // (the flight settings are the page's, kept there: the flight menu's Settings tab changes them too)
  const setControls = onControls;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aim, setAim] = useState(null); // (the star the nose is on: the scene's word, aim.js; { id, name })
  const [hopping, setHopping] = useState(false);
  const [scanPulse, setScanPulse] = useState(null);
  const [scannerCooling, setScannerCooling] = useState(false);
  const [homeBy, setHomeBy] = useState(null); // (in a pocket of space, the Curve: there's a way home, the HUD's mark and U; the scene's wayHome)
  // (the settings and the hangar sit in the same place: one at a time)
  const openSettings = useCallback(
    (on) => {
      setSettingsOpen(on);
      if (on) onHangar?.(false);
    },
    [onHangar],
  );
  const openHangar = useCallback(
    (on) => {
      onHangar?.(on);
      if (on) setSettingsOpen(false);
    },
    [onHangar],
  );
  const events = useRef(onEvent);
  events.current = onEvent;
  const reduced = useReducedMotion();
  const flier = crewById(ship) ?? null; // (whose ship the loading screen says is coming)
  const { host, on, meant: meantNow, rt, status, hasDrawn, recovering } = useWorld(universeModule, {
    near: '0px', // (made once its box is in view, as useScene had it)
    progress: false, // (the loading page watches the prepare itself, UniverseLoading.jsx: a step of it re-renders that alone)
    props: {
      universe, // (the Expanse's seed: a pocket universe's, or the shared one; read once, the map is keyed on it)
      pocketName: pocket ? pocketName : null, // (a pocket's name, for where a cargo pod went down: signatures/pod.js)
      reduced,
      selected,
      ship,
      loadout,
      tiers,
      skillFx, // (the skill tree's effects and the powers picked: hangar/skills's, the page's)
      powerPicks,
      controls,
      labels,
      stick,
      abilities: abilitiesEl,
      powers,
      aids,
      wallet: economy,
      market,
      record,
      hud,
      gunner,
      siege: siegeEl,
      net,
      tags,
      prompt,
      cargo: cargoEl,
      sight: sightEl,
      enter: enterBtn,
      frozen: frozen || hangar || Boolean(shipLift) || Boolean(stall) || Boolean(homeCard) || homeHeld, // (the Shipyard over it: nothing moves, nothing's drawn; a stall's or an exhibit's dialog: the walk held)
      covered, // (the menu's still over the page: stepped, not drawn, scene.js's underStill)
      drive,
      charting,
      startAt,
      risen, // (startAt is the way back up out of that planet's flight: the ship over its air, climbing on, arrival/rise.js; read once, at the spawn)
      onPick: onSelect,
      onOpen,
      onLand,
      onCrash,
    },
    // (a pocket universe is a map of its own: made afresh for its seed, never
    // the last one's adopted, which a remount for a new key would have had;
    // and made again when reduced motion is turned on or off, which the
    // scene reads once, as useScene made it again)
    rebuild: `${universe ?? 'shared'}|${reduced ? 'still' : 'moving'}`,
    // (what the scene says comes out through the runtime's events: useWorld's, not a prop)
    onEvent: (e) => {
      if (e.type === 'scan') {
        setScanPulse(e);
        setScannerCooling(true);
      }
      if (e.type === 'scannerReady') setScannerCooling(false);
      if (e.type === 'surveyClear' || e.type === 'sector' || e.type === 'respawn' || (e.type === 'foot' && e.id === 'out')) setScanPulse(null);
      if (e.type === 'aim') setAim(e.id ? { id: e.id, name: e.name } : null);
      if (e.type === 'hopRoute') setHopping(e.active);
      if (e.type === 'landable') setLandable(e.id);
      if (e.type === 'capitalOffer') setCapital(e.offer);
      if (e.type === 'look') setLooking(e);
      if (e.type === 'reticle') setReticle(e.state);
      if (e.type === 'phone' && e.what !== 'open') setPhoneNear(e.what === 'near');
      if (e.type === 'sector') setHomeBy(e.id === 'main' ? null : 'portal'); // (through a portal: at once, not at the next look below)
      if (e.type === 'foot' && e.id === 'arrive') setArrive({ title: e.title, sub: e.sub, at: Date.now() });
      if (e.type === 'foot' && e.id === 'out') {
        setOnFoot(true);
        setInStation(e.where === 'station');
        setAboard(Boolean(e.aboard));
        setAboardRoom(e.room ?? null);
        setAboardBack(e.back ?? null);
        setHoloOpen(false);
        setFootHint(true);
        setHomeIn(e.home ? { id: e.home, colour: e.colour } : null);
      }
      // (P aboard a walked ship: what P says next, on the line on foot)
      if (e.type === 'aboardView') setAboardBack((b) => (b ? { ...b, view: e.view } : b));
      if (e.type === 'foot' && (e.id === 'off' || e.id === 'in')) {
        setOnFoot(false);
        setInStation(false);
        setAboard(false);
        setAboardRoom(null);
        setAboardBack(null);
        setArrive(null);
        setStall(null);
        setShipLift(null);
        setHoloOpen(false);
        setHomeIn(null);
        setHomeCard(null);
        setHomeUse(null);
        setHomeSay(null);
      }
      if (e.type === 'aboardRoom') setAboardRoom(e.room ?? null);
      if (e.type === 'homeWay') setHomeWay(e.on ? { way: e.way, name: e.name, colour: e.colour } : null);
      if (e.type === 'homeBay') setHomeBay(e.on ? { stage: e.stage, air: e.air, alarm: e.alarm, name: e.name, colour: e.colour, landing: e.landing ?? null } : null);
      if (e.type === 'homeCard') setHomeCard({ id: e.id, slot: e.slot });
      if (e.type === 'homeUse') setHomeUse({ id: e.id, spot: e.spot, did: e.did, at: performance.now() });
      if (e.type === 'homeTodo') setHomeTodo({ id: e.id, at: performance.now() });
      if (e.type === 'homeSay') setHomeSay((was) => ({ name: e.name, line: e.line, n: (was?.n ?? 0) + 1 }));
      if (e.type === 'homeStep') setHomeIn((h) => h && { ...h, stepping: e.on });
      if (e.type === 'homePage') (setHomeWay(null), setHomeBay(null), setHomeCard(null));
      if (e.type === 'shipLift') {
        setHoloOpen(false);
        setShipLift(e.start ?? 'hangar');
      }
      if (e.type === 'commandHolo') {
        setHoloOpen(true);
        if (e.tactical) setTactical((prev) => ({ ...(prev ?? {}), tactical: e.tactical }));
      }
      if (e.type === 'tactical') {
        setTactical({
          tactical: e.tactical,
          escortActive: e.escortActive ?? 0,
          escortLastAt: e.escortLastAt ?? -Infinity,
          now: e.now ?? 0,
          wingOrder: e.wingOrder ?? null,
          lockName: e.lockName ?? null,
          lockSub: Boolean(e.lockSub),
          hasSubtargets: Boolean(e.hasSubtargets),
        });
      }
      if (e.type === 'flagship') {
        setFlagship(e.active ? { near: Boolean(e.near), distance: e.distance } : null);
      }
      if (e.type === 'launchShip' && e.kind) {
        setShipLift(null);
        setHoloOpen(false);
        onShip?.(e.kind);
      }
      if (e.type === 'stall') setStall({ spot: e.spot, dest: e.dest, vendor: e.vendor ?? null, look: e.look ?? 'own' });
      events.current?.(e);
    },
  });
  // drawn once (useWorld's `hasDrawn`, for this universe and motion: a pocket is a page of its own, keyed): never
  // its loading page again, for a lag, a quality step or the context lost and the map made again behind its last
  // picture (UniverseLoading.jsx). Made again after a lost context, the 3D page stays, not the flat map, with a
  // quiet word in a corner (useWorld's `recovering`)
  const meant = meantNow || (hasDrawn && recovering);
  // the scene itself, while it's the world on the runtime: its own calls (dive, travel, fire…)
  const view = useMemo(
    () => ({
      get current() {
        return rt?.current?.module === universeModule ? rt.current.world.scene : null;
      },
    }),
    [rt],
  );
  // (what's bought or sold at a stall's counter, carried by the dock's loaders: scene.js's haul, places/haul.js)
  const haulTrade = useCallback((t) => view.current?.haul?.(t) ?? false, [view]);

  // (whether the ship's in a pocket of space with a way home: looked at as the map comes up and now and then after, since a save,
  // a link or a respawn can put it there with no portal flown; the 'sector' event above says a crossing at once)
  useEffect(() => {
    if (!on || !ship) return undefined;
    const look = () => setHomeBy(view.current?.wayHome?.() ? 'portal' : null);
    look();
    const t = setInterval(look, 2000);
    return () => clearInterval(t);
  }, [on, ship, view]);

  // how far the map has got, for the launch (components/launch, through
  // lib/mapReady): its full-page cover stays up until the map is made, and
  // its card over the map until it's drawing (at once when there's nothing
  // to wait for: 3D held, off or failed, the flat map). The runtime draws
  // nothing while the page is covered, so a map made under the cover waits
  // at 'ready' (begun) to be uncovered; made means its shaders too (its
  // `ready`), which on a low tier the runtime begins it without. Gone with
  // the page.
  // (drawn here once, it stays drawn for the launch: a recovery never puts its cover back)
  useEffect(() => {
    if (!meant || on || hasDrawn) {
      mapDrawing();
      return undefined;
    }
    mapLoading();
    if (status !== 'ready') return undefined;
    let live = true;
    const made = rt?.current?.module === universeModule ? rt.current.world?.ready : null;
    settle(made, 20000).then(() => live && mapReady());
    return () => {
      live = false;
    };
  }, [meant, on, hasDrawn, status, rt]);
  useEffect(() => forgetMap, []);

  useEffect(() => {
    setOnFoot(false);
    setInStation(false);
    setAboard(false);
    setAboardRoom(null);
    setShipLift(null);
    setHoloOpen(false);
    setStall(null);
    setArrive(null);
  }, [ship]);
  useEffect(() => {
    setScanPulse(null);
  }, [on, reduced, ship]);
  // the ship's own model on its way as soon as the ship's known, beside the
  // map's code rather than after it, so the first frame has it (./shipLoad.js;
  // the scene takes it)
  useEffect(() => {
    if (meant && ship) import('./shipLoad').then((m) => m.shipAhead(ship), () => {});
  }, [meant, ship]);
  // and the one the cockpit seats you in, while you sit there: a replay keeps
  // flying its ship until the flash (pages/Universe's tp:board), and the
  // model it comes out in is ready by then rather than fetched from it
  useEffect(() => {
    if (!meant) return undefined;
    const board = (e) => typeof e.detail?.ship === 'string' && import('./shipLoad').then((m) => m.shipAhead(e.detail.ship), () => {});
    window.addEventListener('tp:board', board);
    return () => window.removeEventListener('tp:board', board);
  }, [meant]);
  useEffect(() => {
    if (!arrive) return undefined;
    const t = setTimeout(() => setArrive(null), 6500);
    return () => clearTimeout(t);
  }, [arrive]);
  // the keys on foot, for a while after stepping out
  useEffect(() => {
    if (!footHint) return undefined;
    const t = setTimeout(() => setFootHint(false), inStation ? HINT_MS.station : HINT_MS.elsewhere);
    return () => clearTimeout(t);
  }, [footHint, inStation]);

  // what the page needs from the map: whether it's drawing, the dive in,
  // Escape and the whole map while flying, and a Rick portal's far side
  // under its jump's flash
  useEffect(() => {
    if (!handle) return;
    handle.current = {
      live: on,
      dive: (id) => view.current?.dive?.(id) ?? 0,
      undive: () => view.current?.undive?.() ?? false, // (back on the map before the world went up: the dive let go, ./dive.js)
      // (the one-shot way down onto a generated planet: the box its world is made in behind the dive, and the dive held, let go and given back: landing/sceneLanding.js)
      host: () => host.current,
      landHold: (id) => view.current?.landHold?.(id) ?? false,
      landSkip: (id) => view.current?.landSkip?.(id) ?? false,
      landRelease: (id) => view.current?.landRelease?.(id) ?? false,
      landFree: (id) => view.current?.landFree?.(id) ?? false,
      landKeep: (id) => view.current?.landKeep?.(id) ?? false,
      landWorld: (to, st, o) => view.current?.landWorld?.(to, st, o) ?? Promise.resolve(null),
      shipDress: () => view.current?.shipDress?.() ?? null, // (what the ship was dressed from: the entry cutscene dresses it the same)
      escape: () => view.current?.escape?.() ?? false,
      whole: () => view.current?.whole?.() ?? false,
      travel: (id, d, o) => view.current?.travel?.(id, d, o) ?? false,
      dockAt: (id) => view.current?.dockAt?.(id) ?? false, // (the place card's Dock: what E does parked there, dockAct.js)
      homeNames: (el, onPick) => view.current?.homeNames?.(el, onPick), // (the home stations' names, written each frame: homeNames.js)
      useAid: (good) => view.current?.useAid?.(good) ?? null, // (a fight's aid from the hold: the Cargo tab's, scene.js's handle)
      moveTo: (pose) => view.current?.moveTo?.(pose) ?? false, // (the nav map's helm: the ship put where it was driven to)
      where: () => view.current?.where?.() ?? null,
      crossNow: () => view.current?.crossNow?.(),
      crossHold: () => view.current?.crossHold?.(), // (the page's overlay has the portal jump: the map waits on its flash)
      leave: () => view.current?.leave?.() ?? false, // (the menu's Leave the station: places/dockScene.js's leave())
      // (what a touch screen's thumbs gave up to the flight menu: the cockpit's view, and Rick's portal gun)
      seat: () => view.current?.seat?.(),
      portalGun: () => view.current?.portalGun?.(),
      goStation: (st) => view.current?.goStation?.(st) ?? false,
      launchEscort: (wing) => view.current?.launchEscort?.(wing) ?? false,
      launchFromBay: (kind) => view.current?.launchFromBay?.(kind) ?? false,
      returnToFlagship: (opts) => view.current?.returnToFlagship?.(opts) ?? false,
      // (the generated places: one found from the scene's sectors, one fetched off the main thread, those round the ship)
      place: (id) => view.current?.place?.(id) ?? null,
      fetchPlace: (id) => view.current?.fetchPlace?.(id) ?? Promise.resolve(null),
      nearby: (max) => view.current?.nearby?.(max) ?? [],
      chart: (q) => view.current?.chart?.(q) ?? null, look: { place: (id) => view.current?.look?.place(id) ?? null, park: (id, from) => view.current?.look?.park(id, from) ?? null }, // (what the nav map's chart shows of them, and lane 3's lookup, which never fetches)
    };
  }, [handle, host, on, view]);
  // whether a scene runs to find a link's place: live, still loading, or flat (3D off, failed or lost)
  useEffect(() => {
    onLive?.(meant ? (on ? 'live' : 'loading') : 'flat');
  }, [onLive, on, meant]);

  const focusable = selected ?? ORDER[0];
  const onKeyDown = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const to = keyStep(e.key, selected);
    if (to === undefined) return;
    e.preventDefault();
    onSelect(to);
    labels.current[to]?.focus();
  };

  // the touch buttons (FlightHud's grid: the held ones keep the finger till it lifts, so a thumb that drifts off doesn't let go)
  // (in a station there's no gun, and the view is your own eyes: the scene's swap() there)
  const buttons = {
    fire: inStation && !aboard ? null : (x) => view.current?.fire?.(x), // (aboard your own ship: a lead's lightsaber, scene.js's fire)
    boost: (x) => view.current?.boost?.(x),
    climb: (x) => view.current?.climb?.(x),
    // (the slide rocker, while the flight settings' A and D is Strafe: controls.js's steerInput)
    strafe: !onFoot && controls?.ad === 'strafe' ? (x) => view.current?.strafe?.(x) : null,
    target: onFoot ? null : (down, at) => view.current?.target?.(down, at), // (the Target button: a tap the next target, held what's on you)
    view: onFoot ? () => view.current?.swap?.() : () => view.current?.seat?.(),
    viewName: inStation ? 'View' : undefined,
    weapon: onFoot ? null : () => view.current?.weapon?.(),
    autoFire: onFoot ? null : () => view.current?.autoFire?.(), // (the Auto button, beside Fire: N's)
    countermeasure: onFoot ? null : () => view.current?.countermeasure?.(), // (the Flare button, beside Boost: Y's)
  };
  let jump = null;
  if (!onFoot && hopping) {
    jump = { className: 'universe-jump universe-jump-stop', label: 'Stop hops', onPress: () => view.current?.stopHops?.() };
  } else if (!onFoot && aim) {
    jump = { className: 'universe-jump', name: aim.name ?? 'it', onPress: () => view.current?.travel?.(aim.id, 'hyper') };
  }
  const refit = () => view.current?.refit?.(); // (the grid's size changed: the scene measures the open map again)
  const whereNow = useMemo(
    () =>
      deriveWhere({
        on,
        onFoot,
        homeBay,
        homeWay,
        capital,
        landable,
        hopping,
        aim,
        covered,
        charting,
        hangar,
        shipLift,
        stall,
        homeCard,
        settingsOpen,
        holoOpen,
        homeSay,
      }),
    [on, onFoot, homeBay, homeWay, capital, landable, hopping, aim, covered, charting, hangar, shipLift, stall, homeCard, settingsOpen, holoOpen, homeSay],
  );

  useEffect(() => {
    const page = host.current?.closest?.('.universe-page');
    if (!page) return undefined;
    page.toggleAttribute('data-aboard', aboard);
    return () => page.removeAttribute('data-aboard');
  }, [aboard, host]);

  return (
    <WorldHost
      world={{ host }}
      className="universe-map"
      data-ship={ship || undefined}
      data-foot={onFoot || undefined}
      data-station={inStation || undefined}
      data-aboard={aboard || undefined}
      data-home={(inStation && Boolean(homeIn)) || undefined}
      data-where={whereNow.state.now}
      data-reading={whereNow.reading}
      data-calm-hud={quiet ? '' : undefined}
    >
      {meant ? (
        <>
          {/* (until the map is drawing: everything sent to the graphics chip first, so it flies smoothly from its first frame;
              drawn, the bar runs on to the end as the veil fades, by its own transition. The chart is of where the ship is
              going, how far along under it; with a ship, a brief beside them: UniverseLoading.jsx) */}
          <UniverseLoading module={universeModule} on={on} loading={meant && !on} ship={ship} flier={flier} selected={selected} link={startAt} universe={universe} pocket={pocket ? pocketName : null} hasDrawn={hasDrawn} recovering={recovering} />
          <ul className="universe-labels" aria-label="Universes" onKeyDown={onKeyDown}>
            {UNIVERSES.map((u) => (
              <li key={u.id}>
                <button
                  ref={(el) => {
                    labels.current[u.id] = el;
                  }}
                  type="button"
                  className="universe-label universe-place-label"
                  data-station={u.kind === 'core' || undefined}
                  // (a station's big sign says a second line the button doesn't: read it too)
                  aria-description={u.sign?.[1]}
                  style={{ '--swatch': u.swatch }}
                  aria-pressed={selected === u.id}
                  tabIndex={u.id === focusable ? 0 : -1}
                  onClick={() => onSelect(u.id)}
                  onPointerEnter={() => view.current?.hover?.(u.id)}
                  onPointerLeave={() => view.current?.hover?.(null)}
                  onFocus={() => view.current?.hover?.(u.id)}
                  onBlur={() => view.current?.hover?.(null)}
                >
                  {u.label}
                </button>
              </li>
            ))}
          </ul>
          <div ref={tags} className="universe-tags" aria-hidden="true" />
          {/* the corner's tools: the flight settings, the Hangar's door and
              the nav map (no box of its own on a desktop, where each keeps
              its place; on a phone, flying, a row along the top) */}
          {/* (quiet, flying: put away, the flight menu has them; the Hangar's door stays in the page as H's, hidden: HangarPanel's doorAt) */}
          <div className="universe-tools" data-quiet={quiet || undefined}>
            {ship && on && !onFoot && !quiet && <FlightSettings controls={controls} onChange={setControls} open={settingsOpen} onOpen={openSettings} longJumps />}
            {ship && on && !onFoot && canFit && <Hangar open={hangar} onOpen={openHangar} />}
            {on && onMap && (
              <button type="button" className="universe-navmap-btn" data-ship={ship ? '' : undefined} onClick={onMap} aria-label="Nav map" title="Nav map (M)" aria-keyshortcuts="M">
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
                  <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.6" />
                  <path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M15.5 8.5l-2.2 4.8-4.8 2.2 2.2-4.8z" fill="currentColor" />
                </svg>
              </button>
            )}
          </div>
          {ship && on && (
            <>
              {/* the flight HUD, the galaxy's own (the HUD kit's FlightHud): the stick's ring, the altitude, the cluster bottom
                  centre (the radar, the shields, the speed and the kills, the line picked, the target; health on foot), the law's
                  strip and the overlay, with the Citadel's siege, the prompt and the way in after it; the jump button; and the
                  thumbs' grid (the world's own buttons first: the powers or abilities, the way out, the phone) */}
              <FlightHud
                hudRef={hud}
                crosshair={<>
                  <Reticle className="universe-foot-reticle" state={onFoot ? reticle : null} />
                  <span className="universe-flight-path"><i /><b>Brake</b></span>
                </>}
                stickRef={stick}
                className="universe-cluster"
                quiet={quiet}
                foot={onFoot}
                vitalsIcon={<RiShieldLine aria-hidden="true" />}
                armsKeys
                radarTools={record && !charting && !frozen && !hangar && (
                  <SurveyRadar pulse={scanPulse} cooling={scannerCooling} onScan={() => view.current?.scan?.()} onCourse={(id) => view.current?.travel?.(id)} onDismiss={() => setScanPulse(null)} />
                )}
                // (a touch screen's powers and abilities are round buttons in the thumbs' grid)
                powers={!onFoot && !touch && <PowerBar ship={ship} reduced={reduced} barRef={powers} onPress={(slot) => view.current?.power?.(slot)} placement="cluster" picks={powerPicks} carry={skillFx?.carry} planet />}
                // (on foot: your crew member's two abilities, G and V; the scene writes their names and cooldowns)
                row={onFoot && !inStation && !touch && <Abilities slots={FOOT_ABILITIES} />}
                overlay={
                  <div ref={siegeEl} className="universe-siege" role="status">
                    <b>The Citadel</b>
                    <span className="universe-siege-state" />
                  </div>
                }
                after={
                  <>
                    {capital && !onFoot && !frozen && !charting && !hangar && (
                      <CapitalPrompt pad={pad} name={capital.name} choose={(mode) => view.current?.landCapital?.(capital.id, mode)} />
                    )}
                    <p
                      hidden={Boolean(capital)}
                      ref={prompt}
                      className="universe-prompt"
                      aria-live="polite"
                      onClick={(e) => {
                        // (a touch screen has no E: there the line of a thing or a planet near enough does what E does, thumbs.css lets a finger at it;
                        // nor an L, a ship with decks' way below: aboard/)
                        const key = e.currentTarget.dataset.key;
                        if (key !== 'E' && key !== 'L') return;
                        window.dispatchEvent(new KeyboardEvent('keydown', { key: key.toLowerCase() }));
                        window.dispatchEvent(new KeyboardEvent('keyup', { key: key.toLowerCase() }));
                      }}
                    />
                    {/* (hidden until the crew are down on a planet with a world: the scene says when, and what it's called) */}
                    <button ref={enterBtn} type="button" className="universe-wayin" hidden onClick={() => view.current?.enter?.()}>
                      <span className="universe-wayin-label" />
                      <kbd className="hud-cap map-key universe-wayin-key" aria-hidden="true">
                        Enter
                      </kbd>
                    </button>
                  </>
                }
                jump={jump}
                // (in the Curve: the way back to the universe, its portal home; U, or this mark)
                home={homeBy ? { name: WAY_HOME.name, label: WAY_HOME.label, accent: '#ffd27a', onPress: () => view.current?.travel?.(view.current.wayHome?.()) } : null}
                controls={touch ? buttons : null}
                onThumbsFit={refit}
                thumbs={
                  <>
                    {!onFoot && touch && <PowerBar ship={ship} reduced={reduced} barRef={powers} onPress={(slot) => view.current?.power?.(slot)} picks={powerPicks} carry={skillFx?.carry} planet />}
                    {!onFoot && touch && <div ref={aids} className="universe-aids" hidden />}
                    {/* (on foot, the look pad: the thumb turns you as the mouse does, lib/footCamera.js) */}
                    {onFoot && touch && <LookPad className="universe-lookpad" onLook={(dx, dy) => view.current?.padLook?.(dx, dy)} />}
                    {onFoot && !inStation && touch && <Abilities slots={FOOT_ABILITIES} rootRef={abilitiesEl} onPress={(slot, down) => view.current?.ability?.(slot, down)} />}
                    {onFoot && (
                      <button type="button" className="universe-out" onPointerDown={(e) => (e.preventDefault(), view.current?.out?.())} onContextMenu={(e) => e.preventDefault()}>
                        Board
                      </button>
                    )}
                    {!onFoot && !landable && phoneNear && (
                      <button type="button" className="universe-out" onClick={() => events.current?.({ type: 'phone', what: 'open' })}>
                        Phone
                      </button>
                    )}
                  </>
                }
              />
              {/* on a crewmate's guns: the gunner's own first-person HUD, and the pilot's line about theirs (the scene writes it: ride/) */}
              {!onFoot && <GunnerHud hudRef={gunner} />}
              {/* the hold: how full, the last thing taken aboard, a word near full (the scene writes it: cargo/) */}
              {!onFoot && (
                <div ref={cargoEl} className="universe-cargo hud-glass" data-quiet={quiet || undefined} hidden>
                  <span className="universe-cargo-head">
                    <span className="hud-label">{CARGO.label}</span>
                    <b className="universe-cargo-count" />
                  </span>
                  <span className="hud-bar universe-cargo-bar" role="meter" aria-label={CARGO.label} aria-valuemin={0} aria-valuenow={0} aria-valuemax={1}>
                    <span />
                  </span>
                  <span className="universe-cargo-line" aria-live="polite" />
                  {/* (jettison in flight: the cheapest lot no contract wants, spilt behind the ship) */}
                  <button type="button" className="universe-cargo-dump" onClick={() => view.current?.jettison?.()} aria-keyshortcuts="K">
                    <kbd className="hud-cap map-key universe-cargo-key" aria-hidden="true">
                      K
                    </kbd>
                    {CARGO.dump}
                  </button>
                </div>
              )}
              {/* the planet power's attack sight: B (or its tile) opens it, B again or Fire uses it (the scene writes it: cataclysm/sight.js) */}
              {!onFoot && <AttackSight ship={ship} reduced={reduced} rootRef={sightEl} onFire={() => view.current?.power?.('planet')} onCancel={() => view.current?.closeSight?.()} />}
              {arrive && !quiet && (
                <div className="universe-arrive" key={arrive.at} role="status">
                  <p className="universe-arrive-title">{arrive.title}</p>
                  {arrive.sub && <p className="universe-arrive-sub">{arrive.sub}</p>}
                </div>
              )}
              {onFoot && looking?.mode === 'lock' && !looking.locked && !stall && <Prompt k="" verb={LOOK_PROMPT} className="universe-look" onClick={() => view.current?.lookLock?.()} />}
              {onFoot && footHint && <FootHint inStation={inStation} pad={pad} aboard={aboard} back={aboardBack} />}
              {homeWay && !onFoot && (
                <Suspense fallback={null}>
                  <HomeWay way={homeWay.way} name={homeWay.name} colour={homeWay.colour} hands={pad ? 'pad' : touch ? 'touch' : 'keys'} onPick={(w) => view.current?.homeWay?.(w)} />
                </Suspense>
              )}
              {homeBay && !homeWay && !onFoot && (
                <Suspense fallback={null}>
                  <BayFilm stage={homeBay.stage} air={homeBay.air} alarm={homeBay.alarm} name={homeBay.name} colour={homeBay.colour} landing={homeBay.landing} />
                </Suspense>
              )}
              {homeIn && inStation && !homeCard && !homeHeld && !homeIn.stepping && (
                // (one act, one name, its key first: “R Open the page”, as it is wherever it is offered; the station is
                // where you stand, so not named again: the journey's J2 and J10, 7800143205 on #3001)
                <button type="button" className="universe-wayin home-wayin" style={{ '--look': homeIn.colour }} aria-keyshortcuts="R" aria-label={HOME_WORDS.open(byId(homeIn.id)?.label ?? '')} onClick={() => view.current?.homePage?.()}>
                  <kbd className="hud-cap map-key universe-wayin-key" aria-hidden="true">
                    R
                  </kbd>
                  <span className="universe-wayin-label">{STATION_ACTS.page}</span>
                </button>
              )}
              {homeIn && inStation && (
                <Suspense fallback={null}>
                  <HomeDo station={homeIn} card={homeCard} used={homeUse} todo={homeTodo} hands={pad ? 'pad' : touch ? 'touch' : 'keys'} quiet={Boolean(homeCard) || Boolean(homeIn.stepping)} onHold={setHomeHeld} onEarn={(n) => events.current?.({ type: 'earn', what: 'homeDone', n })} />
                </Suspense>
              )}
              {homeSay && inStation && !homeCard && (
                <Suspense fallback={null}>
                  <HomeSay say={homeSay} onDone={closeHomeSay} />
                </Suspense>
              )}
              {homeCard && inStation && (
                <Suspense fallback={null}>
                  <HomeCard
                    card={homeCard}
                    hands={pad ? 'pad' : touch ? 'touch' : 'keys'}
                    onClose={closeHomeCard}
                    onScreen={() => {
                      setHomeCard(null);
                      // (the walk let go first: the scene frozen under the card can't start one)
                      setTimeout(() => view.current?.homePage?.(), 0);
                    }}
                    onPage={(href) => {
                      setHomeCard(null);
                      navigate(href, { state: { from: 'universe' } });
                    }}
                  />
                </Suspense>
              )}
              {ship === 'destroyer' && on && !frozen && !hangar && !charting && !shipLift && !aboard && !holoOpen && !onFoot && !inStation && (
                <Suspense fallback={null}>
                  <DestroyerFlightBar
                    escortActive={tactical?.escortActive ?? 0}
                    escortLastAt={tactical?.escortLastAt ?? -Infinity}
                    now={tactical?.now ?? 0}
                    wingOrder={tactical?.wingOrder ?? null}
                    lockName={tactical?.lockName ?? null}
                    lockSub={Boolean(tactical?.lockSub)}
                    hasSubtargets={Boolean(tactical?.hasSubtargets)}
                    onStation={(st) => {
                      setHoloOpen(false);
                      view.current?.goStation?.(st);
                    }}
                    onLaunchShip={(craftKind) => {
                      setHoloOpen(false);
                      setShipLift(null);
                      view.current?.launchFromBay?.(craftKind);
                    }}
                    onLaunchEscort={(wingId) => view.current?.launchEscort?.(wingId)}
                    onWingOrder={() => view.current?.wingOrder?.()}
                    onSubtarget={(dir) => view.current?.cycleSubtarget?.(dir)}
                  />
                </Suspense>
              )}
              {ship && on && !frozen && !hangar && !charting && !shipLift && (aboard || holoOpen || Boolean(flagship)) && (
                <Suspense fallback={null}>
                  <ShipSwitchBar
                    kind={ship}
                    aboard={aboard}
                    aboardRoom={aboardRoom}
                    shipLift={shipLift}
                    holoOpen={holoOpen}
                    flagship={flagship}
                    tactical={tactical?.tactical ?? null}
                    escortActive={tactical?.escortActive ?? 0}
                    escortLastAt={tactical?.escortLastAt ?? -Infinity}
                    now={tactical?.now ?? 0}
                    onStation={(st) => {
                      setHoloOpen(false);
                      view.current?.goStation?.(st);
                    }}
                    onSwitchShip={(nextId) => {
                      setHoloOpen(false);
                      setShipLift(null);
                      onShip?.(nextId);
                    }}
                    onLaunchShip={(craftKind) => {
                      setHoloOpen(false);
                      setShipLift(null);
                      view.current?.launchFromBay?.(craftKind);
                    }}
                    onLaunchEscort={(wingId) => view.current?.launchEscort?.(wingId)}
                    onReturnFlagship={(opts) => view.current?.returnToFlagship?.(opts)}
                    onCloseHolo={() => setHoloOpen(false)}
                    onFullBridge={(to) => {
                      pageAhead(to);
                      setHoloOpen(false);
                      setShipLift(null);
                      navigate(to, { state: { from: 'universe' } });
                    }}
                  />
                </Suspense>
              )}
              {shipLift && (
                <Suspense fallback={null}>
                  <ShipLift
                    start={shipLift}
                    onLeave={() => setShipLift(null)}
                    onCommandDeck={() => {
                      setShipLift(null);
                      setTimeout(() => view.current?.goStation?.({ id: 'deck', label: 'Command deck', mode: 'decks', room: 'lift' }), 0);
                    }}
                    onLaunchShip={(craftKind) => { setShipLift(null); view.current?.launchFromBay?.(craftKind); }}
                    onLaunchEscort={(wingId) => view.current?.launchEscort?.(wingId)}
                  />
                </Suspense>
              )}
              {stall && inStation && (
                <Suspense fallback={null}>
                  <StallDialog stall={stall} crew={ship} hands={pad ? 'pad' : touch ? 'touch' : 'keys'} onClose={closeStall} onTrade={haulTrade} />
                </Suspense>
              )}
            </>
          )}
          {quiet && on && (
            <UniverseCalm
              ship={ship} skin={skin} reading={whereNow.reading} promptRef={prompt} cargoRef={cargoEl}
              arrive={arrive} arrival={arrival} earnNotes={earnNotes ?? undefined} yardNote={yardNote}
              pocket={pocket} pocketName={pocketName} touring={touring} onStopTour={onStopTour}
              capital={Boolean(capital)} onFoot={onFoot} touch={touch} pad={pad}
              onJettison={() => view.current?.jettison?.()}
            />
          )}
        </>
      ) : (
        <div className="universe-flat">
          <FlatMap selected={selected} onSelect={onSelect} shared={!pocket} />
        </div>
      )}
    </WorldHost>
  );
}
