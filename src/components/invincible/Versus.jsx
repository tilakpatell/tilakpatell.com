import { useEffect, useRef, useState } from 'react';
import { FILES, ROUNDS, fight, figureSrc, fileOf, pick, randomPair } from './rules';

// The files and the fight: ten cards, two corners, three rounds. A card
// pressed goes in the next corner; Fight plays the rounds one after the
// other (all at once with less motion) and then says who won, the winner's
// figure swinging and the loser's going over. Pick for me fills both
// corners at random and fights at once.
//
//   onRound(i): a round has landed (the page plays its sound)
//   onResult(result): the fight is over (the page unlocks, and plays its own)

const BEAT = 650; // ms between rounds

export default function Versus({ reduced = false, onRound, onResult }) {
  const [corners, setCorners] = useState(['mark', 'nolan']);
  const [next, setNext] = useState('a');
  const [shown, setShown] = useState(-1); // the last round shown; -1 none, 3 the verdict
  const [result, setResult] = useState(null);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const choose = (id) => {
    stop();
    setResult(null);
    setShown(-1);
    const out = pick(corners, id, next);
    if (out === corners) return;
    setCorners(out);
    // with both corners full, the next pick goes to the other one
    if (corners[0] != null && corners[1] != null) setNext(next === 'a' ? 'b' : 'a');
  };

  const go = (a = corners[0], b = corners[1]) => {
    const r = fight(a, b);
    if (!r) return;
    stop();
    setResult(r);
    if (reduced) {
      setShown(ROUNDS.length);
      onResult?.(r);
      return;
    }
    setShown(-1);
    ROUNDS.forEach((_, i) => {
      timers.current.push(
        setTimeout(() => {
          setShown(i);
          onRound?.(i);
        }, BEAT * (i + 1)),
      );
    });
    timers.current.push(
      setTimeout(() => {
        setShown(ROUNDS.length);
        onResult?.(r);
      }, BEAT * (ROUNDS.length + 1)),
    );
  };

  const surprise = () => {
    const [a, b] = randomPair();
    setCorners([a, b]);
    setNext('a');
    go(a, b);
  };

  const A = fileOf(corners[0]);
  const B = fileOf(corners[1]);
  const over = result && shown >= ROUNDS.length;
  // the round just landed, while the fight is on: its loser flinches
  const landed = result && shown >= 0 && !over ? result.rounds[shown] : null;
  const poseOf = (side) => (over && result.winner ? (result.winner === side ? 'win' : 'lose') : 'stand');

  return (
    <div className="inv-versus">
      <ul className="inv-files" aria-label="The files">
        {FILES.map((f, i) => {
          const corner = corners[0] === f.id ? 'a' : corners[1] === f.id ? 'b' : null;
          return (
            <li key={f.id}>
              <button type="button" className="inv-file" style={{ '--file': f.colour }} data-corner={corner || undefined} aria-pressed={Boolean(corner)} aria-label={`${f.alias}, ${f.kind}`} aria-describedby={`inv-file-${f.id}`} onClick={() => choose(f.id)}>
                <span className="inv-file-no" aria-hidden="true">
                  File {String(i + 1).padStart(2, '0')}
                </span>
                <span className="inv-file-art" aria-hidden="true">
                  <span className="inv-file-mark">{f.alias.slice(0, 1)}</span>
                  <img className="inv-file-fig" src={figureSrc(f.id, 'stand')} alt="" width="400" height="500" loading="lazy" decoding="async" />
                </span>
                <span className="inv-file-alias">{f.alias}</span>
                <span className="inv-file-name">
                  {f.name !== f.alias ? `${f.name} · ` : ''}
                  {f.kind}
                </span>
                <span className="inv-file-line">{f.line}</span>
                {f.fact && <span className="inv-file-fact">{f.fact}</span>}
                <span id={`inv-file-${f.id}`} className="inv-file-stats">
                  {ROUNDS.map(({ stat, label }) => (
                    <span key={stat} className="inv-stat">
                      <span className="inv-stat-label">{label}</span>
                      <span className="inv-stat-bar" aria-hidden="true">
                        <span style={{ width: `${f[stat] * 10}%` }} />
                      </span>
                      <span className="inv-stat-n">{f[stat]}</span>
                    </span>
                  ))}
                </span>
                {corner && (
                  <span className="inv-file-corner" aria-hidden="true">
                    {corner === 'a' ? 'Red corner' : 'Blue corner'}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="inv-ring" aria-labelledby="inv-ring-title">
        <h3 id="inv-ring-title" className="sr-only">
          The fight
        </h3>
        <div className="inv-corners">
          {[A, B].map((f, i) => {
            const side = i ? 'b' : 'a';
            const pose = poseOf(side);
            const flinch = landed && landed.winner && landed.winner !== side ? shown : null;
            return (
              <div key={i} className="inv-corner" data-side={side} style={{ '--file': f?.colour }} data-won={over && result.winner === side ? '' : undefined} data-lost={over && result.winner && result.winner !== side ? '' : undefined}>
                {f && <img key={`${f.id}-${pose}-${flinch}`} className="inv-corner-fig" data-pose={pose} data-flinch={flinch != null || undefined} src={figureSrc(f.id, pose)} alt="" width="400" height="500" decoding="async" />}
                <span className="inv-corner-tag">{i ? 'Blue corner' : 'Red corner'}</span>
                <span className="inv-corner-name">{f ? f.alias : 'Pick a file'}</span>
              </div>
            );
          })}
          <span className="inv-vs" aria-hidden="true">
            VS
          </span>
        </div>

        <ol className="inv-rounds">
          {ROUNDS.map((r, i) => {
            const row = result?.rounds[i];
            const on = row && shown >= i;
            return (
              <li key={r.stat} className="inv-round" data-on={on || undefined} data-winner={on ? row.winner || 'none' : undefined}>
                <span className="inv-round-n">Round {i + 1}</span>
                <span className="inv-round-label">{r.label}</span>
                <span className="inv-round-score">{on ? `${row.a} – ${row.b}` : '–'}</span>
                <span className="inv-round-who">{on ? (row.winner === 'a' ? A.alias : row.winner === 'b' ? B.alias : 'Level') : ''}</span>
              </li>
            );
          })}
        </ol>

        <p className="inv-verdict" aria-live="polite">
          {over ? result.verdict : A && B ? `${A.alias} against ${B.alias}. Press Fight.` : 'Pick two files.'}
        </p>
        <div className="inv-fight-row">
          <button type="button" className="btn btn-primary inv-fight" onClick={() => go()} disabled={!A || !B}>
            Fight
          </button>
          <button type="button" className="btn btn-ghost inv-btn-ghost inv-surprise" onClick={surprise}>
            Pick for me
          </button>
        </div>
      </div>
    </div>
  );
}
