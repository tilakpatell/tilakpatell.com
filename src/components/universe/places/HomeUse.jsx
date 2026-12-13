import { useEffect, useId, useRef, useState } from 'react';
import { CloseButton } from '../../ui';
import { byId } from '../universes';
import { COUNTER } from '../words';
import { homeDo } from './homeDo';
import { useSheet } from './useSheet';
import './stall.css';
import './home.css';

// A thing played or operated, walking a home station (places/homeDo.js): E,
// a controller's X or a tap at a use spot that names a sheet opens it, the
// walk held while it's up (UniverseMap.jsx: the scene frozen). The frame is
// the counter's (the same sheet down the right, stall.css, as HomeCard.jsx
// wears it) in the station's colour; what is in it is the station's own: a
// small game, a dial, a real terminal. A station's sheets are a file of its
// own beside its scene, home/<id>Sheets.jsx, found by its name and fetched
// when one is first opened; it exports a component a sheet, named for it with a capital (the sheet
// `shell` is its `Shell`), its title on it:
//   export function Shell({ doing, hands, close }) { … }
//   Shell.title = 'The shell'; Shell.sub = '…' (under the title; the station's name, unless said)
//     doing: homeDo.at(id) (seen, done, happen, undo, list, count): what it reports is counted;
//     hands: 'keys' | 'pad' | 'touch'; close(): shut the sheet
// Its buttons are reached by the D-pad and pressed by A (useSheet.js); a body that takes typing keeps the
// keys it wants by stopping them where it handles them. A modal.
//
//   <HomeUse use={{ id, sheet }} hands onClose />   id: the station's; sheet: its sheet's name

const SHEETS = import.meta.glob('./home/*Sheets.jsx');

export default function HomeUse({ use, hands = 'keys', onClose, sheets = SHEETS }) {
  const sheet = useRef(null);
  const id = useId();
  const u = byId(use.id);
  const [mine, setMine] = useState(null);
  useEffect(() => {
    let gone = false;
    Promise.resolve(sheets[`./home/${use.id}Sheets.jsx`]?.())
      .then((m) => !gone && setMine(() => m?.[use.sheet.replace(/^./, (c) => c.toUpperCase())] ?? false))
      .catch(() => !gone && setMine(false));
    return () => {
      gone = true;
    };
  }, [use.id, use.sheet, sheets]);
  // (a sheet that isn't there shuts itself: nothing to show, and the walk given back)
  useEffect(() => {
    if (mine === false) onClose();
  }, [mine, onClose]);
  const hold = useSheet(sheet, onClose, '[data-sheet-first]');
  if (!u) return null;
  const Body = mine || null;
  return (
    <div className="stall-scrim" onKeyDown={hold} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={sheet} className="stall-dialog home-card home-use" role="dialog" aria-modal="true" aria-labelledby={id} data-look="home" data-sheet={use.sheet} style={{ '--look': u.accent }}>
        <div className="stall-head">
          <span className="home-card-mark" aria-hidden="true">
            {u.sign?.[0]?.slice(0, 1) ?? '·'}
          </span>
          <h2 id={id} className="stall-title">
            {mine?.title ?? '…'}
            <span>{mine?.sub ?? u.place}</span>
          </h2>
          <CloseButton onClick={onClose} />
        </div>
        <div className="stall-body home-use-body">{Body && <Body doing={homeDo.at(use.id)} hands={hands} close={onClose} />}</div>
        {COUNTER.keys[hands] && (
          <p className="stall-keys" aria-hidden="true">
            {COUNTER.keys[hands].map(([cap, does]) => (
              <span key={cap}>
                <kbd className="kbd">{cap}</kbd>
                {does}
              </span>
            ))}
          </p>
        )}
      </div>
    </div>
  );
}
