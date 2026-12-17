// The dialog (the game UI's design, §5, A22): the one question that stops you. A sheet in the middle: one panel of the
// kit's glass, 480 u to 560 u wide, edged and lit, over the held picture; a title, the skin's edge, one line, two to
// four answers as rows, the safe one in focus. It must not read as more of the menu. A row wears a cap only when that
// key does that row from anywhere in the dialog (Esc on the safe one), never the confirm's; what cannot be undone is a
// hold on its row (§4.7, A28): the confirm's cap at its end while in focus, its outline closing.
//   Dialog({ title, line, answers: [{ words, cap, hold, warn }], focus, held, look, width, onAnswer, onFocus })
//     cap: the row's own key, or null;  hold: the row is held to confirm: its share, 0 to 1;  confirm: the confirm's cap
import Cap from './Cap.jsx';
import Row from './Row.jsx';
import { Rule } from './Edge.jsx';

export const DIALOG_W = Object.freeze({ min: 480, max: 560 });

export default function Dialog({ title, line, answers, focus = 0, held = null, look, width = 520, confirm = null, onAnswer, onFocus }) {
  if (answers.length < 2 || answers.length > 4) throw new Error(`a dialog has two to four answers, not ${answers.length}`);
  const w = Math.max(DIALOG_W.min, Math.min(DIALOG_W.max, width));
  return (
    <div className="hm-root hm-cover" style={look?.vars}>
      {held && <img className="hm-held" alt="" src={held} />}
      <div className="hm-dialog" role="alertdialog" aria-modal="true" aria-label={title} style={{ '--hm-dialog-w': w }}>
        <h2 className="hm-title">{title}</h2>
        <Rule edge={look?.edge} width={w - 32} />
        <p className="hm-line">{line}</p>
        <div className="hm-list">
          {answers.map((a, i) => (
            <Row
              key={a.words}
              name={a.words}
              focus={i === focus}
              edge={look?.edge}
              className={a.warn ? 'hm-act' : ''}
              data-warn={a.warn || undefined}
              end={a.hold != null ? i === focus && <Cap cap={confirm} cut={look?.cut} hold={a.hold} /> : <Cap cap={a.cap ?? null} cut={look?.cut} />}
              onConfirm={() => onAnswer?.(i)}
              onFocus={() => onFocus?.(i)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
