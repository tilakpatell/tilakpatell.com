import { PLANET_KEY, PLANET_POWERS, planetPowerOf } from './cataclysm/arms';
import { PLANET_ICONS } from './cataclysm/icons';
import { ATTACK } from './words';

// The attack sight (cataclysm/sight.js): opened by B, or a tap on the planet
// power's tile, in flight on the universe map. A mark round what it's locked
// on to, with its name and how far, and a card: the power and its uses, the
// target, what it is, how far, what the power will do to it, the power's run
// while it's on, and Fire (B) and Cancel (Esc). Hidden until the scene opens
// it; the scene writes everything in it as it changes (sight.js's place), so
// nothing here re-renders a frame. Nothing with motion reduced or for a crew
// with no planet power.

export default function AttackSight({ ship, reduced, rootRef, onFire, onCancel }) {
  const id = planetPowerOf(ship);
  if (reduced || !id) return null;
  const p = PLANET_POWERS[id];
  const key = PLANET_KEY.toUpperCase();
  return (
    <div ref={rootRef} className="universe-sight" data-ship={ship} data-power={id} hidden>
      <div className="universe-sight-mark" aria-hidden="true" hidden>
        <i />
        <i />
        <i />
        <i />
        <span className="universe-sight-tag">
          <b />
          <small />
        </span>
      </div>
      <section className="universe-sight-card hud-glass" aria-label={`${ATTACK.label}: ${p.name}`}>
        <header className="universe-sight-head">
          <svg className="universe-sight-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {PLANET_ICONS[id]}
          </svg>
          <span className="hud-label">{ATTACK.label}</span>
          <b className="universe-sight-power">{p.name}</b>
          <span className="universe-sight-uses" />
        </header>
        <dl className="universe-sight-facts">
          <dt>{ATTACK.target}</dt>
          <dd className="universe-sight-target">{ATTACK.none}</dd>
          <dt>{ATTACK.kind}</dt>
          <dd className="universe-sight-kind">—</dd>
          <dt>{ATTACK.range}</dt>
          <dd className="universe-sight-range">—</dd>
        </dl>
        <p className="universe-sight-verdict" aria-live="polite" />
        <span className="hud-bar universe-sight-bar" aria-hidden="true">
          <span />
        </span>
        <div className="universe-sight-buttons">
          <button type="button" className="universe-sight-fire" onPointerDown={(e) => (e.preventDefault(), onFire?.())} onClick={(e) => e.detail === 0 && onFire?.()} aria-keyshortcuts={key}>
            <kbd className="hud-cap universe-sight-key" aria-hidden="true">
              {key}
            </kbd>
            <span className="universe-sight-fire-word">{ATTACK.fire}</span>
          </button>
          <button type="button" className="universe-sight-cancel" onClick={() => onCancel?.()} aria-keyshortcuts="Escape">
            <kbd className="hud-cap universe-sight-key" aria-hidden="true">
              Esc
            </kbd>
            {ATTACK.cancel}
          </button>
        </div>
      </section>
    </div>
  );
}
