import { useCallback, useEffect, useRef, useState } from 'react';
import { RiCloseLine } from 'react-icons/ri';
import '../../../../lib/faces/luckiest-guy.css';
import { local, useFrameLoop, useMediaQuery } from '../../../../lib/hooks';
import { useEpisodeControls } from '../useEpisodeControls';
import { SAY } from '../say';
import { CABINETS } from './cabinet';
import { keptSaid } from '../arcadeBests';
import { TUNING as MB, drawn as mbDrawn, newMortyball, stepMortyball } from './mortyball';
import { TUNING as CC, drawn as ccDrawn, multOf, newCronenberg, stepCronenberg } from './cronenberg';
import { cellAt, drawCronenberg, drawMortyball } from './arcadeDraw';
import { heldMove, keyFor, padEdges, padFor, padInput } from './arcadePlay';
import './cabinet.css';
import './arcade.css';

// A walkway cabinet at Blips and Chitz drawn on a canvas: Space Mortyball
// (cabinet1) or Cronenberg Crush (cabinet3), over the page as Plumbus Smash
// is (./Cabinet.jsx, whose bezel, cards and ways out these share). The rules
// are ./mortyball.js and ./cronenberg.js, stepped at a fixed 1/60 s; the
// drawing is ./arcadeDraw.js, once a frame; the keys and the controller are
// ./arcadePlay.js’s.
//
// <Arcade game="cabinet1" onWin={() => …} onLeave={() => …} /> fills its
// parent: onWin once a run, the moment the high score’s beaten; onLeave from
// every way out. It owns Esc: a pause while playing, the way out otherwise.
// A win's lives left are kept on the arcade's board (tp-c137-arcade,
// ../arcadeBests.js, under the cabinet's task: mortyball, crush) and said
// on its card.

const STEP = 1 / 60;
const MAX_STEPS = 6;
const SETTLE_MS = 600;
const score = (n) => n.toLocaleString('en-GB');
const sfx = () => import('../../../../lib/sfx');
const play = (name) => sfx().then((s) => s[name]?.(), () => {});
const tone = (name) => import('../../../games/gameAudio').then((g) => g[name]?.(), () => {});
const seed = () => 1 + Math.floor(Math.random() * 1e6);

const GAMES = {
  cabinet1: {
    make: newMortyball,
    step: stepMortyball,
    drawn: mbDrawn,
    lives: MB.lives,
    how: 'Keep Morty’s head bouncing off the cruiser and knock out the Federation’s Gromflomites. Officers take two hits; a Mega Seed widens the cruiser for a while. Clear a wave for the next, faster. Three heads past the cruiser are the game.',
    keys: (
      <>
        <kbd className="hud-cap rm-key">←</kbd> <kbd className="hud-cap rm-key">→</kbd> or <kbd className="hud-cap rm-key">A</kbd> <kbd className="hud-cap rm-key">D</kbd> steer · <kbd className="hud-cap rm-key">Space</kbd> serves · <kbd className="hud-cap rm-key">P</kbd> or <kbd className="hud-cap rm-key">Esc</kbd> pauses
      </>
    ),
    touch: 'Drag along the screen to steer the cruiser; tap to serve.',
    sound: { bounce: () => tone('tick'), break: () => play('coin'), hit: () => play('knock'), wide: () => tone('seed'), lose: () => tone('ouch'), wave: () => tone('gadget') },
  },
  cabinet3: {
    make: newCronenberg,
    step: stepCronenberg,
    drawn: ccDrawn,
    lives: CC.lives,
    how: 'Zap each Cronenberg before it gets back through its portal, and spare the Smiths. A Meeseeks is glad to go, and worth more. Zaps in a row build a streak that multiplies the score; a zap at an empty portal fizzles the gun.',
    keys: (
      <>
        <kbd className="hud-cap rm-key">Q</kbd> <kbd className="hud-cap rm-key">W</kbd> <kbd className="hud-cap rm-key">E</kbd> / <kbd className="hud-cap rm-key">A</kbd> <kbd className="hud-cap rm-key">S</kbd> <kbd className="hud-cap rm-key">D</kbd> / <kbd className="hud-cap rm-key">Z</kbd> <kbd className="hud-cap rm-key">X</kbd> <kbd className="hud-cap rm-key">C</kbd> or the number pad zap a portal · <kbd className="hud-cap rm-key">P</kbd> or <kbd className="hud-cap rm-key">Esc</kbd> pauses
      </>
    ),
    touch: 'Tap a portal to zap it.',
    sound: { zap: () => tone('zap'), oops: () => tone('ouch'), fizzle: () => play('knock'), escape: () => tone('splat') },
  },
};

export default function Arcade({ game = 'cabinet1', onWin, onLeave }) {
  const cab = CABINETS[game];
  const def = GAMES[game];
  const line = SAY[game]?.text;
  const touch = useMediaQuery('(pointer: coarse)');
  const run = useRef(null);
  run.current ??= def.make({ seed: seed() });
  const [view, setView] = useState(run.current);
  const [phase, setPhase] = useState('intro'); // intro | play | paused | won | lost
  const [record, setRecord] = useState(''); // a win's lives left and the best, said on its card
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [settled, setSettled] = useState(true);
  const settledRef = useRef(settled);
  settledRef.current = settled;
  const episode = useEpisodeControls();
  const canvas = useRef(null);
  const size = useRef({ w: 0, h: 0, dpr: 1 });
  const acc = useRef(0);
  const clock = useRef(0);
  const told = useRef(false);
  const shown = useRef(def.drawn(run.current));
  const held = useRef(new Set()); // keys held down (the cruiser’s)
  const presses = useRef([]); // one-off presses since the last step: { launch } or { zap }
  const aim = useRef(null); // a finger’s x along the screen, 0 to 1, while it’s down
  const cursor = useRef(4); // the controller’s portal
  const padWas = useRef(null);
  const fx = useRef([]); // sparks and zaps, for the drawing
  const won = useRef(onWin);
  won.current = onWin;

  const leave = useCallback(() => onLeave?.(), [onLeave]);
  const start = useCallback(() => setPhase('play'), []);
  const again = useCallback(() => {
    run.current = def.make({ seed: seed() });
    presses.current = [];
    acc.current = 0;
    told.current = false;
    fx.current = [];
    shown.current = def.drawn(run.current);
    setView(run.current);
    setRecord('');
    setPhase('play');
  }, [def]);

  // the canvas in its own pixels, kept to its box
  useEffect(() => {
    const c = canvas.current;
    if (!c) return undefined;
    const fit = () => {
      const r = c.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size.current = { w: Math.max(1, Math.round(r.width * dpr)), h: Math.max(1, Math.round(r.height * dpr)), dpr };
      c.width = size.current.w;
      c.height = size.current.h;
    };
    fit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(c);
    return () => ro?.disconnect();
  }, []);

  const paint = useCallback(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const { w, h } = size.current;
    const g = run.current;
    const t = clock.current;
    fx.current = fx.current.filter((f) => t - f.at < 0.7);
    if (game === 'cabinet1') drawMortyball(ctx, g, w, h, t, fx.current);
    else drawCronenberg(ctx, g, w, h, t, { cursor: padWas.current && Object.keys(padWas.current).length ? cursor.current : null, zaps: fx.current });
  }, [game]);

  // steps with these inputs, and what they did: sounds, sparks, the win told once, the end
  const advance = useCallback(
    (steps) => {
      let g = run.current;
      for (const input of steps) {
        g = def.step(g, input, STEP);
        for (const e of g.events) {
          def.sound[e.type]?.();
          if (e.type === 'break') fx.current.push({ at: clock.current, x: e.x, y: e.y, colour: e.kind === 'seed' ? '#ffcf4a' : '#c9ff5a' });
          else if (e.type === 'zap' || e.type === 'oops' || e.type === 'fizzle') fx.current.push({ at: clock.current, cell: e.cell, oops: e.type === 'oops', fizzle: e.type === 'fizzle' });
          else if (e.type === 'won') {
            setRecord(keptSaid(local, cab.task, g.lives).line);
            tone('plumbus');
            if (!told.current) {
              told.current = true;
              won.current?.();
            }
          }
        }
      }
      run.current = g;
      const now = def.drawn(g);
      if (now !== shown.current) {
        shown.current = now;
        setView(g);
      }
      if (g.phase !== 'play') {
        settledRef.current = false;
        setSettled(false);
        setView(g);
        setPhase(g.phase);
      }
    },
    [def, cab.task],
  );
  useEffect(() => {
    if (settled) return undefined;
    const t = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(t);
  }, [settled]);

  // the keys: Esc and P pause, Esc leaves from a card; the game’s own keys
  useEffect(() => {
    const down = (e) => {
      if (episode.covered()) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      held.current.add(e.key);
      const act = keyFor(game, phaseRef.current, e.key, !settledRef.current, e.repeat);
      if (act == null) {
        // (the cruiser’s keys are held, not pressed: kept from scrolling the page)
        if (game === 'cabinet1' && phaseRef.current === 'play' && heldMove(new Set([e.key]))) e.preventDefault();
        return;
      }
      e.preventDefault();
      if (act === 'pause') setPhase('paused');
      else if (act === 'play') setPhase('play');
      else if (act === 'leave') leave();
      else if (typeof act === 'object') presses.current.push(act);
    };
    const up = (e) => held.current.delete(e.key);
    const blur = () => held.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [game, leave, episode]);
  useEffect(() => {
    const hide = () => document.hidden && phaseRef.current === 'play' && setPhase('paused');
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  // a finger or the mouse on the screen: the cruiser follows it and a tap
  // serves; a portal tapped is zapped
  const where = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, r };
  };
  const pointerDown = (e) => {
    if (phaseRef.current !== 'play') return;
    const p = where(e);
    if (game === 'cabinet1') {
      aim.current = p.x;
      presses.current.push({ launch: true });
      canvas.current.setPointerCapture?.(e.pointerId);
    } else {
      const { w, h, dpr } = size.current;
      const cell = cellAt(p.x * p.r.width * dpr, p.y * p.r.height * dpr, w, h);
      if (cell != null) presses.current.push({ zap: cell });
    }
  };
  const pointerMove = (e) => {
    if (game === 'cabinet1' && aim.current != null) aim.current = where(e).x;
  };
  const pointerUp = () => {
    aim.current = null;
  };

  // the frame: a controller, the fixed steps, the drawing
  const tick = useCallback(
    (ms) => {
      clock.current += Math.min(0.1, ms / 1000);
      const pad = episode.read(phaseRef.current === 'play');
      const pressed = padEdges(pad, padWas.current);
      padWas.current = pad ?? {};
      const p = phaseRef.current;
      const act = padFor(p, pressed, !settledRef.current);
      if (act === 'start') start();
      else if (act === 'again') again();
      else if (act === 'leave') leave();
      else if (act === 'pause') setPhase('paused');
      else if (act === 'play') setPhase('play');
      if (p === 'play' && act !== 'pause') {
        const fromPad = padInput(game, pad, act ? {} : pressed, cursor.current);
        cursor.current = fromPad.cursor;
        if (fromPad.input.launch || fromPad.input.zap != null) presses.current.push(fromPad.input);
        acc.current += Math.min(0.1, ms / 1000);
        const steps = [];
        while (acc.current >= STEP && steps.length < MAX_STEPS) {
          const one = presses.current.shift() ?? {};
          const move = heldMove(held.current) || fromPad.input.move || 0;
          steps.push({ ...one, ...(move && { move }), ...(aim.current != null && { aim: aim.current }) });
          acc.current -= STEP;
        }
        if (steps.length) advance(steps);
      }
      paint();
    },
    [advance, again, game, leave, paint, start, episode],
  );
  useFrameLoop(tick, true);

  // (the checks drive it, as they do Plumbus Smash’s)
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    window.__CABINET__ = {
      game,
      get state() {
        return run.current;
      },
      get phase() {
        return phaseRef.current;
      },
      set(g) {
        run.current = g;
        shown.current = def.drawn(g);
        setView(g);
      },
      step: (input = {}) => advance([input]),
    };
    return () => {
      delete window.__CABINET__;
    };
  }, [advance, def, game]);

  const lives = Array.from({ length: def.lives }, (_, i) => i < view.lives);
  const mult = game === 'cabinet3' ? multOf(view.streak) : 1;
  return (
    <div ref={episode.root} className="cabinet arcade" data-pad-game-owner={phase === 'play' || undefined} role="group" aria-label={cab.name} data-owns-escape="" data-phase={phase} data-game={game}>
      <button type="button" className="btn btn-ghost btn-sm cabinet-leave" onClick={leave}>
        <RiCloseLine aria-hidden="true" /> Leave
      </button>
      <div className="cabinet-screen arcade-screen">
        <div className="cabinet-hud" aria-live="polite">
          <span>
            Score <b>{score(view.score)}</b>
          </span>
          {game === 'cabinet1' ? <span>Wave {view.wave}</span> : <span className="arcade-mult" data-on={mult > 1 || undefined}>×{mult}</span>}
          <span>High score {score(view.target - 1)}</span>
          <span className="cabinet-lives" aria-label={`${view.lives} of ${def.lives} lives`}>
            {lives.map((on, i) => (
              <span key={i} data-off={!on || undefined}>
                ♥
              </span>
            ))}
          </span>
        </div>
        <canvas ref={canvas} className="arcade-canvas" aria-hidden="true" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} />
      </div>
      {phase === 'intro' && (
        <div className="cabinet-card">
          <div>
            <h2>{cab.name}</h2>
            {line && <p className="cabinet-colour">{line}</p>}
            <p>Rick’s bet: beat {score(view.target - 1)}.</p>
            <p>{def.how}</p>
            <p className="cabinet-keys">{touch ? def.touch : def.keys}</p>
            <button type="button" className="btn btn-primary" onClick={start} autoFocus>
              Start
            </button>
            <button type="button" className="btn btn-ghost" onClick={leave}>
              Leave
            </button>
          </div>
        </div>
      )}
      {phase === 'paused' && (
        <div className="cabinet-card">
          <div>
            <h2>Paused</h2>
            <button type="button" className="btn btn-primary" onClick={start} autoFocus>
              Play on
            </button>
            <button type="button" className="btn btn-ghost" onClick={leave}>
              Leave
            </button>
          </div>
        </div>
      )}
      {(phase === 'won' || phase === 'lost') && (
        <div className="cabinet-card" data-settling={!settled || undefined}>
          <div>
            <h2>{phase === 'won' ? 'High score' : cab.name}</h2>
            <p>{phase === 'won' ? `${score(view.score)}. Rick’s bet is good.` : `Game over at ${score(view.score)}.`}</p>
            {phase === 'won' && record && <p className="cabinet-best">{record}</p>}
            <button type="button" className="btn btn-primary" onClick={phase === 'won' ? leave : again} autoFocus>
              {phase === 'won' ? 'Leave' : 'Again'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={phase === 'won' ? again : leave}>
              {phase === 'won' ? 'Again' : 'Leave'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
