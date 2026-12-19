import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LANDING_DISSOLVE, holdLanding } from './landingHold';
import { pixelRatio } from '../../lib/device';
import { SCENE } from '../../lib/cutscene/clock';
import Prompt from '../../runtime/hud/Prompt';
import TouchButton from '../../runtime/hud/TouchButton';
import '../../runtime/hud/hud.css'; // (the kit's parts by their files, as the map's LookPrompt takes them)
import { COVER, DRAWING, coverWay } from '../jumps/wayCover';
import { createOverlay, readiness } from './overlay';
import { endCutscene } from './store';
import { setScreenOpaque } from '../../lib/screenCover';
import '../jumps/wayCover.css'; // (the card is the way cover’s)

// The entry cutscene’s overlay (docs/architecture/cutscenes.md, “The overlay”), drawn by
// ./Cutscene.jsx, the shell's host beside the way cover, while a scene plays (this file, the HUD
// kit's parts and hud.css come then, not with the shell). A sheet of the scene’s colour at once, over the map’s white-out; the
// worker’s canvas fades in on its first beat. Over it, as plain DOM: the card through the first
// beat, the choice’s two prompts while it is open (the map’s keys, the pad, two buttons in the
// thumbs’ corners by touch), and Skip once the world behind is ready. It tells the worker when the
// world is ready by the way cover’s own rule (DRAWING matches nothing on the page it went to, held
// COVER.settle), once that page has shown its world drawing (overlay.js’s readiness), and fades out over the dissolve as Hogwarts is told to start (`cutscene:dissolve`).
// What it does is overlay.js’s; this draws it and wires it to the page.

// ms between looks at the page: is the world ready, has it failed, is a pad pressed (a timer, not a
// frame loop: the frames are the worker’s and the runtime’s)
const LOOK_MS = 50;
const ARROW = { left: '←', right: '→' };
const COARSE = '(pointer: coarse)';

const coarse = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(COARSE).matches);
// (the first pad’s left, right and A, as the map reads them: universe/controls.js’s stick past half, or the d-pad)
function padNow() {
  const pad = [...(navigator.getGamepads?.() ?? [])].find(Boolean);
  if (!pad) return null;
  const x = pad.axes?.[0] ?? 0;
  const b = (i) => Boolean(pad.buttons?.[i]?.pressed);
  return { left: x < -0.6 || b(14), right: x > 0.6 || b(15), a: b(0) };
}

export default function Scene({ scene }) {
  const { pathname } = useLocation();
  const stage = useRef(null); // (where the canvas of each run goes)
  const overlay = useRef(null);
  const from = useRef(pathname); // (the page the scene was started on: the map)
  const here = useRef(pathname);
  const arrived = useRef(false);
  here.current = pathname;
  const [view, setView] = useState(() => ({ shown: false, card: false, choice: null, skip: false, dissolving: false }));
  const [touch] = useState(coarse);

  // the worker, on a canvas of its own handed over to it; let go as the scene ends however it ends.
  // (Each run makes its canvas: one can be handed to a worker once only, and React in development
  // runs an effect, cleans it up and runs it again, which on one canvas would throw on the second.)
  useEffect(() => {
    const el = document.createElement('canvas');
    el.className = 'cutscene-canvas';
    el.setAttribute('aria-hidden', 'true');
    stage.current.append(el);
    const done = () => endCutscene(scene.id);
    const dissolve = () => window.dispatchEvent(new CustomEvent('cutscene:dissolve', { detail: { to: scene.to } }));
    const fallback = () => {
      coverWay(scene.colour, scene.arrival, { up: here.current === scene.to });
      done();
    };
    let worker = null;
    try {
      // (a world that brings the ship down itself: the cloud’s sheet held over it, no worker, landingHold.js)
      if (scene.landing) overlay.current = holdLanding({ setView, onDissolve: dissolve, onDone: done, onFallback: fallback });
      else {
        worker = new Worker(new URL('./thread/worker.js', import.meta.url), { type: 'module' });
        const offscreen = el.transferControlToOffscreen();
        const size = { width: window.innerWidth, height: window.innerHeight, ratio: pixelRatio(2, scene.tier) };
        overlay.current = createOverlay({ scene, worker, canvas: offscreen, size, onView: setView, onDissolve: dissolve, onDone: done, onFallback: fallback });
      }
    } catch (err) {
      if (import.meta.env?.DEV) console.warn('[cutscene] playback failed', err);
      worker?.terminate();
      el.remove();
      fallback();
      return undefined;
    }
    const resize = () => overlay.current?.resize?.(window.innerWidth, window.innerHeight, pixelRatio(2, scene.tier));
    const seen = () => (document.hidden ? overlay.current?.hide() : overlay.current?.show());
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', seen);
    return () => {
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', seen);
      overlay.current?.end();
      overlay.current = null;
      el.remove();
    };
  }, [scene]);

  // the sheet hides the page whole till it dissolves: the world under it draws at a slower beat
  // (lib/screenCover's opaque), let go of before the dissolve's first frame is painted
  useLayoutEffect(() => {
    setScreenOpaque(stage, !view.dissolving);
    return () => setScreenOpaque(stage, false);
  }, [view.dissolving]);

  // the visitor’s keys: the choice’s and Skip’s taken, and nothing reaches the world under the scene
  // (its walker would walk off its opening frame); Escape and the browser’s own shortcuts go through
  useEffect(() => {
    const down = (e) => {
      if (e.key === 'Escape' || e.metaKey || e.ctrlKey || e.altKey) return;
      e.stopPropagation();
      e.preventDefault();
      if (!e.repeat) overlay.current?.key(e.key);
    };
    const up = (e) => {
      if (e.key === 'Escape' || e.metaKey || e.ctrlKey || e.altKey) return;
      e.stopPropagation();
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  }, []);

  // a look at the page now and then: the world ready (the way cover’s rule, once its page has shown it drawing), failed, a pad pressed
  useEffect(() => {
    const ready = readiness(COVER.settle);
    let was = { left: false, right: false, a: false };
    const look = () => {
      const o = overlay.current;
      if (!o) return;
      const there = here.current === scene.to;
      if (there && document.querySelector('main [data-gl="failed"], main [data-gl-failed]')) o.failed();
      // (the readiness rule alone, a landing's as a film's: a page drawn already is no sign, the map's own host
      // stays up drawn for seconds after the address has gone to the world, while the world's code comes)
      if (ready({ now: performance.now(), here: there, drawing: Boolean(document.querySelector(DRAWING)) })) o.ready();
      const pad = padNow();
      if (pad) {
        for (const dir of ['left', 'right', 'a']) if (pad[dir] && !was[dir]) o.pad(dir);
        was = pad;
      }
    };
    const timer = setInterval(look, LOOK_MS);
    return () => clearInterval(timer);
  }, [scene.to]);

  // gone elsewhere than the world it plays into (Back, a link): it ends at once
  useEffect(() => {
    if (pathname === scene.to) arrived.current = true;
    else if (arrived.current || pathname !== from.current) endCutscene(scene.id);
  }, [pathname, scene]);

  const card = scene.script?.card ?? scene.card;
  return (
    <div
      className="cutscene"
      data-shown={view.shown ? '' : undefined}
      data-going={view.dissolving ? '' : undefined}
      data-beat={view.beat ?? undefined}
      data-clip={view.clip ?? undefined}
      data-landing={scene.landing ? '' : undefined}
      style={{ background: scene.colour, '--cutscene-dissolve': `${scene.landing ? LANDING_DISSOLVE : SCENE.dissolve}ms` }}
    >
      <div ref={stage} className="cutscene-stage" />
      {/* (kept through the choice, fading as it comes up, as the way cover’s card goes) */}
      {(view.card || view.beat === 'choice') && card && (
        <p className="way-card cutscene-card" data-going={view.card ? undefined : ''}>
          <span className="way-card-as">{card.as}</span>
          <span className="way-card-in">{card.world}</span>
        </p>
      )}
      {/* (the HUD kit’s layer: its prompts and buttons take their glass, ink and face from .hud) */}
      <div className="hud cutscene-hud">
        {view.choice && (
          <div className="cutscene-choice" data-touch={touch ? '' : undefined}>
            {view.choice.options.map((o) =>
              touch ? (
                <div key={o.id} className="cutscene-thumb" data-side={o.pad} data-picked={view.choice.chosen === o.id ? '' : undefined}>
                  <TouchButton size={64} onPress={() => overlay.current?.choose(o.id)} aria-label={o.words}>
                    {ARROW[o.pad]}
                  </TouchButton>
                  <span className="cutscene-words">{o.words}</span>
                </div>
              ) : (
                <div key={o.id} className="cutscene-option" data-side={o.pad} data-picked={view.choice.chosen === o.id ? '' : undefined}>
                  <Prompt k={ARROW[o.pad]} verb={o.words} onClick={() => overlay.current?.choose(o.id)} />
                </div>
              ),
            )}
          </div>
        )}
        {view.skip && (
          <div className="cutscene-skip">
            <Prompt k="Enter" verb="Skip" touch={touch} onClick={() => overlay.current?.skip()} />
          </div>
        )}
      </div>
    </div>
  );
}
