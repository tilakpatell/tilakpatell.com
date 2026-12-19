// Sleek thin-HUD quick-switch bar shown when aboard a ship interior, using the
// Star Destroyer’s tactical hologram console, or flying alongside your parked
// Star Destroyer flagship after launching from its ventral bay.
//
// Follows WAI-ARIA toolbar semantics (focusgroup + roving-tabindex fallback),
// 44 px coarse-pointer hit targets and zero backdrop-filter over 3D canvases.

import { useEffect, useRef, useState } from 'react';
import { shipAhead } from '../shipLoad';
import { actionsForState } from './shipSwitch';
import { pageAhead } from '../../../lib/pageAhead';
import './shipSwitch.css';

export default function ShipSwitchBar({
  kind,
  seat = 'chase',
  aboard = false,
  aboardRoom = null,
  shipLift = null,
  holoOpen = false,
  flagship = null,
  tactical = null,
  escortActive = 0,
  escortLastAt = -Infinity,
  now = 0,
  onStation,
  onSwitchShip,
  onLaunchShip,
  onLaunchEscort,
  onReturnFlagship,
  onCloseHolo,
  onFullBridge,
  onPrefetchBridge = pageAhead,
}) {
  const barRef = useRef(null);
  const [tray, setTray] = useState(null); // null | 'launch' | 'ships'
  const [statusNote, setStatusNote] = useState('');

  const model = actionsForState({
    kind,
    seat,
    aboard,
    aboardRoom,
    shipLift,
    flagship,
    tactical,
    escortActive,
    escortLastAt,
    now,
  });

  // Open the launch tray automatically when the visitor interacts with the tactical holotable.
  useEffect(() => {
    if (holoOpen && model?.canLaunch) setTray('launch');
    else if (!aboard) setTray(null);
  }, [holoOpen, aboard, model?.canLaunch]);

  // Roving tabindex fallback only when native HTML focusgroup is unavailable.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar || (typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype)) return undefined;
    const buttons = () => [...bar.querySelectorAll('button')];
    const sync = (activeEl) => {
      const list = buttons();
      list.forEach((b, i) => {
        b.tabIndex = activeEl ? (b === activeEl ? 0 : -1) : i === 0 ? 0 : -1;
      });
    };
    sync(null);
    const onFocusIn = ({ target }) => {
      if (target instanceof HTMLElement && buttons().includes(target)) sync(target);
    };
    const onKeyDown = (e) => {
      const list = buttons();
      const idx = list.indexOf(document.activeElement);
      if (idx < 0 || list.length === 0) return;
      const rtl = getComputedStyle(bar).direction === 'rtl';
      let next = -1;
      if (e.key === 'ArrowRight') next = (idx + (rtl ? -1 : 1) + list.length) % list.length;
      else if (e.key === 'ArrowLeft') next = (idx + (rtl ? 1 : -1) + list.length) % list.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = list.length - 1;
      if (next < 0) return;
      e.preventDefault();
      sync(list[next]);
      list[next].focus();
    };
    bar.addEventListener('focusin', onFocusIn);
    bar.addEventListener('keydown', onKeyDown);
    return () => {
      bar.removeEventListener('focusin', onFocusIn);
      bar.removeEventListener('keydown', onKeyDown);
    };
  }, [kind, aboard, aboardRoom, holoOpen, tray, flagship?.near]);

  if (!model) return null;

  // Compact flagship return bar while flying a launched TIE or character ship outside the Star Destroyer.
  if (!aboard && !holoOpen && model.flagship) {
    const dist = Number.isFinite(model.flagship.distance) ? `${Math.round(model.flagship.distance)} u` : '';
    const flagEscortReady = Boolean(model.escort?.ready);
    const flagEscortLabel = !model.escort
      ? 'Scramble TIE wing'
      : model.escort.reason === 'cooldown'
        ? `TIE wing (${Math.ceil(model.escort.remaining)} s)`
        : model.escort.reason === 'cap'
          ? 'TIE wings airborne'
          : 'Scramble TIE wing';
    return (
      <div className="ship-switch-host">
        <div
          ref={barRef}
          role="toolbar"
          {...{ focusgroup: 'toolbar wrap' }}
          aria-label="Flagship controls"
          className="ship-switch-bar"
          data-ship="destroyer"
          data-edge="doubled"
        >
          <span className="ship-switch-id">
            <span className="ship-switch-ship">Star Destroyer flagship</span>
            {dist && <span className="ship-switch-meta">{dist}</span>}
          </span>
          <span role="separator" aria-orientation="vertical" className="ship-switch-sep" />
          <div role="group" aria-label="Return to Star Destroyer" className="ship-switch-group">
            <button
              type="button"
              className="ship-switch-btn"
              data-accent="launch"
              onClick={() => {
                setStatusNote('Returning to the Star Destroyer');
                onReturnFlagship?.({ goInside: false });
              }}
            >
              {model.flagship.near ? (
                <>
                  <kbd className="hud-cap" aria-hidden="true">E</kbd>
                  Dock in Star Destroyer
                </>
              ) : (
                'Command Star Destroyer'
              )}
            </button>
            <button
              type="button"
              className="ship-switch-btn"
              data-accent="bridge"
              onClick={() => {
                setStatusNote('Boarding the Star Destroyer bridge');
                onReturnFlagship?.({ goInside: 'bridge' });
              }}
            >
              Board Bridge
            </button>
            <button
              type="button"
              className="ship-switch-btn"
              onClick={() => {
                setStatusNote('Boarding the Star Destroyer command deck');
                onReturnFlagship?.({ goInside: true });
              }}
            >
              Command deck
            </button>
            {onLaunchEscort && (
              <button
                type="button"
                className="ship-switch-btn"
                data-accent="escort"
                aria-disabled={!flagEscortReady || undefined}
                onClick={() => {
                  if (!flagEscortReady) return;
                  setStatusNote('Scrambling TIE escort wing from flagship');
                  onLaunchEscort('tie');
                }}
              >
                <kbd className="hud-cap" aria-hidden="true">Shift+1</kbd>
                {flagEscortLabel}
              </button>
            )}
          </div>
        </div>
        <p role="status" className="sr-only">{statusNote}</p>
      </div>
    );
  }

  if (!aboard && !holoOpen) return null;

  const escortReady = Boolean(model.escort?.ready);
  const escortLabel = !model.escort
    ? ''
    : model.escort.reason === 'cooldown'
      ? `TIE wing (${Math.ceil(model.escort.remaining)} s)`
      : model.escort.reason === 'cap'
        ? 'TIE wings airborne'
        : 'Launch TIE wing';

  return (
    <div className="ship-switch-host" data-aboard={aboard || undefined}>
      <div
        ref={barRef}
        role="toolbar"
        {...{ focusgroup: 'toolbar wrap' }}
        aria-label="Ship interior and launch controls"
        className="ship-switch-bar"
        data-ship={kind}
        data-edge={model.edge}
      >
        <span className="ship-switch-id">
          <span className="ship-switch-ship">{model.shipName}</span>
          <span className="ship-switch-meta">{model.roomLabel}</span>
          {model.canLaunch && (
            <span className="ship-switch-status" data-threat={tactical?.threat ?? 'calm'}>
              {model.statusLine}
            </span>
          )}
        </span>

        <span role="separator" aria-orientation="vertical" className="ship-switch-sep" />

        <div role="group" aria-label="Stations and views" className="ship-switch-group">
          {model.stations.map((st) => (
            <button
              key={st.id}
              type="button"
              className="ship-switch-btn"
              aria-pressed={st.active}
              onClick={() => {
                setStatusNote(`Switching to ${st.label}`);
                onStation?.(st);
              }}
            >
              {st.mode === 'chase' && <kbd className="hud-cap" aria-hidden="true">V</kbd>}
              {st.label}
            </button>
          ))}
        </div>

        {model.canLaunch && (
          <>
            <span role="separator" aria-orientation="vertical" className="ship-switch-sep" />
            <div role="group" aria-label="Launch bay" className="ship-switch-group">
              <button
                type="button"
                className="ship-switch-btn"
                data-accent="escort"
                aria-disabled={!escortReady || undefined}
                onClick={() => {
                  if (!escortReady) return;
                  setStatusNote('Launching Imperial TIE escort wing');
                  onLaunchEscort?.('tie');
                }}
              >
                {escortLabel}
              </button>
              <button
                type="button"
                className="ship-switch-btn"
                data-accent="launch"
                aria-pressed={tray === 'launch'}
                onClick={() => setTray((cur) => (cur === 'launch' ? null : 'launch'))}
              >
                Launch ship
              </button>
              {model.fullBridgeRoute && (
                <button
                  type="button"
                  className="ship-switch-btn"
                  data-accent="bridge"
                  onMouseEnter={() => onPrefetchBridge?.(model.fullBridgeRoute)}
                  onFocus={() => onPrefetchBridge?.(model.fullBridgeRoute)}
                  onTouchStart={() => onPrefetchBridge?.(model.fullBridgeRoute)}
                  onClick={() => {
                    onPrefetchBridge?.(model.fullBridgeRoute);
                    setTray(null);
                    setStatusNote('Entering the Star Destroyer bridge and decks');
                    onFullBridge?.(model.fullBridgeRoute);
                  }}
                >
                  Full Bridge &amp; Decks
                </button>
              )}
            </div>
          </>
        )}

        <span role="separator" aria-orientation="vertical" className="ship-switch-sep" />

        <div role="group" aria-label="Character ships" className="ship-switch-group">
          <button
            type="button"
            className="ship-switch-btn"
            aria-pressed={tray === 'ships'}
            onClick={() => setTray((cur) => (cur === 'ships' ? null : 'ships'))}
          >
            Switch ship
          </button>
          {holoOpen && onCloseHolo && (
            <button
              type="button"
              className="ship-switch-btn"
              onClick={onCloseHolo}
            >
              Close
            </button>
          )}
        </div>
      </div>

      {tray === 'launch' && model.canLaunch && (
        <div className="ship-switch-tray" role="group" aria-label="Launch from ventral hangar bay" data-ship={kind} data-edge={model.edge}>
          <span className="ship-switch-tray-label">Launch from ventral bay:</span>
          {model.launchShips.map((craft) => (
            <button
              key={craft.id}
              type="button"
              className="ship-switch-btn"
              data-accent="launch"
              onPointerEnter={() => shipAhead(craft.id)}
              onFocus={() => shipAhead(craft.id)}
              onClick={() => {
                setTray(null);
                setStatusNote(`Launching ${craft.name} from the Star Destroyer bay`);
                onLaunchShip?.(craft.id);
              }}
            >
              {craft.name}
            </button>
          ))}
          <span role="separator" aria-orientation="vertical" className="ship-switch-sep" />
          {model.escortWings.map((wing) => (
            <button
              key={wing.id}
              type="button"
              className="ship-switch-btn"
              data-accent="escort"
              aria-disabled={!escortReady || undefined}
              onClick={() => {
                if (!escortReady) return;
                setStatusNote(`Scrambling ${wing.label}`);
                onLaunchEscort?.(wing.id);
              }}
            >
              {wing.short}
            </button>
          ))}
        </div>
      )}

      {tray === 'ships' && (
        <div className="ship-switch-tray" role="group" aria-label="Switch character ship" data-ship={kind} data-edge={model.edge}>
          <span className="ship-switch-tray-label">Character ships:</span>
          {model.ships.map((s) => (
            <button
              key={s.id}
              type="button"
              className="ship-switch-btn"
              aria-pressed={s.active}
              onPointerEnter={() => shipAhead(s.id)}
              onFocus={() => shipAhead(s.id)}
              onClick={() => {
                setTray(null);
                setStatusNote(`Switching to ${s.name}`);
                onSwitchShip?.(s.id);
              }}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      <p role="status" className="sr-only">{statusNote}</p>
    </div>
  );
}
