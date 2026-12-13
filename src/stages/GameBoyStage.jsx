import { useCallback, useEffect, useRef, useState } from 'react';
import { local, useFrameLoop, useInView, useMediaQuery, useReducedMotion } from '../lib/hooks';
import { useAchievements } from '../components/Achievements';
import { H, W } from './gb/font';
import { newConsole, renderConsole, stepConsole } from './gb/console';
import { createGameBoyPad, GB_BUTTONS } from './gb/pad';
import { readPad } from '../components/games/pad';
import './stages.css';
import { capturePointer } from '../lib/pointer';

// A DMG-style handheld with a cartridge of three games: Super Tilak Land (a
// Mario-style platformer), Block Drop and Snake. Every control works — the
// D-pad and A/B can be held, by touch or keyboard.

const KEYS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  z: 'a',
  ' ': 'a',
  k: 'a',
  x: 'b',
  j: 'b',
  Enter: 'start',
  Shift: 'select',
  Backspace: 'select',
};
const BUTTONS = GB_BUTTONS;
const BEST = 'tp-gb-best'; // each game's top score, kept between visits
const PALETTE = 'tp-gb-palette';

// The handheld turns a few degrees to face the pointer, as if picked up, and
// the light slides across its plastic. It squares up to be played (focus) and
// when the pointer leaves, so the screen and buttons sit still and crisp under
// input. Mouse and trackpad only, never with reduced motion, and nothing runs
// while the pointer is elsewhere.
function useTilt(ref, { on, flat }) {
  const flatRef = useRef(flat);
  flatRef.current = flat;
  useEffect(() => {
    const el = ref.current;
    if (!el || !on || !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return undefined;
    let raf = 0;
    let x = 0;
    let y = 0;
    const draw = () => {
      raf = 0;
      if (flatRef.current) return;
      const r = el.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, (x - r.left) / (r.width / 2) - 1));
      const ny = Math.max(-1, Math.min(1, (y - r.top) / (r.height / 2) - 1));
      // where the pointer is over it, -1 to 1; the CSS turns it into the
      // tilt, the sheen and the shadow (.gb[data-tilt] in stages.css)
      el.style.setProperty('--gb-nx', nx.toFixed(3));
      el.style.setProperty('--gb-ny', ny.toFixed(3));
      el.dataset.tilt = '';
    };
    const move = (e) => {
      if (e.pointerType === 'touch') return;
      x = e.clientX;
      y = e.clientY;
      raf ||= requestAnimationFrame(draw);
    };
    const leave = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      delete el.dataset.tilt;
    };
    el.addEventListener('pointermove', move, { passive: true });
    el.addEventListener('pointerleave', leave);
    return () => {
      leave();
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, [ref, on]);
  // squaring up to be played
  useEffect(() => {
    if (flat && ref.current) delete ref.current.dataset.tilt;
  }, [ref, flat]);
}

export default function GameBoyStage({ compact = false }) {
  const canvasRef = useRef(null);
  const deviceRef = useRef(null);
  const sys = useRef(null);
  if (!sys.current) sys.current = newConsole({ start: compact ? 'attract' : 'boot', best: local.get(BEST, {}), palette: local.get(PALETTE, 'color') });
  const input = useRef({ pressed: new Set(), ...Object.fromEntries(BUTTONS.map((b) => [b, false])) });
  const sources = useRef(Object.fromEntries(BUTTONS.map((b) => [b, new Set()])));
  const [viewRef, inView] = useInView({ rootMargin: '0px' });
  const reduced = useReducedMotion();
  const [started, setStarted] = useState(!reduced);
  const [held, setHeld] = useState({});
  const [focused, setFocused] = useState(false);
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)');
  const { unlock } = useAchievements();
  const events = useRef({});
  events.current.coin = (n) => n >= 10 && unlock('player');
  events.current.win = () => unlock('castle');
  events.current.tetris = () => unlock('tetris');
  events.current.best = (best) => local.set(BEST, best);
  events.current.palette = (p) => local.set(PALETTE, p);

  const running = inView && started;
  useTilt(deviceRef, { on: !reduced, flat: focused });

  const draw = useCallback(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) renderConsole(ctx, sys.current);
  }, []);

  useFrameLoop((dt) => {
    stepConsole(sys.current, Math.min(dt, 50) / 1000, input.current, events.current);
    input.current.pressed.clear();
    draw();
  }, running);

  useEffect(() => {
    if (!running) draw();
  }, [running, draw]);

  const press = useCallback(
    (key, down, source = 'pointer') => {
      const st = input.current;
      const from = sources.current[key];
      if (down) from.add(source);
      else from.delete(source);
      const isDown = from.size > 0;
      if (st[key] === isDown) return;
      if (isDown) st.pressed.add(key);
      st[key] = isDown;
      setHeld((h) => ({ ...h, [key]: isDown }));
      if (isDown) setStarted(true);
    },
    [],
  );

  const releaseAll = () => BUTTONS.forEach((b) => {
    for (const source of [...sources.current[b]]) press(b, false, source);
  });

  useEffect(() => {
    if (!focused || !inView) return undefined;
    const sample = createGameBoyPad();
    let wasExit = Boolean(readPad()?.r3);
    const tick = () => {
      const pad = readPad();
      const el = deviceRef.current;
      const covered = [...document.querySelectorAll('[aria-modal="true"], dialog[open], #guide-panel, [data-pad-menu]')]
        .some((dialog) => dialog.getClientRects().length && !dialog.contains(el));
      const active = !document.hidden && (!document.hasFocus || document.hasFocus()) && Boolean(el?.contains(document.activeElement)) && !covered;
      const buttons = sample(pad, active);
      for (const key of BUTTONS) press(key, buttons[key], 'pad');
      const exit = Boolean(pad?.r3);
      if (active && exit && !wasExit) document.activeElement?.blur?.();
      wasExit = exit;
    };
    tick();
    const timer = setInterval(tick, 50);
    return () => {
      clearInterval(timer);
      for (const key of BUTTONS) press(key, false, 'pad');
    };
  }, [focused, inView, press]);

  const onKey = (down) => (e) => {
    const k = KEYS[e.key] || KEYS[e.key.toLowerCase?.()];
    if (!k) return;
    e.preventDefault();
    if (down && e.repeat) return;
    press(k, down, 'keyboard');
  };

  // pointer helpers: hold while pressed, release on up/leave/cancel
  const hold = (key) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      deviceRef.current?.focus({ preventScroll: true });
      capturePointer(e);
      press(key, true);
    },
    onPointerUp: () => press(key, false),
    onPointerCancel: () => press(key, false),
    onLostPointerCapture: () => press(key, false),
    onContextMenu: (e) => e.preventDefault(),
  });

  return (
    <div ref={viewRef} className={`flex flex-col items-center ${compact ? 'gap-3' : 'gap-5 py-4 sm:py-6'}`}>
      <div
        ref={deviceRef}
        className={`gb ${compact ? 'gb-compact' : ''}`}
        tabIndex={0}
        role="application"
        aria-label="Game Boy with three playable games. Arrow keys move, Z or Space is A, X is B, Enter is Start, Shift is Select."
        onKeyDown={onKey(true)}
        onKeyUp={onKey(false)}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          if (e.currentTarget.contains(e.relatedTarget)) return;
          setFocused(false);
          releaseAll();
        }}
        onPointerDown={() => deviceRef.current?.focus({ preventScroll: true })}
      >
        <div className="gb-grooves" aria-hidden="true" />
        <div className="gb-bezel">
          <div className="gb-bezel-label" aria-hidden="true">
            <span className="gb-rule" />
            <span>DOT MATRIX · LR35902 CORE</span>
            <span className="gb-rule" />
          </div>
          <div className="gb-led" aria-hidden="true">
            <i data-on={running ? 'true' : 'false'} />
            <span>POWER</span>
          </div>
          <div className="gb-screen">
            <canvas ref={canvasRef} width={W} height={H} />
            {!started && (
              <button type="button" className="gb-start-overlay" onClick={() => setStarted(true)}>
                Press start
              </button>
            )}
          </div>
        </div>
        <p className="gb-brand" aria-hidden="true">
          Tilak <span>TP-01</span>
        </p>
        <div className="gb-controls">
          <div className="gb-dpad" data-held={['up', 'down', 'left', 'right'].filter((d) => held[d]).join(' ')}>
            <span className="gb-dpad-h" aria-hidden="true" />
            <span className="gb-dpad-v" aria-hidden="true" />
            <button type="button" className="gb-dpad-btn gb-up" aria-label="Up" {...hold('up')} />
            <button type="button" className="gb-dpad-btn gb-down" aria-label="Down" {...hold('down')} />
            <button type="button" className="gb-dpad-btn gb-left" aria-label="Left" {...hold('left')} />
            <button type="button" className="gb-dpad-btn gb-right" aria-label="Right" {...hold('right')} />
          </div>
          <div className="gb-ab">
            <button type="button" className="gb-btn" data-held={held.b ? 'true' : 'false'} aria-label="B" {...hold('b')}>
              <span>B</span>
            </button>
            <button type="button" className="gb-btn gb-btn-a" data-held={held.a ? 'true' : 'false'} aria-label="A" {...hold('a')}>
              <span>A</span>
            </button>
          </div>
        </div>
        <div className="gb-pills">
          <button type="button" aria-label="Select" data-held={held.select ? 'true' : 'false'} {...hold('select')}>
            <i />
            <span>Select</span>
          </button>
          <button type="button" aria-label="Start" data-held={held.start ? 'true' : 'false'} {...hold('start')}>
            <i />
            <span>Start</span>
          </button>
        </div>
        <div className="gb-speaker" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <i key={i} />
          ))}
        </div>
      </div>
      <p className="mono max-w-sm text-center text-sm leading-relaxed text-muted">
        {touch ? (
          <>Hold the D-pad to move, A to jump and B to run (or throw fire). Start picks a game; Select opens the menu.</>
        ) : focused ? (
          <>← → move · Z / Space = A · X = B · Enter = Start · Shift = Select. Controller: sticks or cross, A/B, Start/View; press R3 to leave the handheld.</>
        ) : (
          <>Click the Game Boy to play with your keyboard, or use the buttons. Start picks a game.</>
        )}
      </p>
    </div>
  );
}
