// Leave the map and the walking body parked by the lift while the pilot
// explores the Star Destroyer’s full hangar bay or command bridge. A native
// modal dialog keeps the map’s controls inert without custom focus traps.
// The scene tells the windows where she is as the lift is taken
// (ships/whereSheIs.js); the tour lets it go as it is disposed.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Interior from '../../../runtime/imperial/Interior';
import { letGo } from '../../../runtime/look';
import { BAY_SHIPS } from './bayLaunch';
import './shipSwitch.css';

export default function ShipLift({ start = 'hangar', onLeave, onLaunchShip, onLaunchEscort }) {
  const dialog = useRef(null);
  const [deckView, setDeckView] = useState(start === 'bridge' ? 'bridge' : 'hangar');
  const [launchTray, setLaunchTray] = useState(false);

  useEffect(() => {
    setDeckView(start === 'bridge' ? 'bridge' : 'hangar');
  }, [start]);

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
      <Interior key={deckView} start={deckView} aboard onLeave={onLeave} />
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
            <button
              type="button"
              className="ship-switch-btn"
              aria-pressed={deckView === 'hangar'}
              onClick={() => setDeckView('hangar')}
            >
              Hangar bay
            </button>
            <button
              type="button"
              className="ship-switch-btn"
              aria-pressed={deckView === 'bridge'}
              onClick={() => setDeckView('bridge')}
            >
              Command bridge
            </button>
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
