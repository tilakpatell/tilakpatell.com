// A list, and a list longer than its window (the game UI's design, §5, §13): only the rows in view are drawn, at most
// 30, and the rule fades at the edge that has more (window.js). The rows are drawn by the caller, one at a time.
//   List({ count, first = 0, size = 30, row: (i) => node, label })
import { windowOf } from './window.js';

export default function List({ count, first = 0, size, row, label }) {
  const w = windowOf({ count, first, size });
  return (
    <div className="hm-list" role="group" aria-label={label}>
      {w.more.before && <i className="hm-more" data-at="before" aria-hidden="true" />}
      {Array.from({ length: w.last - w.first }, (_, k) => row(w.first + k))}
      {w.more.after && <i className="hm-more" data-at="after" aria-hidden="true" />}
    </div>
  );
}
