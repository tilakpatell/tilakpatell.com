import { useEffect, useRef, useState } from 'react';
import { QUIZ, grade, rank } from './quiz';

// The pop quiz: a question at a time, its answer and why straight after,
// and a score at the end.
//
//   onAnswer(right): an answer is in (the page plays its sound)
//   onDone(score, of): the last one is in

export default function Quiz({ onAnswer, onDone }) {
  const [at, setAt] = useState(0);
  const [picks, setPicks] = useState({});
  const panel = useRef(null);
  const advanceFocus = useRef(false);
  useEffect(() => {
    if (!advanceFocus.current) return;
    advanceFocus.current = false;
    panel.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [at]);
  const done = at >= QUIZ.length;
  const q = QUIZ[at];
  const picked = q ? picks[q.id] : undefined;

  const choose = (option) => {
    if (picked !== undefined) return;
    const next = { ...picks, [q.id]: option };
    setPicks(next);
    onAnswer?.(option === q.answer);
  };

  const onward = () => {
    advanceFocus.current = true;
    const n = at + 1;
    setAt(n);
    if (n >= QUIZ.length) onDone?.(grade(picks), QUIZ.length);
  };

  const again = () => {
    advanceFocus.current = true;
    setPicks({});
    setAt(0);
  };

  if (done) {
    const score = grade(picks);
    return (
      <div className="inv-quiz" ref={panel} data-done="">
        <p className="inv-quiz-score">
          {score}
          <span> / {QUIZ.length}</span>
        </p>
        <p className="inv-quiz-rank" aria-live="polite">
          {rank(score, QUIZ.length)}
        </p>
        <button type="button" className="btn btn-primary" onClick={again}>
          Again
        </button>
      </div>
    );
  }

  return (
    <div className="inv-quiz" ref={panel}>
      <p className="inv-quiz-n">
        Question {at + 1} of {QUIZ.length}
      </p>
      <fieldset className="inv-quiz-set">
        <legend className="inv-quiz-q">{q.q}</legend>
        <div className="inv-quiz-options">
          {q.options.map((o) => (
            <button key={o} type="button" className="inv-quiz-option" aria-pressed={picked === o} data-right={picked !== undefined && o === q.answer ? '' : undefined} data-wrong={picked === o && o !== q.answer ? '' : undefined} disabled={picked !== undefined && picked !== o && o !== q.answer} onClick={() => choose(o)}>
              {o}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="inv-quiz-after" aria-live="polite">
        {picked !== undefined && (
          <>
            <p className="inv-quiz-why">
              <b>{picked === q.answer ? 'Right.' : `No: ${q.answer}.`}</b> {q.why}
            </p>
            <button type="button" className="btn btn-primary" onClick={onward}>
              {at + 1 < QUIZ.length ? 'Next question' : 'See the score'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
