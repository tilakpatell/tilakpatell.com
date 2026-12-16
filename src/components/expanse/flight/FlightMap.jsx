import { useCallback, useEffect, useRef, useState } from 'react';
import { far } from '../../../runtime/hud';
import { bearingOf, markersOf } from './mapRules';
import PlanetMap from './PlanetMap';
import './map.css';

// The flight's map: nothing over the picture till it is asked for. The full
// planet map (./PlanetMap) opens on M or the Menu's Map (`open`, held by the
// page), Esc closing it; a waypoint picked on it puts one line at the top's
// middle (which way and how far, written through refs ten times a second),
// cleared by its ×. No minimap: the owner had the flight's screen cleared
// (2026-12-15). The world gives the map, the ship
// and, where the shared world and the planet's life are on, its `pilots()`,
// `built()` and `occurrences()` lists; without them the map marks none.
//
//   <FlightMap spec source={() => world | null} open onOpenChange />
export default function FlightMap({ spec, source, open: controlledOpen, onOpenChange }) {
  const [waypoint, setWaypoint] = useState(null);
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next) => {
    const value = typeof next === 'function' ? next(open) : next;
    if (controlledOpen === undefined) setInternalOpen(value);
    onOpenChange?.(value);
  };
  const way = useRef(null);
  way.current = waypoint;
  const arrow = useRef(null);
  const dist = useRef(null);

  const markers = useCallback(
    (w) => markersOf({ spec, waypoint: way.current, pilots: w.pilots?.() ?? [], built: w.built?.() ?? [], occurrences: w.occurrences?.() ?? [] }),
    [spec],
  );

  // the waypoint's arrow and distance, ten times a second while there is one
  useEffect(() => {
    if (!waypoint) return undefined;
    const id = setInterval(() => {
      const ship = source()?.ship;
      if (!ship || !arrow.current || !dist.current) return;
      const b = bearingOf(ship, waypoint.at);
      arrow.current.style.transform = `rotate(${b.rel}rad)`;
      const text = far(b.dist);
      if (dist.current.textContent !== text) dist.current.textContent = text;
    }, 100);
    return () => clearInterval(id);
  }, [waypoint, source]);

  // M opens and closes the map (the guide says so: guide/pages.js), Esc
  // closes it; never while typing, nor with a modifier held (⌘M and the like
  // are the browser's)
  useEffect(() => {
    const key = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (e.code === 'KeyM' && !e.repeat) setOpen((o) => !o);
      else if (e.key === 'Escape' && open) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });

  const line = waypoint && (
    <p className="hud-chip fly-waypoint" role="status">
      <span className="fly-waypoint-arrow" ref={arrow} aria-hidden="true">
        ↑
      </span>
      <span className="fly-waypoint-name">{waypoint.name}</span>
      <span className="fly-waypoint-dist" ref={dist} />
      <button type="button" className="fly-waypoint-clear hit-pad" onClick={() => setWaypoint(null)} aria-label={`Clear the waypoint, ${waypoint.name}`}>
        ×
      </button>
    </p>
  );

  return (
    <>
      {line}
      {open && <PlanetMap spec={spec} source={source} markers={markers} waypoint={waypoint} onWaypoint={setWaypoint} onClose={() => setOpen(false)} />}
    </>
  );
}
