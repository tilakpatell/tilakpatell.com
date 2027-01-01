import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useDocumentTitle, useMediaQuery, useReducedMotion } from '../lib/hooks';
import { PLANETS, flightRoute } from '../components/expanse/flight/planets';
import { capitalOf } from '../lib/land/flight/entry';
import { LEAVE_FADE } from '../components/expanse/flight/landing';
import { universePathFor } from '../lib/view';
import { WorldHost, runtime, useWorld } from '../runtime';
import { letGo } from '../runtime/look';
import { useInWorld, useOnline } from '../components/universe/online/useOnline';
import { useGroundHarvest } from '../components/universe/places/useGroundHarvest';
import { isMate } from '../components/universe/online/mates';
import { WorldMenu, useWorldMenu } from '../components/universe/shared/menu';
import { wayOut } from '../components/worlds/worlds';
import LoadingVeil from '../components/worlds/LoadingVeil';
import Wisps from '../components/jumps/Wisps';
import FlightHud from '../components/expanse/flight/FlightHud';
import { CONTROLS_WORDS, firstFlight } from '../components/expanse/flight/controlsOnce';
import flightModule from '../components/expanse/flight/module';
import { flightPadUi } from '../components/expanse/flight/padGate';
import { holdsStill } from '../components/expanse/flight/still';
import { createAscent } from '../components/expanse/flight/ascent';
import NotFound from '../components/NotFoundView';
import '../components/expanse/flight/flight.css';

// The planets to fly to from the Menu: a spread of the fifty (expanse/flight/planets.js's PLANETS), one of each kind of ground
const NEXT_IDS = ['hoth', 'tatooine', 'endor', 'coruscant', 'bespin', 'mustafar', 'middle-earth', 'dot-matrix', 'gazorpazorp', 'cybertron'];
const NEXT = NEXT_IDS.map((id) => PLANETS.find((p) => p.id === id));

// A planet from low over its ground (/fly/hoth): the ship over an endless,
// streamed land, Echo Base flat among Hoth's ridges; /fly alone is Hoth.
// An unknown planet is the site's 404.
//
// A link may name a spot (?at=<lat>,<lon>,<bearing>): the flight starts low
// over it, on the chart of its cell, in that chart's room. The universe sends
// one when you dive into a planet, with the planet's row and the colour of the
// cloud you dove through in the history's state (never stored): the row so no
// sector is made to find it, and the cloud so the page comes in under it.
// It may ask for the way in flown (`arrival`, 'smooth' or 'crash'): the
// flight readies it under that cover, and the ship comes out of the cloud.
// The universe makes this world behind its dive where it can (the one-shot
// way down: universe/landing/descent.js), and the page then adopts a world
// already drawing: no cover, nothing waited for. Where it couldn't (a touch
// screen, less motion, a handover that failed), the world is made here under
// the cloud, which goes on falling by; no loading card stands over a way down,
// only a line once the wait has been a long one.
//
// On a generated planet the ship lands, you get out and walk, and take off
// again: the module tells the page what the HUD offers ('landing') and when
// the ship has left the air ('leave'). It climbs on while the map is made
// behind it, over that planet's air, and the page hands the canvas over to
// it: one flight up, the ship drawn all the way (expanse/flight/ascent.js).
// Where it can't be (a touch screen, less motion, a handover that fails),
// the cover comes up, in the cloud's colour or the sky's, and the page goes
// back to that planet's orbit in the universe (lib/view.js's universePathFor).
export default function Fly() {
  const { planet } = useParams();
  // (the router's location, never the window's: under the HashRouter the window's search is empty)
  const { search, state } = useLocation();
  const row = state?.row ?? null;
  // (/fly alone is Hoth: where the tours and the map send you)
  const route = useMemo(() => flightRoute(planet, { search, state: { row } }), [planet, search, row]);
  if (!route) return <NotFound />;
  // (a colour, or none: a state edited by hand is no style)
  const cover = typeof state?.cover === 'string' && COLOUR.test(state.cover) ? state.cover : null;
  // the way in flown that the dive asked for (none: the old start); in development a check may ask by
  // the address (?arrival=crash), as if dived into from the universe
  const asked = import.meta.env.DEV ? new URLSearchParams(search).get('arrival') : null;
  const arrival = ARRIVALS.includes(state?.arrival) ? state.arrival : ARRIVALS.includes(asked) ? asked : null;
  const from = state?.from === 'universe' || (arrival && !state?.arrival) ? 'universe' : null;
  // (a new planet, or a new spot on one, is a new world: the key builds it again)
  const capital = capitalOf(state);
  return <Flight key={`${route.spec.id}${search}:${capital ?? ''}`} capital={capital} spec={route.spec} landing={route.landing} from={from} cover={cover} row={row} arrival={arrival} />;
}

const COLOUR = /^#[0-9a-f]{6}$/i;
const ARRIVALS = ['smooth', 'crash'];

// `spec` is the one the page flies and shows (charted where it lands: the
// map's places are where the ground's are), `landing` where it starts, `from`
// where it was entered from and `cover` the colour it comes in under; `row`, a generated planet's
// (from the universe), what a walk on it harvests (useGroundHarvest: the one market); `arrival`,
// 'smooth' or 'crash', the way in flown (expanse/flight/arrive/), or null
function Flight({ spec, landing, from, cover, row = null, arrival = null, capital = null }) {
  useDocumentTitle(`${spec.name} · Planet flight`);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)');
  const [toast, setToast] = useState(null);
  const [contact, setContact] = useState(null);
  const numbers = useRef({});
  const reduced = useReducedMotion();
  const [props] = useState(() => ({ spec, landing, from, arrival, reduced, cover, capital }));
  // (the cover comes up as you leave, then the page goes, LEAVE_FADE seconds on: at once with
  // motion calmed, on the site or the system, as the universe's landing reads it)
  const [leaving, setLeaving] = useState(false);
  // what the landing offers the HUD (module.js's 'landing'), set only when it changes
  const [offer, setOffer] = useState(null);
  const [mapOpen, setMapOpen] = useState(false);
  const padUi = useRef(null);
  // walking a generated planet: H harvests it into the hold, said as a toast
  const ground = useGroundHarvest(row);
  const reaping = offer?.phase === 'walk' && ground.can;
  // (shown by the portal gun's beam, where whoever's out carries one: the flight's own, module.js's harvest)
  const beam = useRef(null);
  const reap = useCallback(() => {
    const said = ground.reap();
    if (said) {
      beam.current?.();
      setToast({ key: Date.now(), text: said });
    }
  }, [ground]);
  const padHarvest = useRef(null);
  padHarvest.current = reaping ? reap : null;
  useEffect(() => {
    if (!reaping) return undefined;
    const onKey = (e) => {
      if (e.repeat || e.key?.toLowerCase() !== 'h' || e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
      e.preventDefault();
      reap();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reaping, reap]);

  const onEvent = useCallback((e) => {
    if (e.type === 'pad-menu' || e.type === 'pad-map') padUi.current?.(e.type);
    else if (e.type === 'pad-harvest') padHarvest.current?.();
    else if (e.type === 'contact-hint') setContact(e.text);
    else if (e.type === 'contact-response') setToast({ key: Date.now(), text: e.text });
    else if (e.type === 'hud') {
      const n = numbers.current;
      if (n.speed) n.speed.textContent = String(Math.round(e.speed));
      if (n.alt) n.alt.textContent = String(Math.max(0, Math.round(e.alt)));
    } else if (e.type === 'toast') setToast({ key: Date.now(), text: e.text, bad: true });
    // (the shared world's prompt: a render only when what it says changes)
    else if (e.type === 'shared') setShared((was) => (was && was.build === e.build && was.unbuild === e.unbuild && was.others === e.others && was.allies === e.allies ? was : e));
    else if (e.type === 'landing') setOffer((was) => (was && JSON.stringify(was) === JSON.stringify(e) ? was : e));
    else if (e.type === 'leave') ascent.current?.start();
  }, []);
  const [attempt, setAttempt] = useState(0);
  const { host, status, meant, rt, progress } = useWorld(flightModule, { props, onEvent, attempt });
  // the way up: the map made behind the climb and handed the canvas (ascent.js), or the cover and the route
  const [rising, setRising] = useState(false);
  const ascentWith = useRef(null);
  ascentWith.current = { navigate, pathname, reduced, touch };
  const ascent = useRef(null);
  // (made in the effect, so React's second run of it in development makes a fresh one, not one stopped)
  useEffect(() => {
    const a = createAscent({
      runtime,
      host: () => host.current,
      world: () => {
        setRising(true);
        const { pathname: at, reduced: still } = ascentWith.current;
        return import('../components/universe/shared/mapWorld').then((m) => m.mapWorld(universePathFor(at), { reduced: still }));
      },
      reduced: () => ascentWith.current.reduced,
      can: () => !ascentWith.current.touch,
      go: () => ascentWith.current.navigate(universePathFor(ascentWith.current.pathname), { state: { from: 'fly' } }),
      fallback: () => setLeaving(true),
    });
    ascent.current = a;
    return () => {
      a.stop();
      if (ascent.current === a) ascent.current = null;
    };
  }, [host]);
  // the controls, said once: the first time this visitor has the stick, a toast names the keys (or the
  // thumbs) and where the rest are, the Menu's Controls and ? (expanse/flight/controlsOnce.js)
  const flying = status === 'on' && (offer ? offer.phase === 'fly' : !arrival);
  useEffect(() => {
    if (!flying) return;
    let store = null;
    try {
      store = window.localStorage;
    } catch {
      store = null;
    }
    if (firstFlight(store)) setToast({ key: Date.now(), text: touch ? CONTROLS_WORDS.touch : CONTROLS_WORDS.keys });
  }, [flying, touch]);
  const api = useCallback(() => (rt?.current?.module === flightModule ? rt.current.world : null), [rt]);
  beam.current = () => api()?.landing?.harvest?.();
  const [shared, setShared] = useState(null);
  // the other pilots, while you're online (the site's switch and callsign, as the towns'); the roster's blocks aren't shown
  const online = useOnline();
  useInWorld(); // (the other pilots are ships over the planet: no page pointers over the canvas)
  const callsign = online?.on ? (online.name ?? null) : null;
  const blocked = useRef(null);
  blocked.current = (id) => online?.client?.peers?.get(id)?.blocked === true || Boolean(online?.isBlocked?.(id));
  // (and your allies and party mates, as the site's link has them now: an
  // alliance made or a party joined in flight shows at once)
  const allied = useRef(null);
  allied.current = (id) => isMate(online?.client?.peers?.get(id));
  // (and what each has just said: the site's quick chat, over their wedge)
  const quipOf = useRef(null);
  quipOf.current = (id) => online?.client?.quip?.(id) ?? null;
  useEffect(() => {
    if (status === 'on')
      api()?.shared?.join(
        callsign,
        (id) => blocked.current(id),
        (id) => allied.current(id),
        (id) => quipOf.current(id),
      );
  }, [status, callsign, api]);
  const mapProps = useMemo(() => ({ spec, source: api, open: mapOpen, onOpenChange: setMapOpen }), [spec, api, mapOpen]);
  // the menu every world has (universe/shared/menu.js): your crew, your cargo, the ways on. Esc opens it, once
  // nothing else took it (the map's own Esc, on the window's capture, closes the map first; the HUD's Menu its own)
  const menu = useWorldMenu({ enabled: status === 'on' && !leaving && !rising, lockEscape: !mapOpen });
  useEffect(() => {
    if (mapOpen) letGo(document);
  }, [mapOpen]);
  padUi.current = (type) => {
    if (status !== 'on' || leaving || rising) return;
    const action = flightPadUi(type, { menu: menu.open, map: mapOpen, other: Boolean(document.querySelector('[aria-modal="true"], [data-pad-menu]')) });
    if (action === 'closeMenu') menu.closeMenu();
    else if (action === 'openMenu') menu.openMenu();
    else if (action === 'closeMap') setMapOpen(false);
    else if (action === 'openMap') setMapOpen(true);
  };
  useEffect(() => { api()?.setPadOverlay(menu.open || mapOpen); }, [api, status, menu.open, mapOpen]);
  // under the menu with nobody else over the planet, the flight holds still: one more frame, then none
  // until it shuts (expanse/flight/still.js). Online it flies on, and under its own map, which reads it live
  const still = status === 'on' && !leaving && holdsStill({ menu: menu.open, online: Boolean(callsign) });
  useEffect(() => { api()?.setStill?.(still); }, [api, status, still]);
  const toMenu = menu.escape;
  useEffect(() => {
    if (status !== 'on' || leaving || rising) return undefined;
    window.addEventListener('keydown', toMenu);
    return () => window.removeEventListener('keydown', toMenu);
  }, [status, leaving, rising, toMenu]);
  useEffect(() => {
    if (!leaving) return undefined;
    const go = setTimeout(() => navigate(universePathFor(pathname), { state: { from: 'fly' } }), reduced ? 0 : LEAVE_FADE * 1000);
    return () => clearTimeout(go);
  }, [leaving, reduced, navigate, pathname]);

  // in from the universe with the world still on its way: under the cloud dived through
  const down = from === 'universe' && meant && status !== 'on' && !rising; // (and never on the way up: the map is the world then)

  return (
    <div className="pt-[var(--nav-h)]">
      <WorldHost world={{ host }} className="fly-stage">
        {/* (in from the universe, the cloud you dove through until the world is on, and only while it's
            coming: one that failed, was lost or can't be drawn here leaves the page under it seen; up
            again as you leave) */}
        <div className="fly-cover" aria-hidden="true" style={{ background: cover ?? spec.palette.skyHigh ?? spec.palette.high }} data-on={down || leaving ? '' : undefined}>
          {down && !reduced && <Wisps />}
        </div>
        {/* (come down from the universe, no card stands over the cloud: where it is said for a screen reader
            from the start, and for the eye only once the wait has been a long one, flight.css's fly-down) */}
        {down && (
          <p className="fly-down" role="status">
            Coming down over {spec.name}{progress?.value > 0 ? ` · ${Math.floor(progress.value * 100)}%` : ''}
          </p>
        )}
        {/* (the veil every other way in waits under, while the world is on its way; the line alone where it is not coming) */}
        <LoadingVeil className="fly-veil" shown={meant && status !== 'on' && !down} progress={progress?.value} step={progress?.step} title={`Coming down over ${spec.name}`} />
        {status === 'failed' ? (
          <div className="fly-loading" role="alert">
            <p>Couldn’t load {spec.name}.</p>
            <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
            <button type="button" className="btn" onClick={() => navigate(universePathFor(pathname))}>Universe map</button>
          </div>
        ) : !meant && status !== 'on' && <p className="fly-loading">Coming down over {spec.name}…</p>}
        <FlightHud
          name={spec.name}
          seismic={Boolean(spec.round && spec.astra && !spec.soft)}
          way={wayOut(pathname)}
          planets={NEXT.filter((p) => p.id !== spec.id)}
          onPlanet={(id) => navigate(`/fly/${id}`)}
          toast={toast}
          contact={contact}
          numbers={numbers}
          touch={touch}
          onStick={(x, y) => rt?.input?.setStick(x, y)}
          onLook={(dx, dy) => api()?.look?.(dx, dy)}
          onThrottle={(v) => api()?.throttle?.(v)}
          shared={shared}
          onShared={(what) => {
            const w = api();
            if (w) w.shared[what](w.ship);
          }}
          online={online ? { on: Boolean(callsign), onJoin: () => online.goOnline(online.suggest()) } : null}
          map={mapProps}
          landing={offer}
          onLanding={(what) => api()?.landing?.[what]?.()}
          harvest={reaping ? { onClick: reap } : null}
          menu={menu}
        />
      </WorldHost>
      <WorldMenu menu={menu} title={spec.name} sub={offer?.phase === 'walk' ? 'On foot' : 'Planet flight'} chip={false} />
    </div>
  );
}
