// What opens over C-137's page (./RmWorld.jsx's): each toy, the pop quiz,
// Roy, the sewer, the cabinets and the show, with the way back to the room.
// Moved out of RmWorld.jsx unchanged.
import { Suspense, lazy, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import GpuGate from '../../games/GpuGate';
import { readPad } from '../../games/pad';
import ButterRobot from '../ButterRobot';
import Cable from '../Cable';
import MeeseeksBox from '../MeeseeksBox';
import PlumbusFactory from '../PlumbusFactory';
import PortalPanic from '../portal/PortalPanic'; // (the page has it already, so not lazy)
import Quiz from './Quiz';
import { PLACES } from './goals';
import { useAchievements } from '../../Achievements';

// (each says what didn't load, and its way back to the room it was opened from)
const Roy = lazy(() => import('./roy/Roy').catch(() => ({ default: placeDown('Roy’s headset', 'Back to the arcade') })));
const Sewer = lazy(() => import('./sewer/Sewer').catch(() => ({ default: placeDown('The sewer', 'Back to the agency') })));
const Cabinet = lazy(() => import('./games/Cabinet.jsx').catch(() => ({ default: placeDown('The cabinet', 'Back to the arcade') })));
const Arcade = lazy(() => import('./games/Arcade.jsx').catch(() => ({ default: placeDown('The cabinet', 'Back to the arcade') })));
const Bench = lazy(() => import('../adventure/Bench.jsx').catch(() => ({ default: placeDown('Rick’s bench', 'Back to the garage') })));
const Schwifty = lazy(() => import('./games/Schwifty.jsx').catch(() => ({ default: placeDown('The show', 'Back to the stage') })));

// An overlay, if its code won't load (offline, or a deploy since the page opened)
function placeDown(what, back) {
  return function PlaceDown({ onLeave }) {
    return (
      <div className="rm-place-down" role="alert">
        <p>{what} didn’t load. Check the connection, then reload the page to try again.</p>
        <button type="button" className="rm-btn" onClick={() => onLeave?.(null, null)}>
          {back}
        </button>
      </div>
    );
  };
}

// ── what opens over the page ──
// Its component, and the way back to the room (Esc, the button, or B on a
// controller). Roy, the sewer, the cabinet and the show fill the screen and have their own ways out.
export default function Place({ id, onClose, onQuiz, onRoy, onSewer, onWin, onTask }) {
  const { unlock } = useAchievements();
  const p = PLACES[id];
  const used = () => p.task && onTask(p.task);
  const back = useRef(null);
  const shell = useRef(null);
  // where the focus was before this opened (read while rendering, before the toy takes it)
  const before = useRef(typeof document === 'undefined' ? null : document.activeElement);
  useEffect(() => {
    const from = before.current;
    if (!shell.current?.contains(document.activeElement)) (back.current ?? shell.current)?.focus({ preventScroll: true });
    const html = document.documentElement;
    const was = html.style.overflow;
    html.style.overflow = 'hidden';
    // (a game that marks itself [data-owns-escape] takes Esc for itself: Roy
    // and Portal panic pause what's being played, and Esc on the pause card,
    // or its own way out, leaves; Roy also leaves on Esc from its intro or
    // end card, or while it's loading)
    const esc = (e) => e.key === 'Escape' && !e.defaultPrevented && !shell.current?.querySelector('[data-owns-escape]') && onClose();
    window.addEventListener('keydown', esc);
    // B on a controller, for the ones that aren't games with their own buttons
    let raf = 0;
    let held = true;
    const poll = () => {
      const b = Boolean(readPad()?.b);
      if (b && !held) onClose();
      held = b;
      raf = requestAnimationFrame(poll);
    };
    if (!p.full && id !== 'portalpanic') raf = requestAnimationFrame(poll);
    return () => {
      html.style.overflow = was;
      window.removeEventListener('keydown', esc);
      cancelAnimationFrame(raf);
      if (from instanceof HTMLElement) from.focus({ preventScroll: true });
    };
  }, [id, p.full, onClose]);
  const body = {
    cable: <Cable onUsed={used} />,
    butter: <ButterRobot onUsed={used} />,
    meeseeks: <MeeseeksBox onUsed={used} />,
    plumbus: <PlumbusFactory onUsed={used} />,
    portalpanic: <PortalPanic onUsed={used} />,
    quiz: <Quiz onDone={onQuiz} />,
    bench: <Bench />,
    // (behind the site's 3D gate, as Portal panic is, with a way back from its cards)
    roy: (
      <GpuGate
        className="rm-roy-gate"
        extra={
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRoy(null, null)}>
            Back to the arcade
          </button>
        }
      >
        {() => <Roy onLeave={onRoy} />}
      </GpuGate>
    ),
    sewer: (
      <GpuGate
        className="rm-roy-gate"
        extra={
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSewer(false)}>
            Back up the hole
          </button>
        }
      >
        {() => <Sewer
            onLeave={onSewer}
            onWin={() => {
              onTask('sewer');
              // (the run's own achievement, from the win: whoever made the far drain)
              unlock('sewerrun');
            }}
          />}
      </GpuGate>
    ),
    cabinet1: <Arcade game="cabinet1" onWin={() => onTask('mortyball')} onLeave={onClose} />,
    cabinet2: <Cabinet game="cabinet2" onWin={() => { onWin(); onTask('cabinet'); }} onLeave={onClose} />,
    cabinet3: <Arcade game="cabinet3" onWin={() => onTask('crush')} onLeave={onClose} />,
    mic: <Schwifty onWin={used} onLeave={onClose} />,
  }[id];
  return createPortal(
    <div ref={shell} className="rm-place" data-full={p.full || undefined} data-place={id} role="dialog" aria-modal="true" aria-label={p.full ? p.title : undefined} aria-labelledby={p.full ? undefined : 'rm-place-title'} tabIndex={-1}>
      {!p.full && (
        <header className="rm-place-head">
          <div>
            <p className="rm-place-where">{p.where}</p>
            <h2 id="rm-place-title" className="rm-place-title">
              {p.title}
            </h2>
          </div>
          <button ref={back} type="button" className="rm-btn rm-btn-ghost" onClick={onClose}>
            Back to the room <kbd>Esc</kbd>
          </button>
        </header>
      )}
      <div className="rm-place-body">
        <Suspense fallback={<p className="rm-place-wait">{p.wait ?? (p.full ? 'Putting the headset on…' : 'Opening it up…')}</p>}>{p.full ? body : <div className="shell py-6 md:py-10">{body}</div>}</Suspense>
      </div>
    </div>,
    document.body,
  );
}
