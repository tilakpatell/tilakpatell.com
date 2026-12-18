// The loading screen over a world while it gets ready (lib/three/gpuWork's
// prepareScene, a world's prepare): its name, how far along it is, and what
// it's doing, so a longer wait reads as work being done and the world
// fades in drawing smoothly. The bar moves by a transform with a transition,
// which the browser animates on its own, so it keeps moving while the page
// is busy sending the world to the graphics chip.
//
// <LoadingVeil shown progress={0.4} step="shaders" title="The universe" />
// (`step` one of STEP_WORDS' keys; `className` places it in its world's box;
// `waiting`, a line once a step has held, and `onSkip`, a "Go in anyway"
// button: usePrepareWait.js gives both; `backdrop`, a film or a picture,
// fills the veil behind its card; and a world's own, each left out by
// default: `kicker`, a line over the title; `stages`, the wait's parts in a
// row under the bar, [{ id, label, at }], the one the bar is in lit
// (loadingSteps.js's stageAt), each with its own segment of the bar, filled
// as far as the wait is through it (stageFills), which a world's sheet may
// draw as the bar (the map's: loadingChart.css); `line`, a line under the
// step; `hint`, a word for after, under it all; `brief`, a panel of its own
// beside the card, for what's coming rather than how far along (the map's:
// the ship you fly and its keys), which the world's sheet places;
// `pastime`, something to do while it waits, over the title and read out
// as the rest is (Middle-earth's smoke rings): a control, never hidden
// from a screen reader)
//
// Over a world whose 3D is held until the visitor says (WorldGate.jsx), a
// world with no light version to show meanwhile, nothing is being fetched:
// the veil says "Waiting for you", with no figure, no held-step line and no
// way in anyway, and carries the gate's ask in its own card (gateAsk.js),
// so there is one card and it says one thing.

import { useContext, useEffect, useState } from 'react';
import { HELD_WORDS, STEP_WORDS, stageAt, stageFills } from './loadingSteps';
import { GateAsk } from './gateAsk';
import './loadingVeil.css';


const FADE = 450; // ms

export default function LoadingVeil({ shown, progress = 0, step = 'load', title = '', line = '', waiting = '', onSkip = null, className = '', backdrop = null, kicker = '', stages = null, hint = null, brief = null, pastime = null }) {
  // (kept up for its fade once it's done)
  const [up, setUp] = useState(shown);
  useEffect(() => {
    if (shown) {
      setUp(true);
      return undefined;
    }
    const t = setTimeout(() => setUp(false), FADE);
    return () => clearTimeout(t);
  }, [shown]);
  const gate = useContext(GateAsk);
  const held = Boolean(shown && gate?.body);
  const tell = gate?.up;
  useEffect(() => {
    if (!held || !tell) return undefined;
    tell(true);
    return () => tell(false);
  }, [held, tell]);
  if (!up) return null;
  const k = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const at = stageAt(stages, k);
  const fills = stageFills(stages, k);
  const pct = Math.round(k * 100);
  const waitingBar = !held && step === 'load' && k === 0;
  return (
    <div className={`loading-veil ${shown ? '' : 'is-done'} ${backdrop ? 'has-backdrop' : ''} ${brief ? 'has-brief' : ''} ${className}`.replace(/\s+/g, ' ').trim()}>
      {backdrop && <div className="loading-veil-backdrop">{backdrop}</div>}
      <div className={`loading-veil-card ${stages || pastime ? 'is-full' : ''}`.trim()}>
        {pastime && <div className="loading-veil-pastime">{pastime}</div>}
        {kicker && <p className="loading-veil-kicker">{kicker}</p>}
        {title && <p className="loading-veil-title">{title}</p>}
        <div
          className={`loading-veil-bar ${waitingBar ? 'is-waiting' : ''}`.trim()}
          role={held ? undefined : 'progressbar'}
          aria-hidden={held || undefined}
          aria-label={held ? undefined : title ? `Loading ${title}` : 'Loading'}
          aria-valuemin={held ? undefined : 0}
          aria-valuemax={held ? undefined : 100}
          aria-valuenow={held || waitingBar ? undefined : pct}
        >
          <span style={{ transform: `scaleX(${k})` }} />
        </div>
        {at >= 0 && !held && (
          // (the bar's own words say where it is: the row is for the eye. Each
          // stage carries its own segment of the bar, filled as far as the
          // wait is through it: hidden here, a world's sheet may draw the bar
          // as them, the map's)
          <ol className="loading-veil-stages" aria-hidden="true">
            {stages.map((s, i) => (
              <li key={s.id} data-state={i < at || k >= 1 ? 'done' : i === at ? 'now' : 'next'}>
                <i className="loading-veil-seg">
                  <span style={{ transform: `scaleX(${fills[i]})` }} />
                </i>
                {s.label}
              </li>
            ))}
          </ol>
        )}
        {held ? (
          <>
            <p className="loading-veil-step">
              <span className="loading-veil-words" role="status" aria-live="polite">{HELD_WORDS}</span>
            </p>
            <div className="loading-veil-ask">{gate.body}</div>
          </>
        ) : (
          <>
            <p className="loading-veil-step">
              <span className="loading-veil-words" role="status" aria-live="polite">{STEP_WORDS[step] ?? STEP_WORDS.load}</span>
              <span className="loading-veil-pct"> {pct}%</span>
            </p>
            {line && <p className="loading-veil-line">{line}</p>}
            {waiting && <p className="loading-veil-line loading-veil-wait" role="status" aria-live="polite">{waiting}</p>}
            {onSkip && shown && (
              <button type="button" className="btn btn-ghost loading-veil-skip" onClick={onSkip}>
                Go in anyway
              </button>
            )}
          </>
        )}
        {hint && <p className="loading-veil-hint">{hint}</p>}
      </div>
      {brief && <aside className="loading-veil-brief">{brief}</aside>}
    </div>
  );
}
