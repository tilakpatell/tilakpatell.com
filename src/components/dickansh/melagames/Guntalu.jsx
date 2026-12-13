import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../../../lib/hooks';
import { PITS, legal, ownerOf, pick, play, start, winner } from './guntalu';

// Vamana guntalu, drawn (./guntalu.js has its rules): the board from above,
// your row along the bottom, the keeper's along the top, the seeds going
// round against the clock. Press one of your pits to lift it; the sowing is
// shown a seed at a time (all at once where less motion is asked for), then
// the keeper plays.
//
// <Guntalu onDone(lead) /> (lead: your seeds less the keeper's)

const TOP = [13, 12, 11, 10, 9, 8, 7];
const BOTTOM = [0, 1, 2, 3, 4, 5, 6];
const WHAT = { pasu: 'A pasu: four in a pit, taken.', take: 'Taken from beyond the empty pit.' };

export default function Guntalu({ onDone }) {
  const [s, setS] = useState(start);
  const [shown, setShown] = useState(() => ({ pits: start().pits, store: [0, 0], at: -1 }));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  // a turn shown step by step, then `after`
  const run = (from, result, after) => {
    const { steps, state } = result;
    const settle = () => {
      setShown({ pits: state.pits, store: state.store, at: -1 });
      setS(state);
      after(state);
    };
    if (prefersReducedMotion()) {
      setNote(WHAT[steps.findLast((x) => WHAT[x.kind])?.kind] ?? null);
      return settle();
    }
    const pits = [...from.pits];
    const store = [...from.store];
    const gap = steps.length > 60 ? 35 : 120;
    let i = 0;
    const step = () => {
      if (i >= steps.length) return settle();
      const x = steps[i++];
      if (x.kind === 'sow') pits[x.pit] = x.n;
      else {
        if (x.kind !== 'lift') store[x.by] += x.n;
        pits[x.pit] = 0;
      }
      if (WHAT[x.kind]) setNote(WHAT[x.kind]);
      setShown({ pits: [...pits], store: [...store], at: x.pit });
      timer.current = setTimeout(step, gap);
    };
    step();
  };
  const finish = (state) => {
    setBusy(false);
    if (state.over) onDone?.(state.store[0] - state.store[1]);
  };
  const keeper = (state) => {
    if (state.over || state.turn !== 1) return finish(state);
    timer.current = setTimeout(() => run(state, play(state, pick(state)), finish), prefersReducedMotion() ? 0 : 650);
  };
  const lift = (pit) => {
    if (busy || s.turn !== 0) return;
    const result = play(s, pit);
    if (!result) return;
    setBusy(true);
    setNote(null);
    run(s, result, keeper);
  };
  const again = () => {
    clearTimeout(timer.current);
    const fresh = start();
    setS(fresh);
    setShown({ pits: fresh.pits, store: [0, 0], at: -1 });
    setBusy(false);
    setNote(null);
  };

  const mine = busy ? [] : legal(s).filter((p) => ownerOf(p) === 0);
  const won = winner(s);
  const pit = (i) => {
    const n = shown.pits[i];
    const yours = ownerOf(i) === 0;
    const can = yours && mine.includes(i);
    return (
      <button key={i} type="button" className="mg-pit" data-at={shown.at === i || undefined} data-yours={yours || undefined} disabled={!can} aria-label={`${yours ? 'Your' : 'The keeper’s'} pit ${(i % (PITS / 2)) + 1}: ${n} ${n === 1 ? 'seed' : 'seeds'}`} onClick={() => lift(i)}>
        <span className="mg-seeds" aria-hidden="true">
          {Array.from({ length: Math.min(n, 12) }, (_, k) => (
            <i key={k} />
          ))}
        </span>
        <b>{n}</b>
      </button>
    );
  };

  return (
    <div className="mg-game mg-guntalu">
      <div className="mg-board">
        <p className="mg-store" data-who="keeper">
          <span>The keeper</span> <strong>{shown.store[1]}</strong>
        </p>
        <div className="mg-rows">
          <div className="mg-row">{TOP.map(pit)}</div>
          <div className="mg-row">{BOTTOM.map(pit)}</div>
        </div>
        <p className="mg-store" data-who="you">
          <span>You</span> <strong>{shown.store[0]}</strong>
        </p>
      </div>
      <p className="mg-say" role="status">
        {s.over && !busy ? (won === 0 ? `Yours, by ${s.store[0] - s.store[1]}. The keeper asks for one more.` : won === 1 ? `The keeper’s, by ${s.store[1] - s.store[0]}. She has played since she was six.` : 'Level. Nobody is happy.') : (note ?? (busy ? (s.turn === 1 ? 'The keeper is playing…' : 'Sowing…') : 'Your turn: lift one of your pits, along the bottom.'))}
      </p>
      <div className="mg-foot">
        <p className="mg-note">Sow one to a pit. Where the last seed falls, the next pit is lifted and sown on; an empty one ends the turn, and what lies beyond it is yours. Four in a pit goes to whoever’s row it is.</p>
        {s.over && !busy && (
          <button type="button" className="px-cta" onClick={again}>
            Another round
          </button>
        )}
      </div>
    </div>
  );
}
