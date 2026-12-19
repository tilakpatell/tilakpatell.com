import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { preload } from 'react-dom';
import { arrivalArt } from '../components/rickmorty/shared/arrivalArt';
import { awayCovered, onAwayCover } from '../lib/arrival';
import { local, useDocumentTitle, useMediaQuery, useReducedMotion } from '../lib/hooks';
import { WorldHost, useWorld } from '../runtime';
import { WorldMenu, useWorldMenu } from '../components/universe/shared/menu';
import curveModule from '../components/curve/module';
import CurveHud from '../components/curve/CurveHud';
import { PLACES, startOf } from '../components/curve/places';
import { markCurveReady } from '../components/curve/ready';
import { portalVoice } from '../components/curve/heard';
import { sayVoiced, stopVoiced } from '../lib/voiced';
import { CROSS_JOIN } from '../components/hyperspace3d/crossing';
import { canRide, warmCrossing } from '../components/hyperspace3d/load';
import { jumpHides, onJumpCover, setHeldProgress } from '../components/hyperspace3d/timeline';
import { jumpOut } from '../components/jumps/jumpOut';
import { jumpEvent } from '../components/jumps/styles';
import { useControls } from '../components/universe/useControls';
import { useWallet, useWalletValue } from '../components/universe/shared/wallet';
import { tiersOf } from '../components/universe/shared/fit';
import { ShipBrief, crewById } from '../components/universe/shared/loading';
import { SHIP_KEY } from '../components/universe/crews';
import { RICKS, shipOf } from '../components/curve/ship';
import { use3D } from '../lib/gpu';
import { wayOut } from '../components/worlds/worlds';
import LoadingVeil from '../components/worlds/LoadingVeil';
import { usePrepareWait } from '../components/worlds/usePrepareWait';
import WorldFallback from '../components/worlds/WorldFallback';
import { flightStages } from '../components/worlds/loadingSteps';
import '../components/curve/curve.css';
// (Rick and Morty's skin, which the page puts on <html>: its colours and its frames, for a visit
// straight to /curve as for one from the map, whose HudShift.jsx brings them)
import '../components/universe/skins.css';
import '../components/universe/frames.css';

// The Central Finite Curve (/curve), a universe of its own (components/curve):
// the world module on the runtime, and over it the HUD (CurveHud.jsx). The
// address may name where it opens (?at=<a place's id>: the gun's world, from
// the map); anything else opens beside the Citadel. What the scene says comes
// in as events: a place near enough to land on, a line, a portal, the goo
// flown into (the page's green flash), and the way out (`leave`: a place's
// page, or the map), which the page takes. Its first frame tells the portal
// ride in (curve/ready.js) that the far mouth can open onto it. The scene
// flies the cruiser as the universe map does, so it's handed what the map
// is: the visitor's flight settings and the crew's tiers for the cruiser.
//
// Home, through Rick's portal, is a crossing of its own (hyperspace3d/
// crossing.js's 'rifthome'): the goo gulps the ship and the camera after it,
// out through the Curve's wall of realities thinning into the plain black,
// Rick's saucers coming the other way, and splat through his portal on the
// map, held inside till the map has come up under it (pages/Universe.jsx lets
// it go). Where it can't play, the green flash and straight to the map, as before.
//
// While it loads it wears the map's loading screen (worlds/LoadingVeil.jsx,
// as the universe map's and the galaxy's): the wait's stages and the
// cruiser's brief beside them, up till the cruiser's own model is in and
// everything is on the graphics chip (the scene's prepare). Not under a
// portal: come in through one (the cockpit's flume, lib/arrival.js's away
// cover, or the crossing from the map, a jump's dark), the portal is the
// loading, and the card stays down under it, so it never fades out over the
// Curve as the portal opens; it comes up only if the portal lets go first.
const FLASH_MS = 700;
const HOME_HOLD = 20000; // ms at most the crossing home waits for the map (the map's own CURVE_HOLD, the other way)
// (whether a portal covers the page now, and hearing it change)
const covering = () => jumpHides() || awayCovered();
const onCovering = (fn) => {
  const offJump = onJumpCover(fn);
  const offAway = onAwayCover(fn);
  return () => {
    offJump();
    offAway();
  };
};
// the brief's keys after the throttle and the stick, and its words for the thumbs
// (Rick's gun is the cruiser's alone: any other ship jumps by its own drive, curve/scene.js's GUN)
const BRIEF_KEYS = {
  gun: [
    [['J'], 'Portal to a world'],
    [['U'], 'Portal home'],
    [['E'], 'Land'],
  ],
  drive: [
    [['J'], 'Jump to a world'],
    [['U'], 'Jump home'],
    [['E'], 'Land'],
  ],
};
const BRIEF_TOUCH = { gun: 'Steer with the stick, hold Go · Portal to… opens Rick’s gun', drive: 'Steer with the stick, hold Go · Jump to… picks a world' };

export default function Curve() {
  useDocumentTitle('The Central Finite Curve');
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const at = useMemo(() => startOf(new URLSearchParams(search).get('at')).id, [search]);
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)');
  const reduced = useReducedMotion();
  const three = use3D();
  const [attempt, setAttempt] = useState(0);
  // (where it opens, the motion, and the visitor's own ship, as they were: the scene's made once; curve/ship.js)
  const [first] = useState(() => ({ at, reduced, ship: shipOf(local.get(SHIP_KEY)) }));
  const ship = first.ship;
  const crew = crewById(ship);
  const gun = ship === RICKS; // (J and U open Rick's portal; any other ship jumps by its own drive)
  const way = gun ? 'gun' : 'drive';
  const [near, setNear] = useState(null);
  useEffect(() => {
    if (!near) return;
    const art = arrivalArt(near.id, ship);
    const compact = window.matchMedia('(max-width: 900px)').matches;
    preload(compact && art.small ? art.small : art.landscape, { as: 'image' });
    preload(art.ship, { as: 'image' });
  }, [near, ship]);
  const [toast, setToast] = useState(null);
  const [picking, setPicking] = useState(false);
  const padState = useRef({ blocked: false, menu: false });
  const padAction = useRef(null);
  const [flash, setFlash] = useState(0);
  const [here, setHere] = useState(at);
  // the flight settings (the map's, kept on this device) and the crew's tiers for their ship, Mk I to V, as
  // the wallet owns them (UniverseMap.jsx's way: Mk I till it's loaded, and only what's owned re-rendering this)
  const [controls] = useControls();
  const { economy } = useWallet({ ask: false });
  const ownedAt = useWalletValue((w) => w.economy?.ownedAt ?? -1, { ask: false });
  const tiers = useMemo(() => (ownedAt >= 0 && economy ? tiersOf(economy.owns, ship) : null), [economy, ownedAt, ship]);
  const props = useMemo(() => ({ ...first, controls, tiers, padState }), [first, controls, tiers]);
  const homeTrip = useRef(null); // (the crossing home, once it's begun: the page goes at its peak)

  // what a portal sounds like here: the gun and the portal opening, its hum while it holds, its snap as it
  // shuts, the rush of going through (curve/heard.js; the hum stops with the page)
  const heard = useRef(null);
  const portalHeard = useCallback((what) => (heard.current ??= portalVoice()).hear(what), []);
  useEffect(() => () => {
    heard.current?.hear(null);
    stopVoiced();
  }, []);

  const onEvent = useCallback(
    (e) => {
      if (e.type === 'pad') padAction.current?.(e.action);
      else if (e.type === 'ready') markCurveReady(true);
      else if (e.type === 'near') setNear(e.id ? { id: e.id, label: e.label } : null);
      else if (e.type === 'line') {
        setToast({ key: Date.now() + Math.random(), text: `${e.who === 'rick' ? 'Rick' : 'Morty'}: ${e.text}` });
        sayVoiced(e.who, e.text);
      }
      else if (e.type === 'portal') portalHeard(e.open);
      else if (e.type === 'cross' && e.home && canRide() && !homeTrip.current) {
        portalHeard('through');
        homeTrip.current = jumpOut({ style: 'hyper', to: e.home, navigate, delay: 1250, ride: { look: 'rifthome' }, from: CROSS_JOIN, quiet: true, hold: true, holdMost: HOME_HOLD });
      } else if (e.type === 'cross') {
        portalHeard('through');
        setFlash(Date.now());
      } else if (e.type === 'drive' && e.home && !homeTrip.current) {
        // home by the ship's own drive: its jump, the page going at its flash, held till the map has drawn
        homeTrip.current = jumpOut({ style: crew?.jump, to: e.home, navigate, delay: 1250, hold: true, holdMost: HOME_HOLD });
      } else if (e.type === 'drive' && !e.home) window.dispatchEvent(jumpEvent(crew?.jump, { onPeak: e.arrive })); // (out at its flash)
      else if (e.type === 'arrived') setHere(e.id);
      else if (e.type === 'leave' && !homeTrip.current) navigate(e.to, e.approach ? { state: { from: 'curve', approach: e.approach, ship } } : undefined);
    },
    [navigate, portalHeard, ship, crew],
  );
  // (the ships that come out of the portal home, once the Curve has had its moment)
  useEffect(() => {
    const t = setTimeout(() => warmCrossing('rifthome'), 6000);
    return () => clearTimeout(t);
  }, []);
  // (gone before its peak, nothing more of it)
  useEffect(() => () => homeTrip.current?.cancel(), []);
  const { host, status, progress, rt, meant } = useWorld(curveModule, { props, onEvent, attempt });
  const on = status === 'on';
  const waiting = meant ? !on : Boolean(three.held);
  const covered = useSyncExternalStore(onCovering, covering, covering);
  const patience = usePrepareWait(curveModule, progress, meant && !on);
  const scene = useCallback(() => (rt?.current?.module === curveModule ? rt.current.world.scene : null), [rt]);

  // (the portal ride into the Curve holds until it's drawn: curve/ready.js; gone with the page,
  // and released at once if 3D is held, off or failed so the portal opens onto the card)
  useEffect(() => {
    if (!meant) markCurveReady(true);
  }, [meant]);
  useEffect(() => () => markCurveReady(false), []);
  // (and how far the Curve has got, for the held ride's thin line, as the galaxy hands on its own:
  // a load past 4 s reads as one that's moving, not the vortex alone; hyperspace3d/timeline.js)
  useEffect(() => {
    setHeldProgress(status === 'on' ? 1 : progress.value);
  }, [status, progress.value]);
  useEffect(() => () => setHeldProgress(null), []);

  // the HUD wears Rick and Morty's skin (the map's, universe/skins.css), as the Curve's pocket did:
  // their world's, which is the cruiser's (hudSkin.js's WORLD_SKIN; Curve.skin.test.js holds it so)
  useEffect(() => {
    const root = document.documentElement;
    const was = root.dataset.hudSkin;
    root.dataset.hudSkin = 'cruiser';
    return () => {
      if (was === undefined) delete root.dataset.hudSkin;
      else root.dataset.hudSkin = was;
    };
  }, []);

  // the flash goes as the ship comes out the other side
  useEffect(() => {
    if (!flash) return undefined;
    const t = setTimeout(() => setFlash(0), reduced ? 120 : FLASH_MS);
    return () => clearTimeout(t);
  }, [flash, reduced]);

  const menu = useWorldMenu({ enabled: status === 'on' });
  const jump = useCallback(
    (id) => {
      setPicking(false);
      scene()?.jump(id);
    },
    [scene],
  );
  const home = useCallback(() => {
    setPicking(false);
    scene()?.home();
  }, [scene]);
  const land = useCallback(() => scene()?.land(), [scene]);
  // (where the ship is, for the console's chart while it's open: the scene's where())
  const where = useCallback(() => scene()?.where() ?? null, [scene]);
  padState.current = { blocked: menu.open || picking, menu: menu.open && !picking };
  padAction.current = (action) => {
    if (status !== 'on') return;
    if (action === 'menu') {
      if (menu.open) menu.closeMenu();
      else if (!picking) menu.openMenu();
    } else if (!menu.open && !picking) {
      if (action === 'picker') setPicking(true);
      else if (action === 'home') home();
      else if (action === 'land' && near) land();
    }
  };

  // J the places, U home, E land; Esc shuts the list first, then the menu
  const keys = useRef(null);
  keys.current = (e) => {
    if (e.repeat || e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
    const k = e.key?.toLowerCase();
    if (k === 'escape') {
      if (picking) setPicking(false);
      else menu.escape(e);
      return;
    }
    if (menu.open || status !== 'on') return;
    if (k === 'j') setPicking((p) => !p);
    else if (!picking && k === 'u') home();
    else if (!picking && k === 'e' && near) land();
  };
  useEffect(() => {
    const on = (e) => keys.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  return (
    <div className="pt-[var(--nav-h)]">
      <WorldHost world={{ host }} className="curve-stage">
        <LoadingVeil className="universe-loading" shown={waiting && !covered} progress={on ? 1 : progress.value} step={progress.step} waiting={patience.waiting} title="Through the portal, into the Curve" stages={flightStages('The Curve')} brief={crew ? <ShipBrief ship={ship} flier={crew} keys={BRIEF_KEYS[way]} touch={BRIEF_TOUCH[way]} /> : null} />
        {!meant && !three.held && <WorldFallback name="The Central Finite Curve" status={status} three={three} way={wayOut(pathname)} onRetry={() => setAttempt((a) => a + 1)} />}
        <div className="curve-flash" aria-hidden="true" data-on={flash ? '' : undefined} />
        {(meant || three.held) && (
          <CurveHud
            gun={gun}
            touch={touch}
            near={near}
            toast={toast}
            picking={picking}
            places={PLACES}
            here={here}
            where={where}
            onPick={() => setPicking((p) => !p)}
            onJump={jump}
            onHome={home}
            onLand={land}
            onStick={(x, y) => scene()?.stick(x, y)}
            onPress={(key, on) => scene()?.press(key, on)}
          />
        )}
      </WorldHost>
      <WorldMenu menu={menu} title="The Central Finite Curve" sub="Rick’s dimension" ways={[{ label: gun ? 'Portal home' : 'Jump home', note: 'Out by Rick and Morty’s world on the map', run: home }]} />
    </div>
  );
}
