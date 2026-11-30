import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Film } from '../../runtime/hud';
import { stepWay } from './landChoice';
import '../../lib/bf2017/fonts.css';
import './landChoice.css';

// Which way down, asked as you land on a world bf2-web's engine plays or fly
// into it (./landChoice.js's landChoice; docs/decisions/2026-11-30-the-way-
// down-asks.md): Battlefront II and the open world side by side, each a tile
// with its film, what it is and what it needs. The tile the keys are on
// plays its film, the other shows its poster (one film moving, as on the
// game's own screen). ← → along the tiles, Enter to go, Esc to stay in
// orbit; Tab stays inside. A tile the keys move to, or a pointer rests on
// (DWELL: not one it merely crosses on its way to the other, nor the one that
// opened under it), is said to the page (onIntent), which fetches that side's
// code ahead and nothing of the other's. Drawn on the body, over the site's
// bar and the page's notices (the galaxy page stacks under them).
//
// <LandChoice choice={landChoice('hoth', { name: 'Hoth', runs })} onPick={(way) => …} onIntent={(way) => …} onClose={…} />

const DWELL = 140; // ms a pointer rests on a tile before it is meant

export default function LandChoice({ choice, onPick, onIntent = null, onClose }) {
  const { place, ways, first } = choice;
  const [at, setAt] = useState(first);
  const body = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  const intent = useRef(onIntent);
  intent.current = onIntent;
  // (the keys start on a tile; what had the focus has it back afterwards)
  useEffect(() => {
    const before = document.activeElement;
    body.current?.querySelector(`[data-way="${first}"]`)?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, [first]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      close.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const mean = (id) => {
    setAt(id);
    intent.current?.(ways.find((w) => w.id === id));
  };
  const dwell = useRef({ id: null, timer: 0 });
  useEffect(() => () => clearTimeout(dwell.current.timer), []);
  const rest = (id) => {
    if (dwell.current.id === id) return;
    clearTimeout(dwell.current.timer);
    setAt(id);
    dwell.current = { id, timer: setTimeout(() => intent.current?.(ways.find((w) => w.id === id)), DWELL) };
  };
  const unrest = () => {
    clearTimeout(dwell.current.timer);
    dwell.current = { id: null, timer: 0 };
  };
  const onKeyDown = (e) => {
    // (Enter held from the flight, where it lands: it opened this, and must not also pick the tile it starts on)
    if (e.key === 'Enter' && e.repeat) e.preventDefault();
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      const next = stepWay(ways, at, step);
      mean(next);
      body.current?.querySelector(`[data-way="${next}"]`)?.focus({ preventScroll: true });
    } else if (e.key === 'Tab') {
      // (a modal: Tab goes round what's in it)
      const all = [...(body.current?.querySelectorAll('button') ?? [])];
      const i = all.indexOf(document.activeElement);
      e.preventDefault();
      all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus({ preventScroll: true });
    }
  };

  const menu = (
    <div className="land-choice" role="dialog" aria-modal="true" aria-labelledby="land-choice-title">
      <div className="land-choice-body" ref={body} onKeyDown={onKeyDown}>
        <p className="land-choice-kicker">{place}</p>
        <h2 id="land-choice-title" className="land-choice-title">
          Choose your way down
        </h2>
        <ul className="land-choice-ways">
          {ways.map((w) => (
            <li key={w.id} className="land-way" data-on={w.id === at || undefined} data-cant={w.can ? undefined : ''}>
              <button type="button" className="land-way-card" data-way={w.id} onClick={() => onPick(w)} onPointerMove={() => rest(w.id)} onPointerLeave={unrest} onFocus={() => setAt(w.id)}>
                {w.id === at ? <Film film={w.film} className="land-way-film" /> : w.film && <img className="land-way-film land-way-still" src={w.film.poster} alt="" decoding="async" />}
                <span className="land-way-scrim" aria-hidden="true" />
                <span className="land-way-title">{w.title}</span>
                <span className="land-way-about">{w.about}</span>
                <span className="land-way-state">{w.state}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="land-choice-keys">
          <span className="land-choice-key">
            <kbd className="hud-cap">←</kbd>
            <kbd className="hud-cap">→</kbd> Choose
          </span>
          <span className="land-choice-key">
            <kbd className="hud-cap">Enter</kbd> Go down
          </span>
          <button type="button" className="land-choice-stay" onClick={onClose}>
            <kbd className="hud-cap">Esc</kbd> Stay in orbit
          </button>
        </p>
      </div>
    </div>
  );
  return typeof document === 'undefined' ? menu : createPortal(menu, document.body);
}
