import { useEffect, useId, useRef } from 'react';
import { CloseButton } from '../../ui';
import { readPad } from '../../games/pad';
import { focusBack, wrapFocus } from '../../../lib/focus';
import { FAMILY_LOOK } from '../market/looks';
import MarketTab from './MarketTab';
import './stall.css';

// A stall's dialog, walking a docked station (docks lane 4b): what it sells,
// at the station's own prices in the money of the ship you fly, bought and
// sold as the side panel's market does (MarketTab.jsx given the stall's
// family: its rows alone, and its family's sell-all); the exchange's terminal
// the whole board. Opened by E, a controller's X or a tap by a stall
// (places/spots.js's spotNear, scene.js), the walk held while it's up
// (UniverseMap.jsx: the scene frozen). A modal, as the party's is: focus in
// and kept in, Esc, a controller's B and the close button shut it, focus
// back to the page. Over the map, in its dark scope, as the panel's market.
//
//   <StallDialog stall={{ spot, dest }} crew onClose />
//     spot: spots.js's; dest: the docked station's place row (MarketTab's dest)

// (how often it looks at a controller: a press is longer, as the scene's own poll has it; no frame of its own,
// the frames being the runtime's, docs/health/RULES.md)
const PAD_POLL = 50;
const focusables = (el) => [...el.querySelectorAll('button, a[href], input, [tabindex]')].filter((x) => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length > 0);

export default function StallDialog({ stall, crew, onClose }) {
  const { spot, dest } = stall;
  const sheet = useRef(null);
  const id = useId();

  useEffect(() => {
    const was = document.activeElement;
    const into = setTimeout(() => (sheet.current?.querySelector('.universe-market-acts button:not(:disabled)') ?? sheet.current?.querySelector('button'))?.focus({ preventScroll: true }), 0);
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
    // (B on a controller: the press that opened it was X, so B is seen only from up to down)
    let held = true;
    const poll = setInterval(() => {
      const b = Boolean(readPad()?.b);
      if (b && !held) onClose();
      held = b;
    }, PAD_POLL);
    return () => {
      clearTimeout(into);
      clearInterval(poll);
      window.removeEventListener('keydown', onKey, true);
      focusBack(was, () => null);
    };
  }, [onClose]);

  // (a key pressed in it goes no further: the walk under it listens on the window)
  const hold = (e) => {
    if (!e.metaKey && !e.ctrlKey && !e.altKey) e.stopPropagation();
  };
  const colour = spot.family ? FAMILY_LOOK[spot.family]?.colour : null;
  return (
    <div className="stall-scrim" onKeyDown={hold} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={sheet} className="stall-dialog" role="dialog" aria-modal="true" aria-labelledby={id} data-spot={spot.kind} data-family={spot.family ?? undefined} style={colour ? { '--c': colour } : undefined}>
        <div className="stall-head">
          <h2 id={id} className="stall-title">
            {spot.sign}
            <span>{dest?.name}</span>
          </h2>
          <CloseButton onClick={onClose} />
        </div>
        <MarketTab dest={dest} crew={crew} family={spot.family} />
      </div>
    </div>
  );
}
