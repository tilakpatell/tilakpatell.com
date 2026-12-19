import { FlightControls } from '../FlightSettings';
import { useMediaQuery } from '../../../lib/hooks';
import { SettingsContent } from '../../settings';
import { ControlsSheet } from '../../../runtime/hud/menu/index.js';
import FootLook from './FootLook';

// The pause menu contributes the controls for the current flight or world.
// The site supplies every graphics, audio, device and data setting.
export default function SettingsTab({ controls, onControls, onLeave, first = null, acts = null, longJumps = false, at, onFocused, skin = null, defaultFight = 'flight' }) {
  const touch = useMediaQuery('(pointer: coarse)');
  const flying = first ?? (
    <section className="fm-set fm-set-flight" aria-label="Flying">
      <h3 className="fm-h">Flying</h3>
      {controls && onControls ? <FlightControls controls={controls} onChange={onControls} longJumps={longJumps} /> : <p className="fm-text fm-muted">With a ship, how it flies.</p>}
    </section>
  );
  return (
    <div className="fm-settings-wrap">
      <SettingsContent className="fm-settings" onNavigate={onLeave} at={at} onFocused={onFocused} inFlight={!first}>
        <div className="fm-set-side">
          {flying}
          <FootLook />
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
        </div>
      </SettingsContent>
      <ControlsSheet skin={skin} defaultFight={defaultFight} compact />
    </div>
  );
}
