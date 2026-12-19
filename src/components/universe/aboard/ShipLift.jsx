// Leave the map and the walking body parked by the lift while the pilot
// explores the Star Destroyer’s decks: bridge, passage, battery, flight control
// and hangar. A native modal dialog keeps the map’s controls inert without
// custom focus traps. The scene tells the windows where she is as the lift is
// taken (ships/whereSheIs.js); the tour lets it go as it is disposed.
//
// One tour for the visit, where the tour gives a handle: `viewRef` is asked of
// Interior, and when it holds a `change(id)` a deck button goes there through
// it (its renderer, its built rooms and scans kept) behind a black veil, which
// lifts when the tour’s section says data-ready in the new room, or at
// VEIL_CAP_MS (shipSwitch.js’s veilLifts). Until Interior hands the handle over
// (wave 2, on #3477’s jumpTo), a deck is reached by mounting Interior again at
// it, at once and with no veil.
//
// And one tour across the lift's openings: Interior `aboard` takes the visit's
// one tour from runtime/imperial/tourPool.js and parks it as the dialog shuts
// (its frames stopped, its keys the map's again, its canvas out of the
// dialog), so opening the lift again, or mounting Interior again at another
// deck, draws at once in the context, renderer and rooms already made; a tour
// left parked five minutes, or the page gone, is let go.
//
// Wave 2 also takes these deck buttons away: #3477’s Interior has its own bar of
// compartments, and two bars of the same places is one too many. The lift then
// keeps what only it does (the launches onto the map, back to the command deck).

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Interior from '../../../runtime/imperial/Interior';
import { useReducedMotion } from '../../../lib/hooks';
import { letGo } from '../../../runtime/look';
import { BAY_SHIPS, ESCORT_WINGS } from './bayLaunch';
import { VEIL_CAP_MS, liftDeckOf, veilLifts } from './shipSwitch';
import './shipSwitch.css';
import './shipLift.css';

const FADE_MS = 180;

export default function ShipLift({ start = 'hangar', onLeave, onCommandDeck, onLaunchShip, onLaunchEscort }) {
  const dialog = useRef(null);
  const viewRef = useRef(null);
  const fade = useRef(0);
  const cap = useRef(0);
  const watch = useRef(null);
  const reduced = useReducedMotion();
  const initialDeck = liftDeckOf(start);
  // the deck the mounted tour was made at: it changes only where the tour gives no handle
  const [madeAt, setMadeAt] = useState(initialDeck);
  const [veiled, setVeiled] = useState(false);
  const [launchTray, setLaunchTray] = useState(false);
  const shown = useRef(initialDeck);

  const stopVeil = () => {
    clearTimeout(fade.current);
    clearTimeout(cap.current);
    watch.current?.disconnect();
    watch.current = null;
  };
  const liftVeil = () => {
    stopVeil();
    setVeiled(false);
  };

  const go = (deck) => {
    if (deck === shown.current) return;
    shown.current = deck;
    stopVeil();
    const view = viewRef.current;
    // no handle: the tour is made again at the deck, at once, behind no veil
    if (typeof view?.change !== 'function') {
      setVeiled(false);
      setMadeAt(deck);
      return;
    }
    if (reduced) {
      setVeiled(false);
      view.change(deck);
      return;
    }
    setVeiled(true);
    fade.current = setTimeout(() => {
      const section = dialog.current?.querySelector('.imperial-tour');
      const from = section?.dataset.room ?? '';
      view.change(deck);
      cap.current = setTimeout(liftVeil, VEIL_CAP_MS);
      if (!section || typeof MutationObserver !== 'function') return;
      const check = () => veilLifts({ ready: section.dataset.ready, room: section.dataset.room, from, to: deck }) && liftVeil();
      watch.current = new MutationObserver(check);
      watch.current.observe(section, { attributes: true, attributeFilter: ['data-ready', 'data-room'] });
      check();
    }, FADE_MS);
  };
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    goRef.current(liftDeckOf(start));
  }, [start]);

  const stopRef = useRef(stopVeil);
  stopRef.current = stopVeil;
  useEffect(() => () => stopRef.current(), []);

  useLayoutEffect(() => {
    const el = dialog.current;
    letGo(document); // (asked: no menu opens for it, runtime/look.js)
    el.showModal();
    return () => el.close();
  }, []);

  const handleLaunch = (kind) => {
    setLaunchTray(false);
    onLaunchShip?.(kind);
  };

  return (
    <dialog ref={dialog} className="imperial-lift" aria-label="Star Destroyer" onCancel={(e) => (e.preventDefault(), onLeave?.())}>
      <Interior key={madeAt} viewRef={viewRef} start={madeAt} aboard onLeave={onLeave} />
      <div className="ship-lift-fade" data-on={veiled} aria-hidden="true" />
      <div className="ship-lift-bar">
        {launchTray && (
          <div className="ship-switch-tray" role="group" aria-label="Launch craft from ventral bay" data-ship="destroyer" data-edge="doubled">
            <span className="ship-switch-tray-label">Launch into space:</span>
            {BAY_SHIPS.map((craft) => (
              <button
                key={craft.id}
                type="button"
                className="ship-switch-btn"
                data-accent="launch"
                onClick={() => handleLaunch(craft.id)}
              >
                {craft.short ?? craft.name}
              </button>
            ))}
            {onLaunchEscort && (
              <>
                <span role="separator" aria-orientation="vertical" className="ship-switch-sep" />
                {ESCORT_WINGS.map((wing) => (
                  <button
                    key={wing.id}
                    type="button"
                    className="ship-switch-btn"
                    data-accent="escort"
                    onClick={() => {
                      setLaunchTray(false);
                      onLaunchEscort(wing.id);
                    }}
                  >
                    {wing.short}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
        <div role="toolbar" {...{ focusgroup: 'toolbar wrap' }} aria-label="Star Destroyer ventral bay and exit" className="ship-switch-bar" data-ship="destroyer" data-edge="doubled">
          {(onLaunchShip || onLaunchEscort) && (
            <div role="group" aria-label="Launch bay" className="ship-switch-group">
              {onLaunchShip && (
                <button
                  type="button"
                  className="ship-switch-btn"
                  data-accent="launch"
                  aria-pressed={launchTray}
                  onClick={() => setLaunchTray((v) => !v)}
                >
                  Launch into space
                </button>
              )}
              {onLaunchEscort && (
                <button
                  type="button"
                  className="ship-switch-btn"
                  data-accent="escort"
                  onClick={() => onLaunchEscort('tie')}
                >
                  Scramble TIE wing
                </button>
              )}
            </div>
          )}
          <span role="separator" aria-orientation="vertical" className="ship-switch-sep" />
          <div role="group" aria-label="Return to flight" className="ship-switch-group">
            {onCommandDeck && (
              <button type="button" className="ship-switch-btn" onClick={onCommandDeck}>
                Command deck
              </button>
            )}
            <button type="button" className="ship-switch-btn" data-accent="bridge" onClick={onLeave}>
              <kbd className="hud-cap" aria-hidden="true">O</kbd>
              Back to flight
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
