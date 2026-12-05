// Smoke rings to blow while a Middle-earth world gets ready (the pastime on
// its loading veil: the Road's, Hobbiton's). A pipe at the foot of the box:
// hold Space, or press and hold the pipe, and let go to blow a ring; the
// longer the puff the bigger and slower it is, and a quick small one sent
// up after it goes through it. The rules are smokeRules.js. Each ring rises
// by a CSS animation the compositor runs, so it keeps moving while the page
// is busy building the world; the through is told when the rules say it
// happens, not looked for in the drawing.
//
// <SmokeRings active={!on} />   (`active`: while the veil is up; its keys are let go after)

import { useCallback, useEffect, useRef, useState } from 'react';
import { useMediaQuery, useReducedMotion } from '../../lib/hooks';
import { RINGS, blow, newRings, ringOf } from './smokeRules';
import './smokeRings.css';

const ORIGIN = 44; // px: the bowl's rim over the box's foot (the pipe drawn 1:1)
const CLEAR = 12; // px kept clear at the top
const FLASH = 900; // ms a through is shown
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

// (Space on another control is that control's: the veil's Go in anyway, a link)
const elsewhere = (target, box) => Boolean(target?.closest?.('button, a, input, textarea, select, [contenteditable="true"]')) && !box?.contains(target);

export default function SmokeRings({ active = true }) {
  const reduced = useReducedMotion();
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)');
  const box = useRef(null);
  const state = useRef(newRings());
  const [drawn, setDrawn] = useState([]); // [{ id, w, rise, grow, life }]: px, measured as each was blown
  const [blown, setBlown] = useState(0);
  const [through, setThrough] = useState(0);
  const [flashes, setFlashes] = useState([]);
  const [puffing, setPuffing] = useState(false);
  const since = useRef(null); // s the puff began
  const ids = useRef(0);
  const timers = useRef(new Set());

  const later = useCallback((ms, fn) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
  }, []);
  useEffect(() => {
    const all = timers.current;
    return () => {
      for (const t of all) clearTimeout(t);
      all.clear();
    };
  }, []);

  const start = useCallback(() => {
    if (since.current != null) return;
    since.current = now();
    setPuffing(true);
  }, []);
  const end = useCallback(() => {
    if (since.current == null) return;
    const at = now();
    const ring = ringOf(++ids.current, at, at - since.current);
    since.current = null;
    setPuffing(false);
    const el = box.current;
    const W = el?.clientWidth || 360;
    const H = Math.max(1, (el?.clientHeight || 170) - ORIGIN - CLEAR);
    const next = blow(state.current, ring);
    state.current = next;
    const it = { id: ring.id, w: ring.w0 * W, rise: ring.speed * ring.life * H, grow: (ring.w0 + RINGS.grow * ring.life) / ring.w0, life: ring.life };
    setDrawn((d) => [...d.filter((x) => next.rings.some((r) => r.id === x.id)), it]);
    setBlown(next.blown);
    // (each through told at its moment, where it happens)
    for (const th of next.threads) {
      later(Math.max(0, (th.t - now()) * 1000), () => {
        const key = `${th.a}-${th.b}`;
        setThrough((n) => n + 1);
        setFlashes((f) => [...f, { key, y: th.y * H }]);
        later(FLASH, () => setFlashes((f) => f.filter((x) => x.key !== key)));
      });
    }
  }, [later]);

  // Space, held and let go, while the veil is up
  useEffect(() => {
    if (!active || reduced || typeof window === 'undefined') return undefined;
    const down = (e) => {
      if (e.code !== 'Space' || elsewhere(e.target, box.current)) return;
      e.preventDefault();
      if (!e.repeat) start();
    };
    const up = (e) => {
      if (e.code !== 'Space' || elsewhere(e.target, box.current)) return;
      e.preventDefault();
      end();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      since.current = null;
    };
  }, [active, reduced, start, end]);

  // (rings rising are motion: under reduced motion the veil has its bar alone)
  if (reduced) return null;
  return (
    <div className="smoke" role="group" aria-label="Smoke rings, while the world gets ready">
      <div className="smoke-box" ref={box} style={{ '--origin': `${ORIGIN}px` }}>
        {drawn.map((r) => (
          <span key={r.id} className="smoke-ring" style={{ '--w': `${r.w.toFixed(1)}px`, '--rise': `${(-r.rise).toFixed(1)}px`, '--grow': r.grow.toFixed(3), '--life': `${r.life.toFixed(2)}s` }} />
        ))}
        {flashes.map((f) => (
          <span key={f.key} className="smoke-through" style={{ '--y': `${f.y.toFixed(1)}px` }}>
            Through
          </span>
        ))}
        {puffing && <span className="smoke-puff" style={{ '--full': `${RINGS.full}s` }} />}
        <button
          type="button"
          className={`smoke-pipe ${puffing ? 'is-puffing' : ''}`.trim()}
          aria-label="Blow a smoke ring: hold, then let go"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            start();
          }}
          onPointerUp={end}
          onPointerCancel={end}
          onLostPointerCapture={end}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => e.key === 'Enter' && !e.repeat && start()}
          onKeyUp={(e) => e.key === 'Enter' && end()}
        >
          <svg viewBox="0 0 240 70" width="240" height="70" aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id="smoke-bowl" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#8a5d36" />
                <stop offset="1" stopColor="#4a2f1b" />
              </linearGradient>
            </defs>
            <path d="M14 51 C48 47 84 47 112 49" fill="none" stroke="#5b3b22" strokeWidth="3.4" strokeLinecap="round" />
            <path d="M20 49.6 C50 46.2 84 46.2 110 47.8" fill="none" stroke="#9a7048" strokeWidth="0.9" strokeLinecap="round" opacity="0.7" />
            <path d="M10 51.4 L22 50.4" fill="none" stroke="#2a1d12" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M107 26 L133 26 L130 49 Q120 60 110 49 Z" fill="url(#smoke-bowl)" />
            <ellipse cx="120" cy="26" rx="13" ry="3.4" fill="#2b1d12" />
            <ellipse className="smoke-ember" cx="120" cy="26.6" rx="9" ry="2.1" fill="#ff9a3c" />
          </svg>
        </button>
      </div>
      <p className="smoke-say">
        {touch ? (
          'Hold the pipe and let go: a smoke ring. Send a quick one through a slow one.'
        ) : (
          <>
            <kbd className="hud-cap">Space</kbd> Hold and let go: a smoke ring. Send a quick one through a slow one.
          </>
        )}
        {blown > 0 && (
          <span className="smoke-count">
            {' '}
            Rings {blown} · through {through}
          </span>
        )}
      </p>
    </div>
  );
}
