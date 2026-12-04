import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { RiComputerLine, RiMacbookLine, RiShareForwardLine, RiTabletLine } from 'react-icons/ri';
import { CloseButton, CopyButton } from '../ui';
import { IconUniverse } from '../icons';
import { linkFor } from './rules';
import './handheld.css';

// What a phone is told when it asks for the universe or one of its worlds
// (Handheld.jsx): the place needs a bigger screen, which ones will do, and
// the link to open there. The classic site stays underneath; Keep reading
// goes back to it. A sheet from the foot of the screen, the house dialog's
// surface in the colour that's on, over a sky drawn in CSS (no 3D here).

const DEVICES = [
  { label: 'Laptop', Icon: RiMacbookLine },
  { label: 'Desktop', Icon: RiComputerLine },
  { label: 'iPad', Icon: RiTabletLine },
];

const focusables = (el) => [...el.querySelectorAll('button, a[href]')].filter((b) => !b.disabled);
const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

export default function BigScreen({ name = null, path = null, onClose }) {
  const sheet = useRef(null);
  const main = useRef(null);
  const ids = useId();
  const url = linkFor(path, `${window.location.origin}${window.location.pathname}`);
  const share = () => navigator.share({ title: name ? `${name}, in Tilak Patel’s universe` : 'Tilak Patel’s universe', text: 'Open this on a laptop, a desktop or an iPad.', url }).catch(() => {});

  // focus in, kept in, and given back on the way out; Esc closes; the page
  // under it stays put
  useEffect(() => {
    const back = document.activeElement;
    const into = requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'Tab' && sheet.current) {
        const all = focusables(sheet.current);
        if (!all.length) return;
        const [first, last] = [all[0], all.at(-1)];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (!sheet.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(into);
      window.removeEventListener('keydown', onKey, true);
      html.style.overflow = overflow;
      if (back instanceof HTMLElement) back.focus({ preventScroll: true });
    };
  }, [onClose]);

  return createPortal(
    <div className="big-screen-veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={sheet} className="big-screen card dialog" role="dialog" aria-modal="true" aria-labelledby={`${ids}-title`} aria-describedby={`${ids}-text`}>
        <div className="big-screen-sky" aria-hidden="true">
          <span className="big-screen-planet" />
          <span className="big-screen-moon" />
          <span className="big-screen-badge">
            <IconUniverse />
          </span>
        </div>
        <CloseButton className="big-screen-x" onClick={onClose} />
        <div className="big-screen-body">
          <p className="eyebrow">For bigger screens</p>
          <h2 id={`${ids}-title`} className="dialog-title big-screen-title">
            {name ?? 'The universe'} needs a bigger screen
          </h2>
          <p id={`${ids}-text`} className="big-screen-text">
            {name
              ? `${name} is one of the site’s 3D worlds, and like the rest of the universe it’s built for more room and more power than a phone has.`
              : 'Past these pages, the site is a universe of 3D worlds to fly to and play in: a galaxy far, far away, Middle-earth, Hogwarts and more. It’s built for more room and more power than a phone has.'}
          </p>
          <ul className="big-screen-devices" aria-label="Where it opens">
            {DEVICES.map(({ label, Icon }) => (
              <li key={label} className="chip">
                <Icon className="h-4 w-4 flex-none" aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
          <p className="big-screen-text">Open it on one of these to take it for a spin. Everything about Tilak is right here, in the classic site.</p>
          <div className="big-screen-actions">
            <button ref={main} type="button" className="btn btn-primary" onClick={onClose}>
              Keep reading
            </button>
            {canShare() ? (
              <button type="button" className="btn btn-ghost" onClick={share}>
                <RiShareForwardLine className="h-4 w-4" aria-hidden="true" /> Send the link
              </button>
            ) : (
              <CopyButton text={url} label="Copy the link" className="btn btn-ghost" />
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
