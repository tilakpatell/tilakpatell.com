import { Hud, Prompt, Stick, Toast, TouchButton } from '../../runtime/hud';
import CurveChart from './CurveChart';
import '../../runtime/hud/flight/flight.css'; // (the speed's bar and figure, the flight cluster's look)

// The Curve's HUD, from the kit (runtime/hud), in Rick and Morty's skin: the
// Curve's name and the portal gun's two keys (J the places, U home) on the
// top row, the landing's prompt at the foot ("E Land on · Bird World"), the
// one toast for Rick's and Morty's lines, the Citadel's console while J has
// it open (CurveChart.jsx: the Curve's chart and the places a portal can open
// on; `where` the scene's; `gun`: the ship is Rick's cruiser, whose gun opens
// them, else "Jump to…" by its own drive), the speed read-out every map shows
// (written by the scene each frame: runtime/hud/flight/speedShown.js), and on
// touch the stick, the throttle and the boost.
export default function CurveHud({ gun = true, touch, near, toast, picking, places, here, where, onPick, onJump, onHome, onLand, onStick, onPress }) {
  const held = (key) => ({ onPress: () => onPress(key, true), onRelease: () => onPress(key, false) });
  return (
    <Hud
      className="curve-hud"
      touch={touch}
      brand={<span className="curve-brand">The Central Finite Curve</span>}
      tools={
        <div className="curve-tools">
          <button type="button" className="hud-btn curve-gun" onClick={onPick} aria-expanded={picking}>
            <kbd className="hud-cap">J</kbd> {gun ? 'Portal to…' : 'Jump to…'}
          </button>
          <button type="button" className="hud-btn curve-gun" onClick={onHome}>
            <kbd className="hud-cap">U</kbd> Home
          </button>
        </div>
      }
      foot={near ? <Prompt k="E" verb="Land on" thing={near.label} touch={touch} onClick={onLand} /> : null}
      thumbs={
        touch ? (
          <div className="curve-thumbs">
            <Stick onMove={onStick} label="Steer" />
            <div className="curve-thumb-buttons">
              <TouchButton size={64} {...held('up')} aria-label="Throttle">
                Go
              </TouchButton>
              <TouchButton size={52} {...held('boost')} aria-label="Boost">
                Boost
              </TouchButton>
            </div>
          </div>
        ) : null
      }
    >
      {!picking && <Toast toast={toast} className="curve-toast" />}
      <div className="curve-speed" aria-hidden="true">
        <b className="fc-speed-n">SPD 0</b>
        <span className="hud-bar fc-speed">
          <span />
        </span>
      </div>
      {picking && <CurveChart places={places} here={here} where={where} onJump={onJump} onHome={onHome} />}
    </Hud>
  );
}
