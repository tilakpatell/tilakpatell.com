import { useEffect, useMemo, useRef, useState } from 'react';
import { WorldHost, useWorld } from '../../../runtime';
import { quality } from '../../../lib/device';
import { use3D } from '../../../lib/gpu';
import incursion from './module';
import { STILL_END, stillFor } from './rules';

// The masthead's sky: two Earths meeting, in 3D on the runtime (./module.js),
// in a box the size of the masthead. Where 3D can't run, or the visitor has
// set the graphics to Low by hand, it is a still of this same scene at the
// reading (./rules.js's stillFor, rendered by scripts/incursion-stills.mjs);
// with less motion the 3D stands still, and the showing is the still of its
// end. `midnight` is the page's count of showings asked for: in 3D a bump
// plays the showing; where the scene can't play it, a bump puts the end's
// still up and the next takes it down. The page hears both through
// `onShowing({ on, phase, still })`.
export default function Incursion({ sep, reduced, midnight = 0, onShowing }) {
  const three = use3D();
  const flash = useRef(null);
  const pinnedLow = useMemo(() => quality().mode === 'low', []);
  // (the world hears a bump only where it plays it)
  const [asked, setAsked] = useState(midnight);
  const props = useMemo(() => ({ sep, reduced, midnight: asked, flash }), [sep, reduced, asked]);
  const world = useWorld(incursion, {
    props,
    enabled: three.on && !pinnedLow,
    onEvent: (e) => {
      if (e.type === 'showing') onShowing?.(e);
    },
  });
  const playable = world.meant && !reduced;
  const [ending, setEnding] = useState(false);
  const seen = useRef(midnight);
  useEffect(() => {
    if (midnight === seen.current) return;
    seen.current = midnight;
    if (playable) {
      setAsked(midnight);
      return;
    }
    const next = !ending;
    setEnding(next);
    onShowing?.({ on: next, phase: next ? 'hold' : 'done', still: true });
  }, [midnight, playable, ending, onShowing]);
  const still = ending ? STILL_END : stillFor(sep);
  return (
    <div className="dd-sky" aria-hidden="true">
      {!world.meant || ending ? <img className="dd-sky-still" src={still} alt="" decoding="async" fetchPriority="high" /> : null}
      <WorldHost world={world} className="dd-sky-stage" />
      <div ref={flash} className="dd-sky-white" />
    </div>
  );
}
