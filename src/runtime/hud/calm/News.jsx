// The line of news (the game UI's design, §7.3 with A26): top centre, one at a time, a line at the prompt's size and
// a second under it at the label's. News that can be acted on carries one cap and one verb at its end and is a button
// for a mouse and a finger. More than three waiting are told as a count. Takes news.js's queue.
//   News({ queue, hand, cut, onAct })   its line goes in 150 ms when another waits, else in 400 ms (outOf)
import Cap from '../menu/Cap.jsx';
import { capOf } from '../menu/cap.js';
import { outOf } from './news.js';
import { placeOf, styleOf } from './places.js';
import Word from './Word.jsx';

export default function News({ queue, hand = 'keys', cut = 'square', onAct }) {
  const up = queue?.up;
  if (!up) return null;
  const { item } = up;
  // the act, when there is one, at the first line's end: one cap and one verb
  const act = item.act && (
    <span className="hc-act" data-second>
      <Cap cap={capOf(item.act.cap, hand)} cut={cut} />
      <Word>{item.act.verb}</Word>
    </span>
  );
  const line = (
    <>
      <span className="hc-act" data-line>
        <Word size="prompt" role={item.kind === 'arrived' ? 'name' : null}>
          {item.words}
        </Word>
        {act}
      </span>
      {item.second && <Word>{item.second}</Word>}
    </>
  );
  return (
    <div className="hc-news" role="status" aria-live="polite" data-kind={item.kind} data-going={outOf(queue) === 150 ? 'next' : 'last'} style={styleOf(placeOf('news'))}>
      {item.act ? (
        <button type="button" className="hc-told" onClick={onAct}>
          {line}
        </button>
      ) : (
        line
      )}
      {queue.more > 0 && <Word>{`and ${queue.more} more`}</Word>}
    </div>
  );
}
