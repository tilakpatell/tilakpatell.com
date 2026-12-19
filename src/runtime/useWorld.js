// A page puts a world module on the runtime: useWorld(module, { props,
// enabled, onEvent, attempt, rebuild, near, progress }) → { host, status, progress, on, meant, world, rt,
// hasDrawn, recovering } (`hasDrawn`: drawn once for this module and `rebuild`, so its loading screen never
// comes back, loadingShown; `recovering`: made again after a loss it can come back from, its last picture
// held over the box meanwhile and its own state handed back, recoveringNow and runtime.js's lost())
// (`progress: false` leaves the prepare's progress to the page's own
// usePrepareProgress, in the loading screen that shows it: it stays at 0 here)
// (`attempt` bumped mounts it again after a failure; `rebuild` is what the
// world is made for, and a change of it makes the world again: a mission
// the page changes to, say; `near`, a margin round the viewport ('0px',
// '100% 0px'), holds the world back until its box first comes within it,
// as lib/three/useScene's scenes were held, and it stays made after: a
// page whose world is below the fold downloads and builds nothing for it
// until it's scrolled to). `host` is
// the ref for the box (WorldHost renders it); the module is mounted while
// `enabled` and 3D is on (lib/gpu, which a phone's download gate holds);
// its size and whether it's on screen follow the box; `props` reach the
// world's update(); the mounted module's events reach `onEvent({ type,
// ...data })`, and the world hears it's being listened to (attached()).
// A module the page handed over to already (rt.handover before the route
// changed) is adopted, not made again: its canvas and the handover's cover
// move into this box before the first paint (rt.adopt). One a page made for
// another `rebuild` isn't (adoptable): a page mounting again for a new one
// would otherwise show the old world, unchanged until a reload. A device
// lost on WebGPU (the runtime's `recoverable`) mounts the page's world
// again, once, on the node renderer over WebGL 2 (recoverNow): before
// 2026-10-13 a hung chip left the page dead. The world goes
// (rt.unmount) a tick after the last page holding its module lets go, so
// a handover's page can leave first and React's second run of an effect
// in development keeps what the first one had. A module that says
// `park: true` (the universe map) is parked then, not let go (./park.js,
// rt.park): kept whole and still under the next page, and adopted by the
// page that shows it again, which so comes up drawing, with no loading page.
//
// One world a page, however many pictures it shows. A page with several 3D
// pictures in several boxes at once (Middle-earth: the map behind the page,
// a town's stage, the kitchen, the bridge, the Ring) mounts one module, in
// the box the size of the largest (the map's, fixed to the window), and
// its world draws each picture as a view of the one canvas (./views.js):
// the view on screen drawing the biggest buffer has the canvas, the others
// a copy of what was drawn for them. A second useWorld on the same page
// would take the runtime from the first (a mount lets go of the world that
// was up), and a second renderer is a second context: neither is how a
// page shows two pictures.
// (The universe map's shipyard showroom, a ship on a turntable over the
// map held still behind it, is such a picture: a view of the map's world,
// and of the galaxy's where the yard opens there, once the views are on
// main; until then it keeps its own renderer, drawn only while the yard is
// open. Lane FL2's universe map, 2026-10-15.)

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { use3D } from '../lib/gpu';
import { runtime } from './instance';
import { parks } from './park';

const useBeforePaint = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
const holders = new Map(); // module → how many mounted pages hold it
const hold = (module, by) => holders.set(module, Math.max(0, (holders.get(module) ?? 0) + by));
// what each world a page made or adopted was for (its `rebuild`); a world
// handed over by a page that's going has none, and is adopted whatever's asked
export const madeFor = new WeakMap();
// (`mine`: the world lost was this page's module, so a page opened while
// another's is lost does not mount twice: the review's minor 4)
export const recoverNow = ({ status, recoverable, tried, mine }) => status === 'lost' && Boolean(recoverable) && !tried && Boolean(mine);
// A page with a 3D switch of its own (an HQ game, hq/useGame3D.js) decides with `enabled` alone; every other page still asks the site.
export const wants3D = (enabled, siteOn, own3D = false) => Boolean(enabled && (own3D || siteOn));
// Told once when `el` comes within `margin` of the viewport (or at once:
// no margin, or no IntersectionObserver to ask); → stop()
export function watchNear(el, margin, onNear, { IO = typeof IntersectionObserver !== 'undefined' ? IntersectionObserver : undefined } = {}) {
  if (margin == null || !IO) {
    onNear();
    return () => {};
  }
  const io = new IO(
    ([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      onNear();
    },
    { rootMargin: margin },
  );
  io.observe(el);
  return () => io.disconnect();
}
// Whether a page's props are the ones its world was last given: the same
// names, each value the same (Object.is: a callback made anew differs). The
// page's every render gave its world update() and a fresh frame; Battlefront
// re-renders eight times a second for its HUD, with the same three strings
// (the every-world hand-off's performance item 3).
export function sameProps(a, b) {
  if (a === b || (a == null && b == null)) return true;
  if (a == null || b == null) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (!Object.hasOwn(b, k) || !Object.is(a[k], b[k])) return false;
  return true;
}
export const adoptable = (current, module, rebuild) => Boolean(current && current.module === module && (!madeFor.has(current.world) || madeFor.get(current.world) === rebuild));
// Whether a page is near its box from its first render: with no margin, or with a world of its module up already
// that it adopts (handed over, parked, kept through React's second run). Held back a frame for the margin's
// observer, a page mounted over a flight it adopts said it wasn't drawing, and showed its loading screen over it.
export const nearAtOnce = (near, current, module, rebuild) => near == null || adoptable(current, module, rebuild);
// Whether the world a page drew for is still the one it is made for: a new module or `rebuild` starts it anew.
export const drewFor = (drew, module, rebuild) => Boolean(drew) && drew.module === module && Object.is(drew.rebuild, rebuild);
// Whether a page is bringing its world back from a loss it can come back from: from the loss (recoverNow) till the
// world made again draws, fails, is let go, or is lost past coming back. `was`: the page began a recovery.
export const recoveringNow = ({ was, status, recoverable, tried, mine }) =>
  recoverNow({ status, recoverable, tried, mine }) || (Boolean(was) && !['on', 'failed', 'idle'].includes(status) && !(status === 'lost' && !recoverable));
// A page's loading screen, its world drawn once: never again, for a lag, a frame of `close`, a quality step, a
// rebuild or a recovery from a lost context; while it is made again, a quiet word in a corner instead (restoring)
export const loadingShown = ({ on, hasDrawn }) => !on && !hasDrawn;
export const restoringShown = ({ on, hasDrawn, recovering }) => !on && Boolean(hasDrawn) && Boolean(recovering);

// A page's status before it has heard the runtime: the runtime's own while the
// world up, or being made, is this page's, or none is. Another world's read as
// this one's, a page's first frames went wrong: the world going as this page
// came was 'on', so its loading veil waited a frame and its HUD showed over
// nothing; an earlier world's failure showed this one's fallback first
// (GalaxyView reads the runtime as it is for that). 'loading' instead, which
// is what this page's mount will say
export function firstStatus(rt, module) {
  const up = rt.current?.module ?? rt.loading ?? null;
  if (up) return up === module ? rt.status : 'loading';
  return rt.status === 'failed' && rt.failure?.world !== module?.id ? 'loading' : rt.status;
}

// How far a module's prepare has got (the runtime's 'prepare' events), for a
// page's loading screen: { value 0…1, step }. A page landing on another
// world (a dive) listens for that world's; given no module, it listens for none.
export function usePrepareProgress(module) {
  const [progress, setProgress] = useState({ value: 0, step: 'load' });
  useEffect(() => {
    if (typeof window === 'undefined' || !module) return undefined;
    const rt = runtime();
    let shown = { value: -1, step: '' };
    const reset = () => {
      shown = { value: -1, step: '' };
      setProgress({ value: 0, step: 'load' });
    };
    const offStatus = rt.on((s) => {
      if (s === 'loading' && rt.loading === module) reset();
    });
    const offPrep = rt.events.on('prepare', (e) => {
      if (e.module !== module?.id) return;
      // (a fresh load starting at 0 always resets; otherwise a step's change or a percent's worth)
      const restarted = e.value === 0 && e.step === 'load' && shown.value > 0;
      if (!restarted && e.step === shown.step && e.value - shown.value < 0.01 && e.value < 1) return;
      shown = { value: e.value, step: e.step };
      setProgress(shown);
    });
    return () => {
      offStatus();
      offPrep();
    };
  }, [module]);
  return progress;
}

export function useWorld(module, { props, enabled = true, onEvent = null, attempt = 0, rebuild = null, near = null, own3D = false, progress: watch = true } = {}) {
  const host = useRef(null);
  const world = useRef(null);
  const three = use3D();
  const [status, setStatus] = useState(() => (typeof window === 'undefined' ? 'idle' : firstStatus(runtime(), module)));
  // (a page whose loading screen is a component of its own watches the
  // prepare there, `progress: false`: a step of it then re-renders that
  // screen alone, not the page and everything on it, a hundred times a load)
  const progress = usePrepareProgress(watch ? module : null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const eventRef = useRef(onEvent);
  eventRef.current = onEvent;
  // (near the viewport yet: at once with no margin, or over a world of its module it adopts; useScene's way with one)
  const [close, setClose] = useState(() => nearAtOnce(near, typeof window === 'undefined' ? null : runtime().current, module, rebuild));
  useEffect(() => {
    const el = host.current;
    if (close || !el) return undefined;
    return watchNear(el, near, () => setClose(true));
  }, [close, near]);
  const wanted = wants3D(enabled, three.on, own3D);
  const wantedRef = useRef(wanted);
  wantedRef.current = wanted;
  const on = wanted && close;
  // (bumped once after a loss the runtime can come back from: the mount below runs again)
  const [again, setAgain] = useState(0);
  const tried = useRef(false);
  // (a recovery begun, till the world made again draws: recoveringNow)
  const [back, setBack] = useState(false);
  useEffect(() => {
    if (!on || typeof window === 'undefined') return;
    const rt = runtime();
    if (!recoverNow({ status, recoverable: rt.recoverable, tried: tried.current, mine: rt.lostModule === module?.id })) return;
    tried.current = true;
    setBack(true);
    setAgain((n) => n + 1);
  }, [on, status, module]);
  const rtNow = typeof window !== 'undefined' ? runtime() : null;
  const backNow = recoveringNow({ was: back, status, recoverable: rtNow?.recoverable, tried: tried.current, mine: rtNow?.lostModule === module?.id });
  useEffect(() => {
    if (back && !backNow) setBack(false);
  }, [back, backNow]);
  // (drawn for this module and `rebuild` once: latched, so a recovery or a frame's flicker never reads as a first load)
  const shownOn = status === 'on' && close;
  const [drew, setDrew] = useState(() => (shownOn ? { module, rebuild } : null));
  useEffect(() => {
    if (shownOn) setDrew((d) => (drewFor(d, module, rebuild) ? d : { module, rebuild }));
  }, [shownOn, module, rebuild]);
  const hasDrawn = shownOn || drewFor(drew, module, rebuild);

  // handed over already: into this box before the page is painted, so the
  // cover over it never leaves the screen
  useBeforePaint(() => {
    const el = host.current;
    if (!on || !el) return;
    const rt = runtime();
    if (adoptable(rt.current, module, rebuild)) rt.adopt(module, el);
  }, [on, module, rebuild]);

  useEffect(() => {
    const el = host.current;
    if (!on || !el) return undefined;
    const rt = runtime();
    let dead = false;
    hold(module, 1);
    const off = rt.on(setStatus);
    const offEvents = rt.events.onAny((type, data) => {
      if (rt.current?.module === module) eventRef.current?.({ type, ...(data ?? {}) });
    });
    const adopt = () => {
      world.current = rt.current?.module === module ? rt.current.world : null;
      if (world.current) madeFor.set(world.current, rebuild);
      world.current?.attached?.();
    };
    if (adoptable(rt.current, module, rebuild)) {
      // handed over before this page mounted (or kept through React's second run): it's ours now
      rt.adopt(module, el);
      setStatus(rt.status);
      adopt();
    } else {
      // (none, another module's, or ours made for something else: made afresh, the old one let go)
      // (made again after a loss: handed what the lost world said of itself, `recoverState`, its flight
      // as it was, so it comes back where it was and not at its spawn: runtime.js's lost())
      const asked = propsRef.current;
      const kept = again > 0 ? (rt.consumeRecoveryState?.(module?.id) ?? null) : null;
      const made = kept ? { ...asked, recoverState: kept } : asked;
      rt.mount(module, made, el).then((shown) => {
        if (shown && rt.current?.module === module) madeFor.set(rt.current.world, rebuild);
        if (dead) return;
        adopt();
        // (what the page's props became while the world was being made, a
        // wallet that loaded meanwhile: given now, not on the page's next
        // render, which a page standing still may never have)
        const now = world.current;
        if (now && !sameProps(asked, propsRef.current)) {
          given.current = { world: now, props: propsRef.current };
          now.update?.(propsRef.current);
          rt.invalidate();
        }
      });
    }
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(([e]) => {
            if (rt.current?.module === module) rt.resize(e.contentRect.width, e.contentRect.height);
          })
        : null;
    ro?.observe(el);
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([e]) => {
            if (rt.current?.module === module) rt.setVisible(e.isIntersecting);
          })
        : null;
    io?.observe(el);
    return () => {
      dead = true;
      off();
      offEvents();
      ro?.disconnect();
      io?.disconnect();
      world.current = null;
      hold(module, -1);
      setTimeout(() => {
        if (holders.get(module)) return; // (another page, or this one again, has it)
        // (a module kept under the next page, ./park.js: parked whole and still,
        // for the page that shows it again to adopt; any other, or one whose 3D
        // was turned off, is let go)
        if (rt.current?.module === module) wantedRef.current && parks(module, rt.status) ? rt.park() : rt.unmount();
        // (a mount of this module still on its way: only this page wanted it)
        else if (rt.loading === module) rt.unmount();
      }, 0);
    };
  }, [on, module, attempt, rebuild, again]);

  // the page's props, without re-rendering anything, when one has changed
  // since this world was last given them (sameProps); and a frame asked for
  // after every render, as before: a world that has stopped drawing (the
  // galaxy at rest, frozen) fills what the page has just mounted for it, and
  // a frame asked of a running loop costs nothing (lib/three/loop's kick)
  const given = useRef(null);
  useEffect(() => {
    const rt = typeof window !== 'undefined' ? runtime() : null;
    if (rt?.current?.module !== module) return;
    const now = rt.current.world;
    if (given.current?.world !== now || !sameProps(given.current.props, props)) {
      given.current = { world: now, props };
      now.update?.(props);
    }
    rt.invalidate();
  });

  // 3D first: while the world is meant to show, the box says so, so the
  // page can hide its fallback from the start
  // (and while it waits to come near: the page's fallback stays hidden, as useScene's did)
  const meant = wanted && status !== 'failed' && status !== 'slow' && status !== 'lost';
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    if (meant) el.dataset.gl = status === 'on' && close ? 'on' : 'loading';
    else delete el.dataset.gl;
    if (status === 'failed' || status === 'lost') el.dataset.glFailed = '';
    else delete el.dataset.glFailed;
  }, [meant, status, close]);

  // (`hasDrawn`: this world has drawn for the page once; `recovering`: it is being made again after a loss it can come back from)
  return { host, status, progress, on: shownOn, meant, world, rt: rtNow, hasDrawn, recovering: backNow };
}
