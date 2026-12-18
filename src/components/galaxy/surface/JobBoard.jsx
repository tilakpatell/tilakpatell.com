import { useEffect, useRef } from 'react';
import { letGo } from '../../../runtime/look';
import { farText } from './finds';

// The list of things to do on a world's ground and, under it, free roam's
// board of jobs (jobs.js): Q and J open it, the page's. Each job says how
// far it is and which way, and what it pays where you stand (jobRank.js's
// standing, said over the board with how many jobs to the next). It is a
// list beside the play, not a screen over it: the world goes on, Tab is
// never held, and the keys are its own only while it has them.
//
// - Opening it frees the pointer (a locked one can't press a row) and puts
//   the keys on the first row you can take; shut, they go back where they
//   were and the pointer is locked again if it was.
// - Up and Down walk the rows; 1 to 9 take that job; Esc and Q are the page's.
// - On something already, the rows are held and the head says what you're
//   on, with the way to give it up beside it.
//
//   <JobBoard world quests jobs at on standing credits coarse onTake onDrop onClose />
//   quests: [{ id, name, about, done }]; jobs: the board's rows (jobPlay.js's
//   view: far, toward, pay, war); at: 'jobs' to open at the board; on: { name,
//   drop } | null, what you're on and whether it can be given up; standing:
//   jobRank.js's standingOf; credits: what one of the wallet's jobDone is worth
export default function JobBoard({ world, quests = [], jobs = [], at = null, on = null, standing = null, credits = 0, coarse = false, onTake, onDrop = null, onClose }) {
  const box = useRef(null);
  const head = useRef(null);
  const opened = useRef(at); // (where it opened: the effect below is the opening's, once)
  const rows = () => [...(box.current?.querySelectorAll('li button:not(:disabled)') ?? [])];
  useEffect(() => {
    const at = opened.current;
    const was = document.activeElement;
    const locked = document.pointerLockElement ?? null;
    letGo(document); // (asked: no menu opens for it, runtime/look.js)
    const el = box.current;
    if (at === 'jobs' && el && head.current) el.scrollTop = head.current.offsetTop - el.firstElementChild.offsetHeight - 8;
    const first = (at === 'jobs' ? el?.querySelector('li[data-job] button:not(:disabled)') : null) ?? el?.querySelector('li button:not(:disabled)') ?? el?.querySelector('.surface-list-close');
    first?.focus({ preventScroll: at === 'jobs' });
    // (the keys back where they were, the canvas, so the game has them again;
    // and the pointer locked again if it was, where the browser lets a key or a click do that)
    return () => {
      if (was?.isConnected && was !== document.body) was.focus?.({ preventScroll: true });
      try {
        if (locked?.isConnected) locked.requestPointerLock?.()?.catch?.(() => {});
      } catch {
        /* not this time: the look's own prompt offers it */
      }
    };
  }, []);
  const onKey = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const all = rows();
      if (!all.length) return;
      const i = all.indexOf(document.activeElement);
      e.preventDefault();
      e.stopPropagation(); // (the arrows walk the list, not you)
      all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1) + (i < 0 && e.key === 'ArrowUp' ? 1 : 0)) % all.length].focus();
    } else if (!on && e.key >= '1' && e.key <= '9' && jobs[Number(e.key) - 1]) {
      e.preventDefault();
      e.stopPropagation();
      onTake(jobs[Number(e.key) - 1].id);
    }
  };
  const more = standing?.more ?? 0;
  return (
    <div ref={box} className="surface-list surface-board" role="dialog" aria-label={`Things to do on ${world}`} onKeyDown={onKey}>
      {/* (a way to shut it under the pointer and the thumb, beside Q and Esc; it stays in view as the list scrolls) */}
      <div className="surface-list-head">
        <p className="surface-list-title">Things to do on {world}</p>
        <button type="button" className="btn btn-ghost btn-sm surface-list-close" onClick={onClose}>
          Close
        </button>
      </div>
      {on && (
        <p className="surface-list-on">
          <span>
            On now: <b>{on.name}</b>
          </span>
          {on.drop && onDrop && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onDrop}>
              Drop it
            </button>
          )}
        </p>
      )}
      {quests.length > 0 && (
        <ul>
          {quests.map((q) => (
            <li key={q.id} data-done={q.done ? '' : undefined}>
              <button type="button" onClick={() => onTake(q.id)} disabled={q.done}>
                <b>{q.name}</b>
                <span>{q.done ? 'Done' : q.about}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {/* free roam's work (jobs.js): taken one at a time, paid every time, a new board once one's done */}
      {jobs.length > 0 && (
        <>
          <p ref={head} className="surface-list-title surface-list-sub">
            Jobs · paid every time
          </p>
          {standing && (
            <p className="surface-list-standing">
              <b>{standing.name}</b> on {world}
              {more > 0 && ` · every job pays ${more * credits} more`}
              {standing.next && ` · ${standing.next.left} more to ${standing.next.name}`}
            </p>
          )}
          <ul>
            {jobs.map((j, i) => (
              <li key={j.id} data-job={j.job}>
                <button type="button" onClick={() => onTake(j.id)} disabled={Boolean(on)} title={on ? 'Finish or drop the one you’re on first' : undefined}>
                  <b>
                    {!coarse && i < 9 && <kbd className="hud-cap">{i + 1}</kbd>}
                    {j.name}
                  </b>
                  <span>{j.about}</span>
                  <small className="surface-list-pay">
                    {j.far != null && (
                      <em>
                        {farText(j.far)} {j.toward}
                      </em>
                    )}
                    {(j.pay + more) * credits} credits
                    {j.war && <i> · counts for your side</i>}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
