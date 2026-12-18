// Teaching (the game UI's design, §9.3 with A21 and A25): one lesson in the prompt's shape at the prompt's place, no
// card and no line of keys: its caps (two for a control taught by two keys), its verb, its thing, and how far it is
// learnt as a figure beside it. By touch no cap: the words alone, at the prompt's place. Takes teach.js's lesson.
//   Teach({ lesson, uses, hand, cut })   lesson.caps: the legends for the hand in use
import Cap from '../menu/Cap.jsx';
import { capOf } from '../menu/cap.js';
import { placeOf, styleOf } from './places.js';
import { USES } from './teach.js';
import Word from './Word.jsx';

export default function Teach({ lesson, uses = 0, hand = 'keys', cut = 'square' }) {
  if (!lesson) return null;
  return (
    <div className="hc-prompt hc-teach" data-on style={styleOf(placeOf('prompt'))}>
      <span className="hc-act">
        {lesson.caps.map((c) => (
          <Cap key={c} cap={capOf(c, hand)} cut={cut} />
        ))}
        <Word size="prompt" role="name">
          {lesson.verb}
        </Word>
        {lesson.thing && <Word size="prompt">{`· ${lesson.thing}`}</Word>}
      </span>
      <span className="hc-act" data-second>
        <Word>{`${uses} of ${USES}`}</Word>
      </span>
    </div>
  );
}
