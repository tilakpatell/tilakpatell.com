// The Red Book read at Bilbo's desk in Bag End (./bagend/): the page's
// number, its date and title, its few sentences of the tale, the line a
// touched toy says, and the turns and the way back up. The words are the
// book's own (../redbook/pages.js); the 3D is the scene's.
//
//   <Reading page={{ index, title }} say={line | null} touch onTurn(±1) onStand />

import { BACK, PAGES } from '../redbook/pages';

export default function Reading({ page, say, touch, onTurn, onStand }) {
  const index = page?.index ?? 0;
  const p = PAGES[index] ?? null;
  const back = p ? null : BACK[index - PAGES.length];
  const last = PAGES.length + BACK.length - 1;
  return (
    <div className="shire-panel shire-panel-read" role="region" aria-label="The Red Book">
      <p className="shire-panel-help">
        {p ? `${index + 1} of ${PAGES.length} · ${p.date}` : 'The back of the book'}
      </p>
      <p className="shire-panel-title">{p?.title ?? back?.title ?? 'The Red Book'}</p>
      {p?.tale && <p className="shire-panel-say">{p.tale}</p>}
      <p className="shire-panel-help" aria-live="polite">
        {say ?? (touch ? 'Touch what stands up on the page.' : 'Click what stands up on the page.')}
      </p>
      <div className="shire-panel-row">
        <button type="button" className="btn btn-ghost btn-sm" disabled={index <= 0} onClick={() => onTurn(-1)}>
          {!touch && <kbd className="key-first">←</kbd>} Back
        </button>
        <button type="button" className="btn btn-primary btn-sm" disabled={index >= last} onClick={() => onTurn(1)}>
          {!touch && <kbd className="key-first">→</kbd>} Turn the page
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onStand}>
          {!touch && <kbd className="key-first">Esc</kbd>} Stand up
        </button>
      </div>
    </div>
  );
}
