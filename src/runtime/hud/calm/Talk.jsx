// A talk (the game UI's design, §10.2 with A20): who speaks, in the accent, and their line under it, at the foot
// above the prompt's place: a caption with the shadow, two lines at most, no box. What you may answer stands above
// it, up to four rows: by keys each wears its number's cap; by a controller only the one in focus wears the confirm's;
// by touch none, the row is the button. The one in focus is at full ink with the accent's bar. Who speaks and what is
// said is the living cast's: plain values here.
//   Talk({ who, words, answers, focus, hand, confirm, cut, onAnswer })
import Cap from '../menu/Cap.jsx';
import { capOf, capWidth } from '../menu/cap.js';
import { placeOf, styleOf } from './places.js';
import { TALK_MAX, answerCap } from './prompt.js';
import Word from './Word.jsx';

export default function Talk({ who, words, answers = [], focus = 0, hand = 'keys', confirm = null, cut = 'square', onAnswer }) {
  if (answers.length > TALK_MAX) throw new Error(`a talk has up to ${TALK_MAX} answers`);
  const touch = hand === 'touch';
  // by a controller the answers out of focus keep the cap's room, so their words stand in one column
  const room = !touch && hand !== 'keys' ? capWidth(capOf(confirm, hand)) : 0;
  return (
    <div className="hc-talk" style={styleOf(placeOf('talk'))}>
      {answers.length > 0 && (
        <div className="hc-answers" role="listbox">
          {answers.map((a, i) => {
            const on = !touch && i === focus;
            return (
              <button key={a} type="button" role="option" aria-selected={on} className="hc-answer" data-focus={on || undefined} onClick={() => onAnswer?.(i)}>
                {on && (
                  <svg className="hc-bar" viewBox="0 0 3 20" aria-hidden="true">
                    <path d="M1.5 0V20" />
                  </svg>
                )}
                {on || hand === 'keys' ? <Cap cap={answerCap({ i, focus, hand, confirm })} cut={cut} /> : room > 0 && <span className="hc-room" style={{ width: `calc(var(--hm-u) * ${room})` }} />}
                <Word size="prompt" role={on ? 'name' : null}>
                  {a}
                </Word>
              </button>
            );
          })}
        </div>
      )}
      <span className="hc-said">
        <Word role="accent">{who}</Word>
        <Word size="prompt" role="name" wrap>
          {words}
        </Word>
      </span>
    </div>
  );
}
