// Thin Imperial doubled-edge command bar shown while flying the Star Destroyer
// in third person on the universe map. Gives one-click access to every deck
// (Bridge, Hologram, Hangar, Command deck), direct ventral-bay TIE launches,
// automated TIE wing scrambles, wing orders and capital subsystem targeting.

import { useState } from 'react';
import { shipAhead } from '../shipLoad';
import { BAY_SHIPS, ESCORT_CAP, ESCORT_WINGS, escortOrderState } from './bayLaunch';
import './destroyerFlightBar.css';

const WING_ORDER_LABELS = Object.freeze({
  focus: 'Focus',
  escort: 'Escort',
  free: 'Free hunt',
});

export default function DestroyerFlightBar({
  escortActive = 0,
  escortLastAt = -Infinity,
  now = 0,
  wingOrder = null,
  lockName = null,
  lockSub = false,
  hasSubtargets = false,
  onStation,
  onLaunchShip,
  onLaunchEscort,
  onWingOrder,
  onSubtarget,
}) {
  const [tray, setTray] = useState(null); // null | 'bay' | 'wings'
  const [note, setNote] = useState('');

  const escort = escortOrderState({ activeCount: escortActive, lastLaunchAt: escortLastAt, now, wingId: 'tie' });
  const escortReady = Boolean(escort.ready);
  const wingLabel = escort.reason === 'cooldown'
    ? `TIE wings (${Math.ceil(escort.remaining)} s)`
    : escort.reason === 'cap'
      ? `TIE ${escortActive}/${ESCORT_CAP}`
      : escortActive > 0
        ? `TIE ${escortActive}/${ESCORT_CAP}`
        : 'TIE wings';

  const orderLabel = WING_ORDER_LABELS[wingOrder] ?? 'Order';

  return (
    <div className="destroyer-flight-host">
      <div
        role="toolbar"
        {...{ focusgroup: 'toolbar wrap' }}
        aria-label="Star Destroyer command controls"
        className="destroyer-flight-bar"
        data-ship="destroyer"
        data-edge="doubled"
      >
        <div role="group" aria-label="Interior decks" className="destroyer-flight-group">
          <button
            type="button"
            className="destroyer-flight-btn"
            data-accent="bridge"
            onClick={() => {
              setTray(null);
              setNote('Entering Star Destroyer bridge');
              onStation?.({ id: 'bridge', label: 'Command bridge', mode: 'lift', liftStart: 'bridge' });
            }}
          >
            <kbd className="hud-cap" aria-hidden="true">V</kbd>
            Bridge
          </button>
          <button
            type="button"
            className="destroyer-flight-btn"
            onClick={() => {
              setTray(null);
              setNote('Opening tactical hologram');
              onStation?.({ id: 'holo', label: 'Tactical hologram', mode: 'decks', room: 'briefing' });
            }}
          >
            Hologram
          </button>
          <button
            type="button"
            className="destroyer-flight-btn"
            onClick={() => {
              setTray(null);
              setNote('Entering ventral hangar bay');
              onStation?.({ id: 'hangar', label: 'Hangar bay', mode: 'lift', liftStart: 'hangar' });
            }}
          >
            Hangar
          </button>
          <button
            type="button"
            className="destroyer-flight-btn"
            onClick={() => {
              setTray(null);
              setNote('Going below to command deck');
              onStation?.({ id: 'deck', label: 'Command deck', mode: 'decks', room: 'lift' });
            }}
          >
            <kbd className="hud-cap" aria-hidden="true">L</kbd>
            Decks
          </button>
        </div>

        <span role="separator" aria-orientation="vertical" className="destroyer-flight-sep" />

        <div role="group" aria-label="Ventral bay and TIE wings" className="destroyer-flight-group">
          <button
            type="button"
            className="destroyer-flight-btn"
            data-accent="launch"
            aria-pressed={tray === 'bay'}
            onClick={() => setTray((cur) => (cur === 'bay' ? null : 'bay'))}
          >
            <kbd className="hud-cap" aria-hidden="true">Shift+L</kbd>
            Launch TIE
          </button>
          <button
            type="button"
            className="destroyer-flight-btn"
            data-accent="escort"
            aria-pressed={tray === 'wings'}
            onClick={() => setTray((cur) => (cur === 'wings' ? null : 'wings'))}
          >
            <kbd className="hud-cap" aria-hidden="true">Shift+1</kbd>
            {wingLabel}
          </button>
          {escortActive > 0 && (
            <button
              type="button"
              className="destroyer-flight-btn"
              data-accent="escort"
              onClick={() => {
                setNote('Cycling TIE wing order');
                onWingOrder?.();
              }}
            >
              <kbd className="hud-cap" aria-hidden="true">U</kbd>
              {orderLabel}
            </button>
          )}
        </div>

        {hasSubtargets && (
          <>
            <span role="separator" aria-orientation="vertical" className="destroyer-flight-sep" />
            <div role="group" aria-label="Target subsystems" className="destroyer-flight-group">
              <button
                type="button"
                className="destroyer-flight-btn"
                data-accent="target"
                onClick={() => {
                  setNote('Cycling enemy capital subsystem');
                  onSubtarget?.(1);
                }}
              >
                <kbd className="hud-cap" aria-hidden="true">P</kbd>
                {lockSub && lockName ? lockName.split('·').pop()?.trim() || 'Subtarget' : 'Subtarget'}
              </button>
            </div>
          </>
        )}
      </div>

      {tray === 'bay' && (
        <div className="destroyer-flight-tray" role="group" aria-label="Launch craft from ventral bay" data-ship="destroyer" data-edge="doubled">
          <span className="destroyer-flight-tray-label">Launch from ventral bay:</span>
          {BAY_SHIPS.map((craft) => (
            <button
              key={craft.id}
              type="button"
              className="destroyer-flight-btn"
              data-accent="launch"
              onPointerEnter={() => shipAhead(craft.id)}
              onFocus={() => shipAhead(craft.id)}
              onClick={() => {
                setTray(null);
                setNote(`Launching ${craft.name} from ventral bay`);
                onLaunchShip?.(craft.id);
              }}
            >
              {craft.short ?? craft.name}
            </button>
          ))}
        </div>
      )}

      {tray === 'wings' && (
        <div className="destroyer-flight-tray" role="group" aria-label="Scramble Imperial TIE squadrons" data-ship="destroyer" data-edge="doubled">
          <span className="destroyer-flight-tray-label">Scramble squadrons:</span>
          {ESCORT_WINGS.map((wing, idx) => (
            <button
              key={wing.id}
              type="button"
              className="destroyer-flight-btn"
              data-accent="escort"
              aria-disabled={!escortReady || undefined}
              onClick={() => {
                if (!escortReady) return;
                setTray(null);
                setNote(`Scrambling ${wing.label}`);
                onLaunchEscort?.(wing.id);
              }}
            >
              <kbd className="hud-cap" aria-hidden="true">{`Shift+${idx + 1}`}</kbd>
              {wing.short}
            </button>
          ))}
          {escortActive > 0 && <span className="destroyer-flight-badge">{`${escortActive}/${ESCORT_CAP} airborne`}</span>}
        </div>
      )}

      <p role="status" className="sr-only">{note}</p>
    </div>
  );
}
