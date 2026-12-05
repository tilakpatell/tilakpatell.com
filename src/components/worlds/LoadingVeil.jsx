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
// default: `art`, a picture of what's coming, over the title (the map's: the
// ship you fly); `kicker`, a line over the title; `stages`, the wait's parts
// in a row under the bar, [{ id, label, at }], the one the bar is in lit
// (loadingSteps.js's stageAt); `hint`, a word for after, under it all;
// `pastime`, something to do while it waits, in the art's place and read
// out as the rest is (Middle-earth's smoke rings): a control, never hidden
// from a screen reader as the art is)

import { useEffect, useState } from 'react';
import { STEP_WORDS, stageAt } from './loadingSteps';
import './loadingVeil.css';


const FADE = 450; // ms

export default function LoadingVeil({ shown, progress = 0, step = 'load', title = '', line = '', waiting = '', onSkip = null, className = '', backdrop = null, art = null, kicker = '', stages = null, hint = null, pastime = null }) {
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
  if (!up) return null;
  const k = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const at = stageAt(stages, k);
  return (
    <div className={`loading-veil ${shown ? '' : 'is-done'} ${backdrop ? 'has-backdrop' : ''} ${className}`.replace(/\s+/g, ' ').trim()} role="status" aria-live="polite">
      {backdrop && <div className="loading-veil-backdrop">{backdrop}</div>}
      <div className={`loading-veil-card ${art || stages || pastime ? 'is-full' : ''}`.trim()}>
        {art && (
          <div className="loading-veil-art" aria-hidden="true">
            {art}
          </div>
        )}
        {pastime && <div className="loading-veil-pastime">{pastime}</div>}
        {kicker && <p className="loading-veil-kicker">{kicker}</p>}
        {title && <p className="loading-veil-title">{title}</p>}
        <div className={`loading-veil-bar ${step === 'load' && k === 0 ? 'is-waiting' : ''}`.trim()} aria-hidden="true">
          <span style={{ transform: `scaleX(${k})` }} />
        </div>
        {at >= 0 && (
          // (the bar's own words say where it is: the row is for the eye)
          <ol className="loading-veil-stages" aria-hidden="true">
            {stages.map((s, i) => (
              <li key={s.id} data-state={i < at || k >= 1 ? 'done' : i === at ? 'now' : 'next'}>
                {s.label}
              </li>
            ))}
          </ol>
        )}
        <p className="loading-veil-step">
          {STEP_WORDS[step] ?? STEP_WORDS.load}
          <span className="loading-veil-pct"> {Math.round(k * 100)}%</span>
        </p>
        {line && <p className="loading-veil-line">{line}</p>}
        {waiting && <p className="loading-veil-line loading-veil-wait">{waiting}</p>}
        {onSkip && shown && (
          <button type="button" className="btn loading-veil-skip" onClick={onSkip}>
            Go in anyway
          </button>
        )}
        {hint && <p className="loading-veil-hint">{hint}</p>}
      </div>
    </div>
  );
}
