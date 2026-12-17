import { memo, useEffect, useState } from 'react';
import TouchButton from '../../../runtime/hud/TouchButton.jsx';
import { MOUNTS } from '../../../lib/flight/turret';
import { blockedWedge, say } from './hudBits';
import { FACES } from './pairs';
import Face from '../Faces.jsx';
import { legends } from '../../../lib/input/legend';
import './ride.css';

// The gunner's first-person HUD (the design's B6,
// docs/superpowers/specs/2026-12-09-ship-interiors-and-crewed-ships-design.md),
// and the pilot's line about their gunner. Drawn once; ride.js's place()
// writes what changes straight into it through `hudRef`, as the flight HUD
// is written: data-on (seated as a gunner), data-pilot (flying with one),
// data-kind (the ship: which sight), data-state (ready, target, blocked,
// locked), data-zoom, data-locked (the pointer's taken), data-jump, data-hit,
// data-kill, data-behind (something closing from behind), data-swap (none,
// asking: you've asked to change seats; asked: the other has), data-firing
// (to the pilot: their gunner's firing), and --heat, --yaw (where the guns
// point round the ship), --behind (the closing one's bearing, clockwise
// from the nose) and --shield. Its buttons say what they want as a
// `tp:gunner` window event ({ what: 'fire' | 'zoom' | 'pick' | 'swap' |
// 'leave', on }), which ride.js hears.
//
// Each face the crews have is drawn once in each place and the crew's
// shown, by the face it is rather than the ship, so a cruiser shows whichever
// of Rick and Morty is in each seat (pairs.js's pairFor): the pilot's to the
// gunner, the gunner's to the pilot (Faces.jsx). ride.js writes the face to
// show as each place's data-face (data-g "face": the gunner's, "pilotFace":
// the pilot's).
//
// The sight is each station's own: the Falcon's square crosshair, Artoo's
// round scope, the cruiser's green ring, the RV's iron sight.

function Faces({ of }) {
  return (
    <span className="gunner-faces" data-g={of}>
      {FACES.map((id) => (
        <span key={id} className="gunner-face" data-face={id}>
          <Face who={id} />
        </span>
      ))}
    </span>
  );
}

// the swap's button: what it does depends on who's asked (data-swap)
function SwapButton({ className, ask, take }) {
  return (
    <button type="button" className={className} onClick={() => say('swap')}>
      <kbd className="hud-cap gunner-key">C</kbd>{' '}
      <span data-when="none">{ask}</span>
      <span data-when="asking">Asked…</span>
      <span data-when="asked">{take}</span>
    </button>
  );
}

// (drawn once: it takes only its ref, so the map round it rendering again never draws it again, every face with it;
// the HUD's cost, combat UI)
export default memo(GunnerHud);

function GunnerHud({ hudRef }) {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    const q = window.matchMedia?.('(pointer: coarse)');
    setTouch(Boolean(q?.matches));
  }, []);
  return (
    <div ref={hudRef} className="gunner-hud" data-on="false" data-pilot="false" data-state="ready">
      <div className="gunner-crew">
        <Faces of="face" />
        <span data-g="crew" />
        <SwapButton className="gunner-swap" ask="Hand over the controls" take="Hand them over" />
      </div>
      <div className="gunner-mark" data-g="mark" hidden>
        <b data-g="markName" />
      </div>
      <div className="gunner-view">
        <div className="gunner-who">
          <Faces of="pilotFace" />
          <p>
            <b data-g="who" />
            <span data-g="pilot" />
          </p>
        </div>
        <p className="gunner-behind" role="status">
          <b data-g="behind" />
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
            <g className="gunner-reticle" data-for="destroyer">
              <path d="M-24 -24H-12M-24 -24V-12M24 -24H12M24 -24V-12M-24 24H-12M-24 24V12M24 24H12M24 24V12" />
              <path d="M-10 0H10M0 -10V10" />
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
            <path className="gunner-arc-behind" d="M0 -29 L4 -21 L-4 -21 Z" />
          </svg>
        </div>
        <div className="gunner-shield">
          <span>Shields</span>
          <i />
        </div>
        <p className="gunner-kill">Kill</p>
        <p className="gunner-jumping">Jumping</p>
        <p className="gunner-hint">{touch ? 'Drag to aim' : `Click to take the guns · right button to zoom · ${legends.keyCap('gunner', 'pick')} target · ${legends.keyCap('gunner', 'swap')} swap seats`}</p>
        <div className="gunner-seat">
          <button type="button" className="gunner-leave" onClick={() => say('leave')}>
            <kbd className="hud-cap gunner-key">Esc</kbd> Leave the seat
          </button>
          <SwapButton className="gunner-leave gunner-swap" ask="Ask for the controls" take="Take the controls" />
        </div>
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
