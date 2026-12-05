import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import LoadingVeil from '../worlds/LoadingVeil';
import { WAIT_SKIP } from '../worlds/loadingSteps';
import { ARRIVE_WORDS } from './rules';
import { Horizon, Sky } from './parts';
import './launch.css';

// The arrival: the launch's last cover, for a visitor who came out of the
// welcome, the tour or the cockpit before the universe was ready. The
// welcome's sky with the map's own bar over it (the house LoadingVeil), kept
// until the map is drawing (Launch.jsx lets it go), then faded off it. After
// WAIT_SKIP on one wait, "Go in anyway" lets it go at once (the map's own
// loading screen carries on under it). It sits under the cockpit, so the
// launch's white clears onto it.
//
// A return who picked the universe is sent straight into it from the front
// door (lib/visit's doorFor), with nothing to press: for them (`ways`) the
// card says “Welcome back” over the bar and has two quiet ways out under
// it, the intro again and the classic site. It takes index.html's cover off
// as it comes, as the welcome does for its visits.
//
// <Arrive shown map={…} onSkip={() => …} ways={{ onIntro, onClassic } | null} />

const FADE = 450; // ms, as the veil's

export default function Arrive({ shown, map, onSkip, ways = null }) {
  const [up, setUp] = useState(shown);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (shown) {
      setUp(true);
      setHeld(false);
      const t = setTimeout(() => setHeld(true), WAIT_SKIP);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setUp(false), FADE);
    return () => clearTimeout(t);
  }, [shown]);
  const frame = useRef(null);
  useEffect(() => {
    if (shown) delete document.documentElement.dataset.intro;
  }, [shown]);
  // While it's up the page under it is covered: it takes no focus (a Tab
  // would walk the nav and the map's buttons, unseen), and the card has it,
  // so the next Tab is the first of a return's ways out
  useEffect(() => {
    if (!shown) return undefined;
    const root = document.getElementById('root');
    const was = root?.inert;
    if (root) root.inert = true;
    frame.current?.focus({ preventScroll: true });
    return () => {
      if (root) root.inert = Boolean(was);
    };
  }, [shown]);
  // (shown in the same commit it's asked for, not an effect later: the cover
  // comes off under it a moment after, and its first paint must be there)
  if (!up && !shown) return null;
  const done = !shown || map?.state === 'ready';
  return createPortal(
    <div ref={frame} tabIndex={-1} className={`launch-arrive dark-scope${shown ? '' : ' is-done'}`} aria-busy={shown ? 'true' : undefined}>
      <Sky />
      <LoadingVeil
        className="launch-arrive-veil"
        shown
        progress={done ? 1 : (map?.value ?? 0)}
        step={done || map?.state === 'ready' ? 'first draw' : (map?.step ?? 'load')}
        title="Charting the universe"
        onSkip={held && shown ? onSkip : null}
        kicker={ways ? ARRIVE_WORDS.greeting : ''}
        hint={
          ways && (
            <span className="launch-arrive-ways">
              <button type="button" className="link-quiet" onClick={ways.onIntro}>
                {ARRIVE_WORDS.intro}
              </button>
              <button type="button" className="link-quiet" onClick={ways.onClassic}>
                {ARRIVE_WORDS.classic}
              </button>
            </span>
          )
        }
      />
      <Horizon />
    </div>,
    document.body,
  );
}
