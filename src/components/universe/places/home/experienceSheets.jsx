import { useMemo, useState } from 'react';
import { roles } from '../../../../data/roles';
import { QUIZ_START, pickAnswer, questionsOf } from './experience/quiz';

// The hall of roles’ sheets (places/HomeUse.jsx opens them, by name):
// `questions`, three questions at the crossing’s lectern, each answered from
// what the hall’s walls say (experience/quiz.js makes them from the roles’
// data). A wrong answer is crossed out and the sheet says where to read; the
// third right is the station’s thing to do (`win`, `questions`). Pressed by
// a pointer, a tap, or a controller’s D-pad and A along the answers.

export function Questions({ doing }) {
  const questions = useMemo(() => questionsOf(roles), []);
  const [state, setState] = useState(() => (doing.done('questions') ? { ...QUIZ_START, at: questions.length, done: true } : QUIZ_START));
  const pick = (k) => {
    const next = pickAnswer(state, questions, k);
    if (next === state) return;
    setState(next);
    if (next.done) doing.happen({ by: 'win', id: 'questions' });
  };
  if (state.done)
    return (
      <div className="home-quiz">
        <p className="home-quiz-ask">All three answered.</p>
        <p className="home-quiz-say">Each one is on the walls here, and on the Experience page.</p>
        <p className="home-quiz-answers">
          <a className="home-card-link" href="/experience" data-sheet-first="">
            The Experience page
          </a>
        </p>
      </div>
    );
  const q = questions[state.at];
  return (
    <div className="home-quiz">
      <p className="home-quiz-count">
        Question {state.at + 1} of {questions.length}
      </p>
      <p className="home-quiz-ask">{q.ask}</p>
      <p className="home-quiz-answers">
        {q.options.map((o, k) => (
          <button key={o} type="button" className="home-card-link" data-out={state.out.includes(k) || undefined} disabled={state.out.includes(k)} data-sheet-first={k === 0 ? '' : undefined} onClick={() => pick(k)}>
            {o}
          </button>
        ))}
      </p>
      <p className="home-quiz-say" role="status" aria-live="polite">
        {state.last === 'wrong' ? `Not that one. It is on the walls: ${q.where.toLowerCase()}.` : state.last === 'right' ? 'Right. The next one.' : `Read it here: ${q.where.toLowerCase()}.`}
      </p>
    </div>
  );
}

Questions.title = 'Three questions';
Questions.sub = 'Answered from the hall’s walls';
