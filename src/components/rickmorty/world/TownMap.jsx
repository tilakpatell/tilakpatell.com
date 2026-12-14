import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RiCheckLine, RiCloseLine } from 'react-icons/ri';
import { useFrameLoop } from '../../../lib/hooks';
import { drawTownMap } from './mapDraw';
import { WHERE, legendOf } from './mapLook';
import './townmap.css';

// The town map: N, or a tap on the corner map, opens Rick's scanner over
// the whole of C-137's town (./mapDraw.js's drawTownMap): every street,
// house and shop named, Morty and the cruiser where they are, the Mega Seed
// rush's seeds while one runs, and every game in C-137 marked, with the list
// of them beside it by where each is (./mapLook.js's legendOf), ticked as
// they're done. Pointing at one on the list rings it on the map. It holds the
// world while it's open, as the list of things to do does; Esc, N or the
// button shut it.
//
// <TownMap sim={ref} done={ids} onClose={() => …} />   sim: RmWorld's sim, read every frame

export default function TownMap({ sim, done = [], onClose }) {
  const canvas = useRef(null);
  const close = useRef(null);
  const scale = useRef(1);
  const [focus, setFocus] = useState(null);
  const focusRef = useRef(focus);
  focusRef.current = focus;
  const rows = legendOf(done);
  const area = sim.current?.area;
  const away = area && area !== 'street';

  // the canvas in its own pixels, kept to its box
  useEffect(() => {
    const c = canvas.current;
    if (!c) return undefined;
    const fit = () => {
      const r = c.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      scale.current = dpr * Math.max(0.6, Math.min(1.6, Math.min(r.width, r.height) / 520));
      c.width = Math.max(1, Math.round(r.width * dpr));
      c.height = Math.max(1, Math.round(r.height * dpr));
    };
    fit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(c);
    return () => ro?.disconnect();
  }, []);

  const clock = useRef(0);
  const tick = useCallback(
    (ms) => {
      clock.current += ms / 1000;
      const s = sim.current;
      if (s) drawTownMap(canvas.current, s, s.goal ?? null, clock.current, done, { focus: focusRef.current, scale: scale.current });
    },
    [sim, done],
  );
  useFrameLoop(tick, true);

  // Esc or N shuts it; the focus goes to its button and back where it was after
  useEffect(() => {
    const before = document.activeElement;
    close.current?.focus({ preventScroll: true });
    const key = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape' || e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, [onClose]);

  return createPortal(
    <div className="rm-townmap" role="dialog" aria-modal="true" aria-labelledby="rm-townmap-title">
      <div className="rm-townmap-map">
        <canvas ref={canvas} aria-hidden="true" />
        {away && <p className="rm-townmap-away">Morty’s in {WHERE[area] ?? 'another place'} right now.</p>}
      </div>
      <aside className="rm-townmap-side">
        <header className="rm-townmap-head">
          <div>
            <p className="rm-townmap-kicker">Rick’s scanner · Dimension C-137</p>
            <h2 id="rm-townmap-title">The town map</h2>
          </div>
          <button ref={close} type="button" className="rm-btn rm-btn-ghost rm-townmap-close" onClick={onClose}>
            <RiCloseLine aria-hidden="true" /> Close <kbd className="hud-cap rm-key">N</kbd>
          </button>
        </header>
        <p className="rm-townmap-lede">
          Every game in C-137, and where it is. <span className="rm-townmap-tag">2D</span> on a screen, <span className="rm-townmap-tag">3D</span> out in the world.
        </p>
        {rows.map((r) => (
          <section key={r.area} className="rm-townmap-group">
            <h3>{r.where}</h3>
            <ul>
              {r.games.map((g) => (
                <li key={g.id}>
                  <button type="button" className="rm-townmap-game" data-done={g.done || undefined} aria-pressed={focus === g.id} onMouseEnter={() => setFocus(g.id)} onFocus={() => setFocus(g.id)} onClick={() => setFocus((f) => (f === g.id ? null : g.id))}>
                    <span className="rm-townmap-name">{g.name}</span>
                    <span className="rm-townmap-tag">{g.kind}</span>
                    {g.done && <RiCheckLine className="rm-townmap-tick" aria-label="done" />}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </aside>
    </div>,
    document.body,
  );
}
