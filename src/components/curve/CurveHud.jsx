import { Hud, Prompt, Stick, Toast, TouchButton } from '../../runtime/hud';

// The Curve's HUD, from the kit (runtime/hud), in Rick and Morty's skin: the
// Curve's name and the portal gun's two keys (J the places, U home) on the
// top row, the landing's prompt at the foot ("E Land on · Bird World"), the
// one toast for Rick's and Morty's lines, the list of places a portal can
// open on while it's asked for, and on touch the stick, the throttle and
// the boost.
export default function CurveHud({ touch, near, toast, picking, places, onPick, onJump, onHome, onLand, onStick, onPress }) {
  const held = (key) => ({ onPress: () => onPress(key, true), onRelease: () => onPress(key, false) });
  return (
    <Hud
      className="curve-hud"
      touch={touch}
      brand={<span className="curve-brand">The Central Finite Curve</span>}
      tools={
        <div className="curve-tools">
          <button type="button" className="btn btn-sm curve-gun" onClick={onPick} aria-expanded={picking}>
            <kbd className="hud-cap">J</kbd> Portal to…
          </button>
          <button type="button" className="btn btn-sm curve-gun" onClick={onHome}>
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
      {picking && (
        <div className="curve-picker" role="dialog" aria-label="Where the portal opens" data-pad-menu>
          <h2 className="curve-picker-title">Open a portal</h2>
          <section aria-label="Space routes">
            <h3>Space routes</h3>
            <ul>
              <li><button className="curve-place" onClick={onHome}>Universe map</button></li>
              {places.filter((p) => p.id === 'citadel').map((p) => (
                <li key={p.id}><button className="curve-place" onClick={() => onJump(p.id)}>{p.label} <small>Space station</small></button></li>
              ))}
            </ul>
          </section>
          <section aria-label="World surfaces">
            <h3>World surfaces</h3>
            <ul>
              {places.filter((p) => p.id !== 'citadel').map((p) => (
                <li key={p.id}><button className="curve-place" onClick={() => onJump(p.id)}>{p.label}</button></li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Hud>
  );
}
