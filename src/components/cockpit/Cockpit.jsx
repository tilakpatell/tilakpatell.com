import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { RiArrowRightLine } from 'react-icons/ri';
import { local, prefersReducedMotion, useReducedMotion } from '../../lib/hooks';
import { playFile } from '../../lib/clips';
import { useMouth } from '../../lib/mouth';
import { preloadVoiced, voicedSrc } from '../../lib/voiced';
import { SHIP_KEY, parseShip } from '../universe/crews';
import { audioContext } from '../../lib/audio';
import { awayPath, noteArrival } from '../../lib/arrival';
import { shipState } from '../../lib/shipReady';
import { mapMade, mapState, onMapState } from '../../lib/mapReady';
import { pageAhead } from '../../lib/pageAhead';
import { isMapPath } from '../../lib/view';
import Hyperspace from '../Hyperspace';
import Face from '../universe/Faces';
import { curveReady } from '../curve/ready';
import { VEHICLES, firstVehicle, stepVehicle, vehicleById } from './vehicles';
import { cockpitPossible, cockpitScene, preloadCockpit } from './load';
import { plan } from './timeline';
import { sayClip } from './sounds';
import { speak } from '../universe/sounds';
import './cockpit.css';

const KEY = 'tp-cockpit'; // the last one you sat in

// the page a vehicle's launch goes straight on to, when it isn't the map
// (Rick's portal: the Curve's, lib/arrival.js), or null
const awayOf = (id) => awayPath(vehicleById(id)?.arrive);
// the ship a vehicle's launch comes out in, kept for the page it comes out
// on (universe/crews.js's SHIP_KEY), or null
const seatIn = (id) => {
  const ship = parseShip(vehicleById(id)?.ship);
  if (ship) local.set(SHIP_KEY, ship);
  return ship;
};

// The page underneath uncovered (App covers it under the intro with
// html[data-covered], which holds its scenes still, and lets it go at the
// flash; 'tp:uncover' wakes them), a moment early: App's own at the flash
// then finds it done. Only the map: a replay from another page goes to the
// map at the flash, and that page's scenes would only wake to be torn down.
const reveal = () => {
  const el = document.documentElement;
  if (!('covered' in el.dataset)) return;
  delete el.dataset.covered;
  window.dispatchEvent(new Event('tp:uncover'));
};

// The cockpit, full screen over everything: you in the pilot's seat (or the
// RV's driver's), the vehicle's world out of the glass. Look about with the
// mouse (a drag on a touch screen, or the arrow keys), switch vehicle with
// the picker (or 1 to 4), and go with the big button, Space, or the
// vehicle's own lever or wheel. The launch comes out in the universe, flying
// the ship you launched in (remembered for the map, and told to it as
// 'tp:arrive'): `onPeak` at the flash, `onDone` once it has cleared. Skip
// (or Escape) goes straight there. The page underneath is uncovered a moment
// before the flash (`reveal`, or the launch's own `onReveal`, which keeps the
// cover up while the map isn't ready: components/launch), so the map is
// drawn by the time the white clears off it.
//
// A launch that gets to its cruise with the universe still being made flies
// on there till it's made (scene.js), and says so (`onCruise(on)`): the Go
// button reads the universe's progress over that time, as the arrival's card
// would have, and the launch has the page underneath read it in at full
// speed. A key or a click in it flies on; Skip and Esc leave it for the flash.
//
// Rick's cruiser goes through his portal onto the Curve's own page, never
// the map (lib/arrival.js's awayPath), and every callback is told that page
// (`onPeak(to)`, `onCruise(on, to)`, `onDone(to)`; null for the map). Its
// cruise always flies, down the flume (timeline.js's `least`), till the
// Curve has drawn (curve/ready.js), and the launch takes the page there
// under it (components/launch), the ship you fly kept before it goes, so
// the Curve is made with it. Its code is fetched as you sit in the cruiser.
//
// Where WebGL can't draw it (or it fails), the plain jump to lightspeed
// plays instead, with the same callbacks (told no page: the launch goes on
// to whichever it has gone to already).

export default function Cockpit({ start, onPeak, onDone, onReveal, onCruise }) {
  const [id, setId] = useState(() => start ?? firstVehicle(local.get(KEY, null)));
  const [scene, setScene] = useState(() => cockpitScene());
  const [fallback, setFallback] = useState(() => !cockpitPossible());
  const [boarded, setBoarded] = useState(null); // the id on screen, once drawn
  const [launching, setLaunching] = useState(false);
  // Space, or the button, while still boarding: kept, and the launch goes
  // the moment you're sat down (boarding can take a while with the map
  // still being made behind it, and a press then was simply lost)
  const [queued, setQueued] = useState(false);
  const [cruising, setCruising] = useState(false); // flying on in the jump while the universe is made
  const map = useSyncExternalStore(onMapState, mapState, mapState);
  const [line, setLine] = useState(null);
  const root = useRef(null);
  const veil = useRef(null);
  const ctl = useRef(null);
  const cbs = useRef({ onPeak, onDone, onReveal, onCruise });
  cbs.current = { onPeak, onDone, onReveal, onCruise };
  const uncover = useCallback(() => (cbs.current.onReveal ? cbs.current.onReveal() : reveal()), []);
  const go = useRef(null);
  const v = vehicleById(id);
  const idNow = useRef(id);
  idNow.current = id;
  const onMap = useRef(false);
  onMap.current = isMapPath(useLocation().pathname);
  // the flash: into the universe, in this vehicle's ship
  const peak = useCallback(() => {
    const vehicle = vehicleById(idNow.current);
    const away = awayOf(idNow.current);
    const ship = seatIn(idNow.current);
    if (ship) {
      // (and out where its launch went: a sector the map takes on to, noted;
      // Rick's portal has gone straight on to the Curve's page, and leaves
      // the map nothing to take back there later)
      noteArrival(away ? null : (vehicle.arrive ?? null));
      window.dispatchEvent(new CustomEvent('tp:arrive', { detail: { ship } }));
    }
    // (the crew's last line goes with the cockpit as the flash clears onto
    // the map, rather than staying over it and vanishing at the end)
    const p = plan(idNow.current);
    root.current?.querySelector('.cockpit-hud')?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: (p.end - p.peak) * 0.72, easing: 'ease-out', fill: 'forwards' });
    cbs.current.onPeak?.(away);
  }, []);

  // the scene module: here already (fetched during the crawl), or now
  useEffect(() => {
    if (scene || fallback) return undefined;
    let alive = true;
    const p = preloadCockpit(id);
    if (!p) setFallback(true);
    else
      p.then((m) => {
        if (!alive) return;
        if (m) setScene(m);
        else setFallback(true);
      });
    return () => {
      alive = false;
    };
  }, [scene, fallback, id]);

  // a line from the crew, under the picture for a few seconds, in their own
  // voice: the recording where there is one, the line made in their voice
  // where that's been generated (lib/voiced.js), else the universe's blips
  const say = useCallback((l) => {
    if (!l) return;
    const [who, text, clip] = l;
    setLine({ who, text, key: Math.random() });
    (async () => {
      if (clip && (await sayClip(clip))) return;
      if (who === 'r2') return speak('r2', text); // (his own phrase for the sound the line names: universe/recordings.js)
      const src = await voicedSrc(who, text);
      if (!(src && (await playFile(src, { keep: true, voice: true })))) speak(who, text);
    })();
  }, []);
  useEffect(preloadVoiced, []);
  const lineBox = useRef(null);
  useMouth(lineBox, Boolean(line?.who), useReducedMotion());
  useEffect(() => {
    if (!line) return undefined;
    const t = setTimeout(() => setLine(null), 4200);
    return () => clearTimeout(t);
  }, [line]);

  // run the scene on a fresh canvas
  useEffect(() => {
    if (!scene || fallback) return undefined;
    const canvas = document.createElement('canvas');
    canvas.className = 'cockpit-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    root.current.prepend(canvas);
    let c = null;
    try {
      c = scene.run(canvas, {
        vehicle: id,
        veil: veil.current,
        reduced: prefersReducedMotion(),
        onBoarded: (got) => setBoarded(got),
        onFirstFrame: () => delete document.documentElement.dataset.intro,
        onLine: say,
        onReveal: () => onMap.current && uncover(),
        onPeak: peak,
        onDone: () => cbs.current.onDone?.(awayOf(idNow.current)),
        onFail: () => setFallback(true),
        // (the universe it comes out in, and the ship it comes out in: cruise keeps flowing until both are ready;
        // Rick's portal comes out on the Curve, ready once it has drawn, with its ship made in it)
        made: () => (awayOf(idNow.current) ? curveReady() : mapMade(mapState().state)),
        shipReady: () => {
          if (!onMap.current || awayOf(idNow.current)) return true;
          const ship = parseShip(vehicleById(idNow.current)?.ship);
          if (!ship) return true;
          const s = shipState();
          return !s || (s.kind === ship && s.whole);
        },
        onCruise: (on) => {
          const away = awayOf(idNow.current);
          // (the ship kept before the launch takes the page on to it: the Curve reads it as it's made)
          if (on && away) seatIn(idNow.current);
          setCruising(on);
          cbs.current.onCruise?.(on, away);
        },
      });
    } catch (err) {
      if (import.meta.env.DEV) console.error('[cockpit] 3D failed', err);
      canvas.remove();
      queueMicrotask(() => setFallback(true));
      return undefined;
    }
    ctl.current = c;
    if (import.meta.env.DEV) window.__tpCockpit = c;
    return () => {
      c.stop();
      ctl.current = null;
      canvas.remove();
    };
    // the vehicle is switched inside the running scene (below), not by remaking it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, fallback, say, peak, uncover]);

  useEffect(() => {
    ctl.current?.pick(id);
  }, [id]);

  // sat down: the page underneath is told the ship this launches into, so on
  // a first visit the universe makes it (and fetches its model) while you
  // sit here, not at the flash (pages/Universe); and the code of a page the
  // launch goes straight on to (Rick's portal, the Curve's) fetched now, so
  // its flume waits on the Curve being made, not on its download
  useEffect(() => {
    const ship = boarded && parseShip(vehicleById(boarded)?.ship);
    if (ship) window.dispatchEvent(new CustomEvent('tp:board', { detail: { ship } }));
    const away = boarded && awayOf(boarded);
    if (away) pageAhead(away);
  }, [boarded]);

  // the crew's first words, once you're sat down, one after another
  useEffect(() => {
    if (!boarded || launching) return undefined;
    const lines = vehicleById(boarded)?.lines.board ?? [];
    const timers = lines.map((l, i) => setTimeout(() => say(l), 1100 + i * 3600));
    return () => timers.forEach(clearTimeout);
  }, [boarded, launching, say]);

  useEffect(() => {
    go.current?.focus({ preventScroll: true });
  }, [scene]);
  // on the way out, focus goes back where it was (or to whatever the launch
  // came out at: the front door's choice)
  useEffect(() => {
    const prev = document.activeElement;
    return () => {
      const next = document.querySelector('.start-choice button') ?? (prev instanceof HTMLElement && prev.isConnected ? prev : null);
      next?.focus({ preventScroll: true });
    };
  }, []);

  const launch = useCallback(() => {
    audioContext(); // inside the click or key press, so the sound may play
    const c = ctl.current;
    if (c?.launching) {
      c.skip();
      return;
    }
    if (c?.go()) {
      setQueued(false);
      setLaunching(true);
      local.set(KEY, id);
      say(vehicleById(id)?.lines.launch?.[0]);
    } else setQueued(true);
  }, [id, say]);
  // (sat down with a launch asked for: it goes now)
  const ready = boarded === id;
  useEffect(() => {
    if (queued && ready && !launching) launch();
  }, [queued, ready, launching, launch]);

  // (`out`: Skip, or Esc, which leave a cruise for the flash; any other
  // key or a click in the launch skips on and flies on through a cruise)
  const skip = useCallback(({ out = false } = {}) => {
    audioContext();
    const c = ctl.current;
    if (!c) {
      peak();
      cbs.current.onDone?.(awayOf(idNow.current));
      return;
    }
    if (c.launching) {
      c.skip({ out });
      return;
    }
    if (c.skip({ out })) {
      local.set(KEY, id);
      setLaunching(true);
      return;
    }
    // not sat down yet (still boarding): straight out, as with no cockpit at
    // all, and the first visit's cover off with it
    delete document.documentElement.dataset.intro;
    if (onMap.current) uncover();
    peak();
    cbs.current.onDone?.(awayOf(idNow.current));
  }, [id, peak, uncover]);

  const pick = (to) => {
    if (launching || to === id) return;
    audioContext();
    setQueued(false); // (another ride picked: it's a choice being made, not a launch)
    setId(to);
    setBoarded(null);
    setLine(null);
  };

  // the keyboard: Space to go, 1–4 to switch, the arrows to look, Escape to skip
  useEffect(() => {
    if (fallback) return undefined;
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const inPicker = e.target instanceof HTMLElement && e.target.closest('.cockpit-pick');
      // (Space on another ride's button picks it, as a button does; on the
      // ride already picked it goes, as anywhere else: a ride picked with a
      // click keeps the focus, and Space did nothing at all after it)
      const other = inPicker && e.target.closest('.cockpit-chip')?.dataset.id !== idNow.current;
      let handled = true;
      if ((e.key === ' ' || e.code === 'Space') && !other) launch();
      else if (e.key === 'Escape') skip({ out: true });
      else if (/^[1-5]$/.test(e.key)) pick(VEHICLES[Number(e.key) - 1].id);
      else if (!inPicker && e.key === 'ArrowLeft') ctl.current?.nudge(-1, 0);
      else if (!inPicker && e.key === 'ArrowRight') ctl.current?.nudge(1, 0);
      else if (e.key === 'ArrowUp') ctl.current?.nudge(0, -1);
      else if (e.key === 'ArrowDown') ctl.current?.nudge(0, 1);
      else if (launching && e.key !== 'Tab' && e.key !== 'Shift') skip();
      else handled = false;
      if (handled) {
        e.preventDefault();
        e.stopImmediatePropagation(); // the universe underneath has keys of its own
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  // the mouse looks where it points; a finger drags the view; a click or a
  // tap on the vehicle's lever (or wheel) goes; anything during the launch
  // skips on
  const drag = useRef(null);
  const norm = (e) => {
    const r = root.current.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1];
  };
  const onPointerMove = (e) => {
    const c = ctl.current;
    if (!c) return;
    if (e.pointerType === 'mouse') {
      const over = c.point(...norm(e));
      root.current.style.cursor = over && !launching ? 'pointer' : '';
    } else if (drag.current && drag.current.id === e.pointerId) {
      const dx = e.clientX - drag.current.x;
      const dy = e.clientY - drag.current.y;
      drag.current.x = e.clientX;
      drag.current.y = e.clientY;
      drag.current.moved += Math.abs(dx) + Math.abs(dy);
      c.drag(dx, dy);
    }
  };
  const onPointerDown = (e) => {
    if (e.target.closest('button')) return;
    if (launching) {
      skip();
      return;
    }
    if (e.pointerType !== 'mouse') {
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
  };
  const onPointerUp = (e) => {
    if (e.target.closest('button')) return;
    const c = ctl.current;
    const tap = e.pointerType === 'mouse' || (drag.current && drag.current.moved < 8);
    drag.current = null;
    if (tap && c && !launching && c.press(...norm(e))) {
      audioContext();
      setLaunching(true);
      local.set(KEY, id);
      say(vehicleById(id)?.lines.launch?.[0]);
    }
  };

  if (fallback) return <Hyperspace entry sound onPeak={() => cbs.current.onPeak?.()} onDone={() => cbs.current.onDone?.()} />;
  // (flying on while the map is made: its progress on the button; Rick's portal waits on the Curve, and says where it goes)
  const charting = cruising && !awayOf(id);

  return createPortal(
    <div
      ref={root}
      className="cockpit"
      data-launching={launching || undefined}
      data-ready={ready || undefined}
      role="dialog"
      aria-modal="true"
      aria-label={`In the cockpit of ${v.name}`}
      onPointerMove={onPointerMove}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (drag.current = null)}
    >
      <div ref={veil} className="cockpit-veil" aria-hidden="true" />
      <div className="cockpit-hud">
        <header className="cockpit-top">
          <p className="cockpit-where">
            <span className="cockpit-eyebrow">{v.seat ?? 'You’re at the controls'}</span>
            <span className="cockpit-name">{v.name}</span>
            <span className="cockpit-crew">{v.crew}</span>
          </p>
          <button type="button" className="cockpit-skip" onClick={() => skip({ out: true })}>
            Skip <RiArrowRightLine aria-hidden="true" />
          </button>
        </header>

        <p ref={lineBox} className="cockpit-line" aria-live="polite">
          {line && (
            <span key={line.key} className="cockpit-line-in">
              {line.who && <Face who={line.who} className="cockpit-face" />}
              <span>{line.text}</span>
            </span>
          )}
        </p>

        <div className="cockpit-bottom">
          <div className="cockpit-pick" role="radiogroup" aria-label="Your ride">
            {VEHICLES.map((o, i) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={o.id === id}
                tabIndex={o.id === id ? 0 : -1}
                className="cockpit-chip"
                disabled={launching}
                onClick={() => pick(o.id)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                  e.preventDefault();
                  e.stopPropagation();
                  const to = stepVehicle(id, e.key === 'ArrowRight' ? 1 : -1);
                  pick(to);
                  e.currentTarget.parentElement.querySelector(`[data-id="${to}"]`)?.focus();
                }}
                data-id={o.id}
              >
                <kbd className="hud-cap cockpit-key" aria-hidden="true">{i + 1}</kbd>
                {o.short}
              </button>
            ))}
          </div>
          <button
            ref={go}
            type="button"
            className="cockpit-go"
            onClick={launch}
            aria-disabled={!ready && !launching ? 'true' : undefined}
            data-queued={queued || undefined}
            data-cruising={cruising || undefined}
            style={charting ? { '--cruise': map.value } : undefined}
          >
            <span className="cockpit-go-ring" aria-hidden="true" />
            <span className="cockpit-go-text">{charting ? 'Charting the universe' : launching ? v.going : ready ? v.go : queued ? 'Launching once seated…' : 'Boarding…'}</span>
            {!launching && <kbd className="hud-cap cockpit-key" aria-hidden="true">Space</kbd>}
            {charting && <span className="cockpit-go-bar" aria-hidden="true" />}
          </button>
          <p className="cockpit-hint" aria-hidden="true">
            <span className="cockpit-hint-mouse">Move the mouse to look around</span>
            <span className="cockpit-hint-touch">Drag to look around</span>
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
