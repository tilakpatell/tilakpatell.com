import { useEffect, useId, useState } from 'react';
import { FlightControls } from '../FlightSettings';
import { onSoundChange, onVoicesChange, setSound, setVoicesOn, soundOn, voicesOn } from '../../../lib/audio';
import { BUDGETS, quality, setSharpness, sharpness } from '../../../lib/device';
import { openSettings } from '../../../lib/palette';
import { useMediaQuery } from '../../../lib/hooks';
import { CONTROLS, UNIVERSE_GRAPHICS, write as writeVideo } from '../../../lib/video.js';
import { renderResolutionLabel, useVideo } from '../../settings';

// The flight menu's Settings tab: the flight settings (FlightSettings.jsx's
// controls, every change live and kept, as from the popover they were),
// the universe's graphics, sound and the crew's voices, and a way to open
// the site's full settings. On the ground (GroundMenu.jsx) the first column
// is the world's own (`first`: how you look round there). Multiplayer has
// the tab beside this one (OnlineTab.jsx).
// On a touch screen the tab also has what the thumbs gave up (`acts`:
// [{ label, note, run }], the cockpit's view and Rick's portal gun): a tap
// away, and off the screen while flying. A keyboard has their keys.

const GRAPHICS = CONTROLS.filter((control) => control.group === UNIVERSE_GRAPHICS);

function Switch({ label, on, onChange }) {
  return (
    <label className="fm-toggle">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function UniverseGraphics() {
  const id = useId();
  const { values } = useVideo();
  const [resolution, setResolution] = useState(sharpness);
  const ratioCap = BUDGETS[quality().level].ratio;
  const resolutionLabel = renderResolutionLabel(resolution);
  useEffect(() => {
    const onSharpness = (event) => setResolution(event.detail);
    window.addEventListener('tp:sharpness', onSharpness);
    return () => window.removeEventListener('tp:sharpness', onSharpness);
  }, []);
  return (
    <section className="fm-set fm-set-graphics" aria-labelledby={`${id}-graphics`}>
      <h3 id={`${id}-graphics`} className="fm-h">{UNIVERSE_GRAPHICS}</h3>
      <label className="universe-setting">
        <span className="universe-setting-top">
          <span id={`${id}-resolution`} className="universe-setting-name">Render resolution</span>
          <output className="universe-setting-value">{resolutionLabel}</output>
        </span>
        <input
          type="range"
          min={0.5}
          max={2}
          step={0.25}
          value={resolution}
          style={{ '--fill': `${((resolution - 0.5) / 1.5) * 100}%` }}
          onChange={(event) => setSharpness(Number(event.target.value))}
          aria-labelledby={`${id}-resolution`}
          aria-describedby={`${id}-resolution-hint`}
          aria-valuetext={resolutionLabel}
        />
        <span id={`${id}-resolution-hint`} className="universe-setting-hint">
          Percentages scale your display’s pixels, up to {ratioCap}×. Preset default can use extra pixels to smooth edges.
        </span>
      </label>
      {GRAPHICS.map((control) => (
        <fieldset key={control.id} className="universe-setting" aria-describedby={`${id}-${control.id}`}>
          <legend className="universe-setting-name">{control.label}</legend>
          <span className="universe-seg" style={{ '--n': control.values.length }}>
            {control.values.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={values[control.id] === value}
                onClick={() => writeVideo({ [control.id]: value })}
              >
                {label}
              </button>
            ))}
          </span>
          <span id={`${id}-${control.id}`} className="universe-setting-hint">{control.hint}</span>
        </fieldset>
      ))}
    </section>
  );
}

export default function SettingsTab({ controls, onControls, onLeave, first = null, acts = null, universeGraphics = false }) {
  const touch = useMediaQuery('(pointer: coarse)');
  const [sound, setSoundState] = useState(soundOn);
  const [voices, setVoices] = useState(voicesOn);
  useEffect(() => onSoundChange(() => setSoundState(soundOn())), []);
  useEffect(() => onVoicesChange(() => setVoices(voicesOn())), []);
  const flying = first ?? (
    <section className="fm-set fm-set-flight" aria-label="Flying">
      <h3 className="fm-h">Flying</h3>
      {controls && onControls ? <FlightControls controls={controls} onChange={onControls} longJumps={universeGraphics} /> : <p className="fm-text fm-muted">With a ship, how it flies.</p>}
    </section>
  );
  return (
    <div className="fm-settings">
      {!universeGraphics && flying}
      <div className="fm-set-side">
        {universeGraphics && <UniverseGraphics />}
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
      {universeGraphics && flying}
    </div>
  );
}
