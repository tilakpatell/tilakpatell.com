// A rich asteroid field's name in flight, once it's been scanned: its tag and
// the line aimed at it say “· rich” after the name (market/yields.js's
// gradeOf, words.js's THINGS.graded). Every other place reads its own name, as
// it did. A label is made once a field and kept till the record changes (a
// scan), so the frame's tags take the same string each time. Pure.
//
// createOreLabel({ record }) → { label(row) → the name to show, clear() }
//   (record: the record, or a thunk giving the one the page has now: a new one, Start over's or a
//   load's, makes every label again)
//   row: a tag's row, { id, name, src: { row } } (places/around.js's: its own kind is the shown
//   one, “wonder”, so the field's is src.row.kind's), or { id, kind, name }; record: explore/record.js's (or null: no scans,
//   only names); clear(): the labels made again (on a scan)

import { parseSpaceId } from '../../../lib/space/address.js';
import { gradeOf } from '../market/yields';
import { THINGS } from '../words';

export function createOreLabel({ record = null } = {}) {
  const made = new Map(); // id → label, for a field only
  let was = null; // (the record the labels were made by)
  return {
    label(row) {
      if ((row?.src?.row?.kind ?? row?.kind) !== 'field' || !row.name) return row?.name;
      const now = typeof record === 'function' ? record() : record;
      if (now !== was) (made.clear(), (was = now));
      let text = made.get(row.id);
      if (text === undefined) {
        const p = parseSpaceId(row.id);
        const seen = Boolean(p && now?.isThingScanned?.([p.sx, p.sy, p.sz], row.id));
        const grade = gradeOf('field', row.id);
        text = seen && grade === 'rich' ? `${row.name}${THINGS.graded(grade)}` : row.name;
        if (made.size > 512) made.clear(); // (the fields flown past, not every one ever)
        made.set(row.id, text);
      }
      return text;
    },
    clear() {
      made.clear();
    },
  };
}
