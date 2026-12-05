import { useEffect, useId, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAchievements } from '../Achievements';
import { CloseButton } from '../ui';
import { focusBack, wrapFocus } from '../../lib/focus';
import { local } from '../../lib/hooks';
import { KEEP } from './redbook/keep';
import { SAVE } from './road/entry';
import { WAYS, waysProgress } from './ways';
import '../../styles/lazy/ways.css';

const focusables = (el) => [...el.querySelectorAll('button, a[href]')].filter((x) => !x.disabled && x.getClientRects().length > 0);

// The ways through Middle-earth (./ways.js), as a guide any part can open:
// the Red Book, the Road and the chapters, a card each, with what it is,
// how far you have gone in it and the way to it; the one you are in says
// so and its button closes the guide. A modal as the party’s is: on the
// body, a scrim, focus in and kept in, Esc first, keys kept from the world
// under it, focus back to what opened it.
export default function Ways({ here, onClose }) {
  return createPortal(<Sheet here={here} onClose={onClose} />, document.body);
}

function Sheet({ here, onClose }) {
  const navigate = useNavigate();
  const { unlocked } = useAchievements();
  const sheet = useRef(null);
  const id = useId();
  // (read as the guide opens: a save only changes in the part that writes it)
  const progress = useMemo(() => waysProgress({ keep: local.get(KEEP.key, null), road: local.get(SAVE.key, null), unlocked }), [unlocked]);

  useEffect(() => {
    const was = document.activeElement;
    sheet.current?.querySelector('[data-first]')?.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !sheet.current) return;
      const next = wrapFocus(focusables(sheet.current), document.activeElement, e.shiftKey);
      if (!next) return;
      e.preventDefault();
      next.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      focusBack(was);
    };
  }, [onClose]);

  // (the world under it listens on the window: an arrow would turn a page)
  const hold = (e) => {
    if (!e.metaKey && !e.ctrlKey && !e.altKey) e.stopPropagation();
  };
  const go = (w) => {
    onClose();
    if (w.id !== here) navigate(w.to);
  };

  return (
    <div className="me-ways-scrim" onKeyDown={hold} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={sheet} className="me-ways card dialog" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
        <div className="me-ways-head">
          <div>
            <p className="eyebrow">Middle-earth</p>
            <h2 id={`${id}-title`} className="dialog-title">
              Three ways through
            </h2>
          </div>
          <CloseButton onClick={onClose} />
        </div>
        <p className="me-ways-lead">One tale, told three ways. They are the same places each time, and you can step from one to another wherever you are.</p>
        <ol className="me-ways-list">
          {WAYS.map((w, i) => (
            <li key={w.id} className="me-ways-way" data-here={w.id === here || undefined}>
              <p className="me-ways-verb">
                <span aria-hidden="true">{i + 1}</span> {w.verb}
              </p>
              <h3 className="me-ways-name">{w.name}</h3>
              <p className="me-ways-line">{w.line}</p>
              <p className="me-ways-far">{progress[w.id]}</p>
              <button type="button" className={`btn btn-sm ${w.id === here ? 'btn-ghost' : 'btn-primary'}`} data-first={i === 0 || undefined} onClick={() => go(w)}>
                {w.id === here ? 'You are here · Stay' : w.go}
              </button>
            </li>
          ))}
        </ol>
        <p className="me-ways-fine">New here? Ride the Road first, then play the chapters. You can open this guide again from any of the three.</p>
      </div>
    </div>
  );
}
