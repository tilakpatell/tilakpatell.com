// The dialog (the game UI's design, §5, A22): the one question that stops you. A sheet in the middle: one panel of the
// kit's glass, 480 u to 560 u wide, edged and lit, over the held picture; a title, the skin's edge, one line, two to
// four answers as rows, the safe one in focus. It must not read as more of the menu.
//   Dialog({ title, line, answers: [{ words, cap }], focus, held, look, width, onAnswer, onFocus })
import Cap from './Cap.jsx';
import Row from './Row.jsx';
import { Rule } from './Edge.jsx';

export const DIALOG_W = Object.freeze({ min: 480, max: 560 });

export default function Dialog({ title, line, answers, focus = 0, held = null, look, width = 520, onAnswer, onFocus }) {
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
            <Row key={a.words} name={a.words} focus={i === focus} edge={look?.edge} end={<Cap cap={a.cap} cut={look?.cut} />} onConfirm={() => onAnswer?.(i)} onFocus={() => onFocus?.(i)} />
          ))}
        </div>
      </div>
    </div>
  );
}
