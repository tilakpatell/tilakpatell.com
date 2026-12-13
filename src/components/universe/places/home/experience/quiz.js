// The hall of roles’ three questions (a thing to do: home/experience.js’s
// `questions` row, asked at the crossing’s lectern in the sheet of
// home/experienceSheets.jsx). Each is answered from what the hall’s walls
// say, and all three are made from the roles’ data (src/data/roles.js), so
// nothing is said of the owner’s work that its page does not say: which role
// came first (the timeline on the floor), whose work a plaque’s summary is
// (the alcoves’ plaques), and which tool was used at a role (the instrument
// room’s wall of tools). Pure.
//
//   questionsOf(roles) → [{ ask, options: [4 strings], answer (its index), where }], three, or none for
//     fewer than four roles. roles as src/data/roles.js gives them, newest first.
//   QUIZ_START, pickAnswer(state, questions, k) → state { at, out: [crossed-out answers], last, done }:
//     a right answer goes on to the next, a wrong one is crossed out (pressed again, nothing), the third
//     right is done; last 'right' | 'wrong' | null

const N = 4;

// the answer and three others, turned round so the right one is not always first
const laid = (answer, others, turn) => {
  const all = [answer, ...others.slice(0, N - 1)];
  const k = turn % N;
  const options = [...all.slice(N - k), ...all.slice(0, N - k)];
  return { options, answer: options.indexOf(answer) };
};
// a role’s summary or tool says nothing of whose it is
const names = (text, r) => text.includes(r.company) || text.includes(r.short);

export function questionsOf(roles) {
  if (!Array.isArray(roles) || roles.length < N) return [];
  const old = [...roles].reverse();
  const out = [];
  // 1. which came first: the oldest and the next three newest
  const first = old[0];
  out.push({ ask: 'Which of these roles came first?', ...laid(first.company, [...roles].slice(0, N - 1).map((r) => r.company), 1), where: 'The timeline down the nave’s floor, the oldest by the lobby' });
  // 2. whose work: a summary from the middle of the hall that does not name its own company
  const mid = Math.floor(old.length / 2);
  const order = [...old.slice(mid), ...old.slice(0, mid)];
  const whose = order.find((r) => !names(r.summary, r)) ?? order[0];
  out.push({ ask: `Whose work was this? “${whose.summary}”`, ...laid(whose.company, roles.filter((r) => r !== whose).map((r) => r.company), 2), where: 'The plaques in the alcoves, a role each' });
  // 3. which tool: one used at a role and at no other, against three that were used elsewhere and not there
  const only = (r) => r.stack.filter((t) => !names(t, r) && roles.every((x) => x === r || !x.stack.includes(t)));
  const at = order.find((r) => r !== whose && only(r).length) ?? null;
  if (at) {
    const elsewhere = [];
    for (const r of roles) if (r !== at) for (const t of only(r)) if (!elsewhere.includes(t) && elsewhere.length < N - 1 && !elsewhere.some((e) => roles.find((x) => x.stack.includes(e)) === r)) elsewhere.push(t);
    if (elsewhere.length === N - 1) out.push({ ask: `Which of these was used at ${at.company}?`, ...laid(only(at)[0], elsewhere, 3), where: 'The instrument room’s wall of tools, west of the crossing' });
  }
  return out.length === 3 ? out : [];
}

export const QUIZ_START = Object.freeze({ at: 0, out: Object.freeze([]), last: null, done: false });

export function pickAnswer(state, questions, k) {
  if (state.done || state.out.includes(k)) return state;
  const q = questions[state.at];
  if (!q) return state;
  if (k !== q.answer) return { ...state, out: [...state.out, k], last: 'wrong' };
  const at = state.at + 1;
  return { at, out: [], last: 'right', done: at >= questions.length };
}
