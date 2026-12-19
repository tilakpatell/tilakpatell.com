import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RiComputerLine, RiMacbookLine, RiShareForwardLine, RiTabletLine } from 'react-icons/ri';
import { CloseButton, CopyButton } from '../ui';
import { IconUniverse } from '../icons';
import { useDialog } from '../../lib/useDialog';
import { linkFor } from './rules';
import './handheld.css';

// What a phone is told when it asks for the universe or one of its worlds
// (Handheld.jsx): the place needs a bigger screen, which ones will do, and
// the link to open there. The classic site stays underneath; Keep reading
// goes back to it. A sheet from the foot of the screen, short enough that
// the page it came from still shows above it, on the house dialog's surface
// in the colour that's on, under a strip of sky drawn in CSS (no 3D here).
// It answers a tap; the front door never opens it (Handheld.jsx).

const DEVICES = [
  { label: 'Laptop', Icon: RiMacbookLine },
  { label: 'Desktop', Icon: RiComputerLine },
  { label: 'iPad', Icon: RiTabletLine },
];

const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

export default function BigScreen({ name = null, path = null, onClose }) {
  const sheet = useRef(null);
  const main = useRef(null);
  const ids = useId();
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const url = linkFor(path, `${window.location.origin}${window.location.pathname}`);
  const share = async () => {
    try {
      await navigator.share({ title: name ? `${name}, in Tilak Patel’s universe` : 'Tilak Patel’s universe', text: 'Open this on a laptop, a desktop or an iPad.', url });
    } catch (err) {
      if (err?.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 2000);
      } catch {
        // clipboard unavailable
      }
    }
  };

  // focus in (on Keep reading), kept in, and given back on the way out; Esc
  // closes; the page under it stays put (the shell's one dialog behaviour)
  useDialog({ onClose, ref: sheet, focus: main });

  return createPortal(
    <div className="big-screen-veil" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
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
              ? `${name} is one of the site’s 3D worlds. Like the rest of the universe, it’s built for more room and more power than a phone has.`
              : 'The site is also a universe of 3D worlds to fly to and play in, built for more room and more power than a phone has.'}{' '}
            Everything about Tilak is here, in the classic site.
          </p>
          <ul className="big-screen-devices" aria-label="Where it opens">
            {DEVICES.map(({ label, Icon }) => (
              <li key={label} className="chip">
                <Icon className="h-4 w-4 flex-none" aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
          <div className="big-screen-actions">
            <button ref={main} type="button" className="btn btn-primary" onClick={onClose}>
              Keep reading
            </button>
            {canShare() ? (
              <button type="button" className="btn btn-ghost" onClick={share}>
                <RiShareForwardLine className="h-4 w-4" aria-hidden="true" />
                <span aria-live="polite">{copied ? 'Link copied' : 'Send the link'}</span>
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
