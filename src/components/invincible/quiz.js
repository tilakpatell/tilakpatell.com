// The page's pop quiz on the comic: each question, its answers, the right
// one and why (from the same sources as run.js). Nothing here touches the
// DOM.

export const QUIZ = [
  { id: 'issues', q: 'How many issues did the comic run to?', options: ['100', '144', '200', '250'], answer: '144', why: 'From #1 in January 2003 to a double-sized #144 in February 2018, collected in 25 trades.' },
  { id: 'guardians', q: 'Which issue do the Guardians of the Globe die in?', options: ['#1', '#7', '#50', '#100'], answer: '#7', why: 'Omni-Man kills the whole team in #7, the last issue Cory Walker drew before Ryan Ottley took over.' },
  { id: 'artist', q: 'Who drew most of the run?', options: ['Cory Walker', 'Ryan Ottley', 'Robert Kirkman'], answer: 'Ryan Ottley', why: 'Ottley drew 127 of the 144 issues. Kirkman wrote every one; Walker drew the first seven and came back later.' },
  { id: 'titles', q: 'Most of the trades are named after what?', options: ['Sitcoms', 'Planets', 'Rock songs', 'Viltrumite words'], answer: 'Sitcoms', why: 'Family Matters, Eight Is Enough, Perfect Strangers, Happy Days, Full House… all but five of the 25.' },
  { id: 'odd', q: 'Which of these trades is not named after a sitcom?', options: ['Happy Days', 'The Viltrumite War', 'Family Ties', 'Growing Pains'], answer: 'The Viltrumite War', why: 'Volume 14, #71 to #78. The others are volumes 11, 16 and 13.' },
  { id: 'eve', q: 'Atom Eve first appears in which issue?', options: ['#1', '#2', '#13', '#61'], answer: '#2', why: 'February 2003, a month after Mark. #61 is Conquest’s, the one she barely survives.' },
  { id: 'thragg', q: 'What is Thragg’s title?', options: ['Emperor', 'Grand Regent', 'High Lord', 'General'], answer: 'Grand Regent', why: 'The Grand Regent of the Viltrum Empire, until #140.' },
  { id: 'end', q: 'Where does the run leave Mark?', options: ['Back in school', 'Ruling the Viltrum Empire', 'Lost in another world', 'Retired on Earth'], answer: 'Ruling the Viltrum Empire', why: 'Nolan leaves him the empire in #141; #144 skips centuries ahead, and Mark is still at its head.' },
];

// picks: { [question id]: the answer chosen }
export const grade = (picks) => QUIZ.reduce((n, q) => n + (picks[q.id] === q.answer ? 1 : 0), 0);

// what the score says about the reader
export function rank(score, of) {
  if (score === of) return 'Every one right. You’ve read the whole run, haven’t you?';
  if (score >= of * 0.75) return 'Nearly all of it. A trade or two still on the shelf.';
  if (score >= of * 0.4) return 'Halfway there. Start again at Family Matters.';
  if (score > 0) return 'You’ve seen the show. The comic is waiting.';
  return 'Not one. Go and read #1; it’s where everyone starts.';
}
