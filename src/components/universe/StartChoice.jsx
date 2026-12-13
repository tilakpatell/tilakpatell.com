import { useEffect, useRef, useState } from 'react';
import { useDialog } from '../../lib/useDialog';
import { IconClassic, IconUniverse } from '../icons';

// Over the universe at the front door, for a visitor the welcome didn't ask
// (components/launch plays only on a page that opens at the front door: this
// is one who came in by a link to another page and reached the front door
// from there with no pick kept, or a visit driven by a script): how would
// you like to look round? Two ways, side by side, each saying what it is.
// Remembered unless told not to; the view switch in the nav and on the map
// (ViewSwitch.jsx) changes it. A modal dialog as the shell's are
// (lib/useDialog): focus goes in on the first way, Tab stays in the card,
// and Escape takes the way already behind it, the universe, without
// remembering it, so the card asks again next time.
const OPTIONS = [
  { id: 'universe', Icon: IconUniverse, title: 'Fly through the universe', text: 'Pilot a ship to my pages and to the worlds I love.' },
  { id: 'home', Icon: IconClassic, title: 'Read the classic site', text: 'The same site as pages: experience, projects and résumé.' },
];

export default function StartChoice({ onPick }) {
  const [remember, setRemember] = useState(true);
  const first = useRef(null);
  const card = useDialog({ open: true, modal: true, lock: false, focus: first, onClose: () => onPick('universe', false) });
  useEffect(
    () => () => {
      // (the tile that had the focus goes with it: the page has it next, as after the welcome)
      if (document.activeElement === document.body) document.getElementById('main')?.focus({ preventScroll: true });
    },
    [],
  );
  return (
    <div ref={card} className="start-choice" role="dialog" aria-modal="true" aria-labelledby="start-title">
      <div className="start-card dialog">
        <h2 id="start-title" className="start-title">
          How would you like to look around?
        </h2>
        <div className="start-options">
          {OPTIONS.map(({ id, Icon, title, text }, n) => (
            <button key={id} ref={n === 0 ? first : undefined} type="button" className="start-option" data-main={n === 0 ? '' : undefined} onClick={() => onPick(id, remember)}>
              <Icon className="start-option-icon" aria-hidden="true" />
              <span className="start-option-title">{title}</span>
              <span className="start-option-text">{text}</span>
            </button>
          ))}
        </div>
        <div className="start-foot">
          <label className="start-remember">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember my choice
          </label>
          <p className="start-note">The view switch changes this later.</p>
        </div>
      </div>
    </div>
  );
}
