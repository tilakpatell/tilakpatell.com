import { useEffect, useMemo, useRef, useState } from 'react';
import { dialKey } from './dialKey';
import { medalOf, readBests } from './records';
import './dial.css';

const MEDAL = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };

// The portal gun's dial, opened at its stand in Rick's garage (or from
// anywhere in C-137 with P, or the HUD's chip): every place the garage portal
// can open on, the one it's set to marked. Arrows to move, Enter (or a click)
// to dial, Esc to close. A place the story hasn't opened yet (`locked`: the
// episode that opens it) is dimmed, its note saying so; picking it still
// calls onPick, which says why it won't dial. (The Vindicators' ship asks
// Rick's rooms in it too: `title`, `lead` (the room's question), `foot`.)
// A place with a game won shows its medal and best run (./records.js's
// `tp-rm-bests`, read as it opens; `bests` given instead in the tests).
export default function DimensionDial({ open, items, value, onPick, onClose, title = 'Pick a dimension', lead = null, foot = '↑ ↓ to turn the dial, Enter to set it, Esc to put the gun down', label = 'The portal gun’s dial', bests = null }) {
  const kept = useMemo(() => (open ? (bests ?? readBests()) : {}), [open, bests]);
  const [i, setI] = useState(0);
  const list = useRef(null);
  useEffect(() => {
    if (open) setI(Math.max(0, items.findIndex((d) => d.id === value)));
  }, [open, items, value]);
  useEffect(() => {
    if (!open) return undefined;
    const key = (e) => {
      // (./dialKey.js: a pick or a close is a press, not a key held down; the arrows repeat)
      const k = dialKey(e);
      if (!k) return;
      if (k === 'down') setI((n) => (n + 1) % items.length);
      else if (k === 'up') setI((n) => (n - 1 + items.length) % items.length);
      else if (k === 'pick') onPick(items[i].id);
      else if (k === 'close') onClose();
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [open, items, i, onPick, onClose]);
  useEffect(() => {
    list.current?.children[i]?.scrollIntoView?.({ block: 'nearest' });
  }, [i]);
  if (!open) return null;
  return (
    <div className="rm-dial-box" role="dialog" aria-label={label}>
      <div className="rm-dial-head">
        <span>{title}</span>
        <button type="button" className="rm-icon-btn rm-dial-x" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      {lead && <p className="rm-dial-lead">{lead}</p>}
      <ul ref={list} className="rm-dial-list">
        {items.map((d, n) => (
          <li key={d.id}>
            <button type="button" className="rm-dial-row" data-on={n === i || undefined} data-set={d.id === value || undefined} data-locked={d.locked ? true : undefined} onMouseEnter={() => setI(n)} onClick={() => onPick(d.id)}>
              <b>{d.name}</b>
              {(d.locked ?? d.note) && <span>{d.locked ?? d.note}</span>}
              {kept[d.id] && medalOf(kept[d.id].stars) && (
                <small className="rm-dial-medal" data-medal={medalOf(kept[d.id].stars)}>
                  {'★'.repeat(kept[d.id].stars) + '☆'.repeat(3 - kept[d.id].stars)} {MEDAL[medalOf(kept[d.id].stars)]}, best {Number(kept[d.id].t).toFixed(1)} s
                </small>
              )}
            </button>
          </li>
        ))}
      </ul>
      <p className="rm-dial-foot">{foot}</p>
    </div>
  );
}
