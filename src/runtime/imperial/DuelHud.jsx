import './duelHud.css';
import { FORMS } from '../../lib/combat/sevenForms';

const ARC_SYMBOL = Object.freeze({
  left: '←',
  right: '→',
  overhead: '↓',
  low: '↑',
  thrust: '•',
});

const STYLES = Object.freeze([
  ['single', 'Single'],
  ['double', 'Double'],
  ['dual', 'Dual'],
  ['crossguard', 'Cross'],
]);

const LEVELS = Object.freeze([
  [0, 'Initiate'],
  [1, 'Knight'],
  [2, 'Master'],
]);

const pct = (m) => (m && m.max > 0 ? Math.max(0, Math.min(100, (m.now / m.max) * 100)) : 0);

function Bar({ value, max, kind, label }) {
  const w = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={`duel-bar is-${kind}`} role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={Math.round(max)}>
      <i style={{ width: `${w.toFixed(1)}%` }} />
    </div>
  );
}

export default function DuelHud({ hud, onForm, onStyle, onLevel, onToggleDrill }) {
  if (!hud || !hud.player) return null;
  const { player, foes = [], next = null, bind = null, callout = null, drill = false, style = 'single', level = 1 } = hud;
  const foe = foes[0] ?? null;
  const activeIdx = player.stance?.index ?? 0;
  const parryReady = player.parry?.open;
  const riposte = player.riposteReady || player.riposte?.open;
  const incomingArc = next ? ARC_SYMBOL[next.arc] ?? '•' : null;
  const bindPct = bind?.active ? Math.max(0, Math.min(100, ((bind.pressure ?? 0) + 1) * 50)) : 50;

  return (
    <div className="duel-hud" aria-live="polite">
      {/* Top opponent status */}
      {foe && (
        <div className="duel-top">
          <div className="duel-card is-foe">
            <div className="duel-row">
              <span className="duel-name">DUELIST</span>
              <span className="duel-form">{foe.form ?? 'Shii-Cho'}</span>
              {foe.finisher && <span className="duel-badge is-gold">FINISHER [V]</span>}
            </div>
            <Bar value={foe.health.now} max={foe.health.max} kind="hp-foe" label="Duelist health" />
            <Bar value={foe.guard.now} max={foe.guard.max} kind="posture" label="Duelist posture" />
          </div>
          <div className="duel-controls" role="group" aria-label="Sparring options">
            <div className="duel-pills">
              {STYLES.map(([id, lbl]) => (
                <button key={id} type="button" className="duel-pill" aria-pressed={style === id} onClick={() => onStyle?.(id)}>
                  {lbl}
                </button>
              ))}
            </div>
            <div className="duel-pills">
              {LEVELS.map(([id, lbl]) => (
                <button key={id} type="button" className="duel-pill" aria-pressed={level === id} onClick={() => onLevel?.(id)}>
                  {lbl}
                </button>
              ))}
              <button type="button" className="duel-pill is-drill" aria-pressed={drill} onClick={() => onToggleDrill?.()}>
                Remote [B]
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Center diegetic parry / directional cue / Saber Lock tug-of-war */}
      <div className="duel-center">
        {next && !drill && !bind?.active && (
          <div className={`duel-cue ${next.kind === 'unblockable' ? 'is-warn' : ''}`} data-arc={next.arc ?? 'right'}>
            <span className="duel-arc" aria-hidden="true">{incomingArc}</span>
            <span className="duel-cue-text">{next.kind === 'unblockable' ? 'DODGE' : 'PARRY'}</span>
          </div>
        )}

        {callout && (
          <div key={`${callout.text}-${callout.at}`} className={`duel-callout is-${callout.tone ?? 'cyan'}`}>
            {callout.text}
          </div>
        )}

        {riposte && !callout && !bind?.active && (
          <div className="duel-callout is-gold is-steady">RIPOSTE READY</div>
        )}

        {bind?.active && (
          <div className="duel-bind" role="status">
            <span className="duel-bind-title">SABER LOCK — TAP [LMB / F]</span>
            <div className="duel-bind-track">
              <div className="duel-bind-fill" style={{ width: `${bindPct.toFixed(1)}%` }} />
              <div className="duel-bind-pip" style={{ left: `${bindPct.toFixed(1)}%` }} />
            </div>
          </div>
        )}
      </div>

      {/* Bottom player meters & Seven Forms switcher */}
      <div className="duel-bottom">
        <div className="duel-card is-player">
          <div className="duel-row">
            <span className="duel-name">DARTH VADER</span>
            <span className="duel-form">{FORMS[activeIdx]?.name ?? 'Djem So'} · {FORMS[activeIdx]?.tag ?? ''}</span>
            {(player.parryChain ?? 0) > 0 && <span className="duel-badge is-cyan">PARRY ×{player.parryChain}</span>}
            {parryReady && <span className="duel-badge is-gold">WINDOW</span>}
            {player.broken && <span className="duel-badge is-red">BROKEN</span>}
          </div>
          <div className="duel-meters">
            <Bar value={player.health.now} max={player.health.max} kind="hp-vader" label="Vader health" />
            <Bar value={player.guard.now} max={player.guard.max} kind="posture" label="Vader posture" />
            <div className="duel-submeters">
              <Bar value={player.stamina.now} max={player.stamina.max} kind="stamina" label="Stamina" />
              <Bar value={player.force.now} max={player.force.max} kind="force" label="Force" />
            </div>
          </div>
          <div className="duel-forms" role="group" aria-label="Seven Forms">
            {FORMS.map((fm, i) => (
              <button
                key={fm.id}
                type="button"
                className="duel-form-btn"
                aria-pressed={activeIdx === i}
                onClick={() => onForm?.(i)}
                title={`${fm.name} — ${fm.tag}`}
              >
                <kbd className="duel-form-key">{i + 1}</kbd>
                <span>{fm.id}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="duel-pct-meta" aria-hidden="true">
          <span>HP {Math.round(pct(player.health))}%</span>
          <span>ST {Math.round(pct(player.stamina))}%</span>
          <span>FC {Math.round(pct(player.force))}%</span>
        </div>
      </div>
    </div>
  );
}
