// Leave the map and the walking body parked by the lift while the pilot
// explores the Star Destroyer’s decks: bridge, passage, battery, flight control
// and hangar. A native modal dialog keeps the map’s controls inert without
// custom focus traps. The scene tells the windows where she is as the lift is
// taken (ships/whereSheIs.js); the tour lets it go as it is disposed.
//
// One tour stays mounted for the whole visit: a deck button goes there through
// the mounted tour’s own change(id) (its renderer, its built rooms and scans kept),
// behind a 180 ms veil. `viewRef` is the handle the tour is asked for; until
// Interior hands it over, a deck is reached by making the tour again at it.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Interior from '../../../runtime/imperial/Interior';
import { useReducedMotion } from '../../../lib/hooks';
import { letGo } from '../../../runtime/look';
import { BAY_SHIPS } from './bayLaunch';
import { LIFT_DECKS, liftDeckOf } from './shipSwitch';
import './shipSwitch.css';

const FADE_MS = 180;

export default function ShipLift({ start = 'hangar', onLeave, onLaunchShip, onLaunchEscort }) {
  const dialog = useRef(null);
  const viewRef = useRef(null);
  const fade = useRef(0);
  const reduced = useReducedMotion();
  const [deckView, setDeckView] = useState(() => liftDeckOf(start));
  // the deck the mounted tour was made at: it changes only where the tour gives no handle
  const [madeAt, setMadeAt] = useState(deckView);
  const [veiled, setVeiled] = useState(false);
  const [launchTray, setLaunchTray] = useState(false);
  const shown = useRef(deckView);

  const go = (deck) => {
    if (deck === shown.current) return;
    shown.current = deck;
    setDeckView(deck);
    clearTimeout(fade.current);
    const change = () => {
      const view = viewRef.current;
      if (typeof view?.change === 'function') view.change(deck);
      else setMadeAt(deck);
      setVeiled(false);
    };
    if (reduced) return change();
    setVeiled(true);
    fade.current = setTimeout(change, FADE_MS);
  };
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    goRef.current(liftDeckOf(start));
  }, [start]);

  useEffect(() => () => clearTimeout(fade.current), []);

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
          <div className="ship-switch-tray" role="group" aria-label="Launch character ship from ventral bay">
            <span className="ship-switch-tray-label">Launch into universe map:</span>
            {BAY_SHIPS.map((craft) => (
              <button
                key={craft.id}
                type="button"
                className="ship-switch-btn"
                data-accent="launch"
                onClick={() => handleLaunch(craft.id)}
              >
                {craft.name}
              </button>
            ))}
          </div>
        )}
        <div role="toolbar" {...{ focusgroup: 'toolbar wrap' }} aria-label="Star Destroyer decks and launch" className="ship-switch-bar">
          <div role="group" aria-label="Decks" className="ship-switch-group">
            {LIFT_DECKS.map(({ id, label }) => (
              <button key={id} type="button" className="ship-switch-btn" aria-pressed={deckView === id} onClick={() => go(id)}>
                {label}
              </button>
            ))}
          </div>
          {(onLaunchShip || onLaunchEscort) && (
            <>
              <span role="separator" aria-orientation="vertical" className="ship-switch-sep" />
              <div role="group" aria-label="Launch bay" className="ship-switch-group">
                {onLaunchEscort && (
                  <button
                    type="button"
                    className="ship-switch-btn"
                    data-accent="escort"
                    onClick={() => onLaunchEscort('tie')}
                  >
                    Launch TIE wing
                  </button>
                )}
                {onLaunchShip && (
                  <button
                    type="button"
                    className="ship-switch-btn"
                    data-accent="launch"
                    aria-pressed={launchTray}
                    onClick={() => setLaunchTray((v) => !v)}
                  >
                    Launch ship
                  </button>
                )}
              </div>
            </>
          )}
          <span role="separator" aria-orientation="vertical" className="ship-switch-sep" />
          <button type="button" className="ship-switch-btn" onClick={onLeave}>
            Command deck
          </button>
        </div>
      </div>
    </dialog>
  );
}
