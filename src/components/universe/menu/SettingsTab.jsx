import { useEffect, useState } from 'react';
import { FlightControls } from '../FlightSettings';
import { onSoundChange, onVoicesChange, setSound, setVoicesOn, soundOn, voicesOn } from '../../../lib/audio';
import { openSettings } from '../../../lib/palette';
import { useMediaQuery } from '../../../lib/hooks';

// The flight menu's Settings tab: the flight settings (FlightSettings.jsx's
// controls, every change live and kept, as from the popover they were),
// sound and the crew's voices, and the site's picture and device settings
// (its own dialog). On the ground (GroundMenu.jsx) the first column is the
// world's own (`first`: how you look round there). Multiplayer has the tab
// beside this one (OnlineTab.jsx).
// On a touch screen the tab also has what the thumbs gave up (`acts`:
// [{ label, note, run }], the cockpit's view and Rick's portal gun): a tap
// away, and off the screen while flying. A keyboard has their keys.

function Switch({ label, on, onChange }) {
  return (
    <label className="fm-toggle">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export default function SettingsTab({ controls, onControls, onLeave, first = null, acts = null, universeGraphics = false }) {
  const touch = useMediaQuery('(pointer: coarse)');
  const [sound, setSoundState] = useState(soundOn);
  const [voices, setVoices] = useState(voicesOn);
  useEffect(() => onSoundChange(() => setSoundState(soundOn())), []);
  useEffect(() => onVoicesChange(() => setVoices(voicesOn())), []);
  return (
    <div className="fm-settings">
      {first ?? (
        <section className="fm-set fm-set-flight" aria-label="Flying">
          <h3 className="fm-h">Flying</h3>
          {controls && onControls ? <FlightControls controls={controls} onChange={onControls} /> : <p className="fm-text fm-muted">With a ship, how it flies.</p>}
        </section>
      )}
      <div className="fm-set-side">
        {touch && acts?.length > 0 && (
          <section className="fm-set" aria-label="In flight">
            <h3 className="fm-h">In flight</h3>
            {acts.map((act) => (
              <button
                key={act.label}
                type="button"
                className="fm-btn"
                onClick={() => {
                  onLeave?.();
                  act.run();
                }}
              >
                {act.label}
                {act.note && <span className="fm-muted">{act.note}</span>}
              </button>
            ))}
          </section>
        )}
        <section className="fm-set" aria-label="Sound and picture">
          <h3 className="fm-h">Sound and picture</h3>
          <Switch label="Sound" on={sound} onChange={setSound} />
          <Switch label="The crew’s voices" on={voices} onChange={setVoicesOn} />
          {universeGraphics && (
            <button
              type="button"
              className="fm-btn"
              onClick={() => {
                onLeave?.();
                openSettings({ at: 'universe-graphics' });
              }}
            >
              Universe graphics
            </button>
          )}
          <button
            type="button"
            className="fm-btn"
            onClick={() => {
              onLeave?.();
              openSettings();
            }}
          >
            Quality, sound levels and this device
          </button>
        </section>
      </div>
    </div>
  );
}
