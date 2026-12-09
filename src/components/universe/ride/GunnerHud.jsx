import { useEffect, useState } from 'react';
import TouchButton from '../../../runtime/hud/TouchButton.jsx';
import { MOUNTS } from '../../../lib/flight/turret';
import './ride.css';

// The gunner's first-person HUD (the design's B6,
// docs/superpowers/specs/2026-12-09-ship-interiors-and-crewed-ships-design.md),
// and the pilot's line about their gunner. Drawn once; ride.js's place()
// writes what changes straight into it through `hudRef`, as the flight HUD
// is written: data-on (seated as a gunner), data-pilot (flying with one),
// data-kind (the ship: which sight), data-state (ready, target, blocked,
// locked), data-zoom, data-locked (the pointer's taken), data-jump, data-hit,
// data-kill, and --heat, --yaw (where the guns point round the ship) and
// --shield. Its buttons say what they want as a `tp:gunner` window event
// ({ what: 'fire' | 'zoom' | 'pick' | 'leave', on }), which ride.js hears.
//
// The sight is each station's own: the Falcon's square crosshair, Artoo's
// round scope, the cruiser's green ring, the RV's iron sight.

export const say = (what, on = true) => window.dispatchEvent(new CustomEvent('tp:gunner', { detail: { what, on } }));

// the part of the circle round the ship a turret can't reach (the RV's,
// behind it), as an SVG path on a dial of radius `r`, 0 at the top and
// growing to the left as a yaw does
export function blockedWedge(arc, r = 26) {
  if (!arc?.yaw) return null;
  const [lo, hi] = arc.yaw;
  const pt = (a) => [(-Math.sin(a) * r).toFixed(2), (-Math.cos(a) * r).toFixed(2)];
  const [x0, y0] = pt(hi);
  const [x1, y1] = pt(lo + Math.PI * 2);
  const large = Math.PI * 2 - (hi - lo) > Math.PI ? 1 : 0;
  // (a growing yaw turns the dial anticlockwise on screen: the sweep flag 0)
  return `M0 0 L${x0} ${y0} A${r} ${r} 0 ${large} 0 ${x1} ${y1} Z`;
}

export default function GunnerHud({ hudRef }) {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    const q = window.matchMedia?.('(pointer: coarse)');
    setTouch(Boolean(q?.matches));
  }, []);
  return (
    <div ref={hudRef} className="gunner-hud" data-on="false" data-pilot="false" data-state="ready">
      <p className="gunner-crew" data-g="crew" />
      <div className="gunner-view">
        <p className="gunner-who">
          <b data-g="who" />
          <span data-g="pilot" />
        </p>
        <div className="gunner-sight" aria-hidden="true">
          <svg viewBox="-60 -60 120 120" focusable="false">
            <circle className="gunner-heat-track" r="46" />
            <circle className="gunner-heat" r="46" transform="rotate(-90)" />
            <g className="gunner-reticle" data-for="falcon">
              <rect x="-14" y="-14" width="28" height="28" />
              <path d="M-30 0H-18M18 0H30M0 -30V-18M0 18V30" />
            </g>
            <g className="gunner-reticle" data-for="xwing">
              <circle r="22" />
              <path d="M-22 0H-8M8 0H22M0 -22V-8M0 8V22" />
              <circle r="2" />
            </g>
            <g className="gunner-reticle" data-for="cruiser">
              <circle r="16" />
              <circle r="9" />
              <circle r="1.6" />
            </g>
            <g className="gunner-reticle" data-for="rv">
              <path d="M-26 10H-6V2H6V10H26" />
              <path d="M0 -8V-2" />
              <circle cy="-10" r="2" />
            </g>
          </svg>
          <span className="gunner-flag" data-for="blocked">Blocked</span>
          <span className="gunner-flag" data-for="locked">Venting</span>
          <span className="gunner-hitmark" />
        </div>
        <div className="gunner-lead" data-g="lead" hidden />
        <div className="gunner-lock" data-g="lock" hidden>
          <b />
        </div>
        <div className="gunner-arc" aria-hidden="true">
          <svg viewBox="-32 -32 64 64" focusable="false">
            <circle r="26" />
            {Object.entries(MOUNTS).map(([kind, m]) => {
              const d = blockedWedge(m.arc);
              return d ? <path key={kind} className="gunner-arc-blocked" data-for={kind} d={d} /> : null;
            })}
            <path className="gunner-arc-ship" d="M0 -9 L5 7 L0 4 L-5 7 Z" />
            <path className="gunner-arc-needle" d="M0 0 V-24" />
          </svg>
        </div>
        <div className="gunner-shield">
          <span>Shields</span>
          <i />
        </div>
        <p className="gunner-kill">Kill</p>
        <p className="gunner-jumping">Jumping</p>
        <p className="gunner-hint">{touch ? 'Drag to aim' : 'Click to take the guns · right button to zoom · T target'}</p>
        <button type="button" className="gunner-leave" onClick={() => say('leave')}>
          <kbd>Esc</kbd> Leave the seat
        </button>
        {touch && (
          <div className="gunner-touch">
            <TouchButton size={52} onPress={() => say('pick')}>Target</TouchButton>
            <TouchButton size={52} onPress={() => say('zoom', true)} onRelease={() => say('zoom', false)}>Zoom</TouchButton>
            <TouchButton size={76} onPress={() => say('fire', true)} onRelease={() => say('fire', false)}>Fire</TouchButton>
          </div>
        )}
      </div>
    </div>
  );
}
