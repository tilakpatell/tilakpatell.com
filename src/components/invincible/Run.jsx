import { useState } from 'react';
import { figureSrc, fileOf } from './rules';
import { FIRST, LAST, MOMENTS, TRADES, momentsIn, tradeOf } from './run';

// The run, #1 to #144: drag through it (or press a trade's spine, or a
// turning point's mark on the track) and the page says which trade the
// issue is in, whether its title is a sitcom's, and what happens in it.

const SPINES = ['#1f6bff', '#ffd400', '#d7192a', '#2fa35a', '#e0368f', '#6b2fb3', '#f08a1c'];
const at = (issue) => `${((issue - FIRST) / (LAST - FIRST)) * 100}%`;

export default function Run({ onMoment }) {
  const [issue, setIssue] = useState(FIRST);
  const trade = tradeOf(issue);
  const moments = momentsIn(trade);
  // the turning point the issue has reached, in this trade
  const reached = moments.filter((m) => m.issue <= issue).at(-1) ?? null;

  const go = (n) => {
    const next = Math.max(FIRST, Math.min(LAST, n));
    setIssue(next);
    const m = MOMENTS.find((x) => x.issue === next);
    if (m) onMoment?.(m);
  };

  return (
    <div className="inv-run">
      <div className="inv-run-head">
        <p className="inv-run-issue" aria-live="polite">
          <span className="sr-only">Issue </span>#{issue}
        </p>
        <div className="inv-run-trade">
          <span className="inv-run-vol">Volume {trade.vol}</span>
          <span className="inv-run-title">{trade.title}</span>
          <span className="inv-run-range">
            #{trade.from} to #{trade.to}
            {trade.also ? `, and ${trade.also}` : ''}
          </span>
          <span className="inv-run-stamp" data-sitcom={trade.sitcom || undefined}>
            {trade.sitcom ? 'A sitcom’s title' : 'Not a sitcom'}
          </span>
        </div>
      </div>

      <div className="inv-run-track">
        <input type="range" className="inv-run-range-input" min={FIRST} max={LAST} step="1" value={issue} onChange={(e) => go(Number(e.target.value))} aria-label="Issue" aria-valuetext={`Issue ${issue}, in volume ${trade.vol}, ${trade.title}`} />
        <div className="inv-run-marks">
          {MOMENTS.map((m) => (
            <button key={m.issue} type="button" className="inv-run-mark" style={{ left: at(m.issue) }} data-on={m.issue === issue || undefined} aria-label={`Issue ${m.issue}`} onClick={() => go(m.issue)}>
              <span aria-hidden="true">{m.issue}</span>
            </button>
          ))}
        </div>
        <div className="inv-run-steps">
          <button type="button" className="btn btn-ghost inv-btn-ghost" onClick={() => go(issue - 1)} disabled={issue <= FIRST}>
            Back an issue
          </button>
          <button type="button" className="btn btn-ghost inv-btn-ghost" onClick={() => go(issue + 1)} disabled={issue >= LAST}>
            On an issue
          </button>
        </div>
      </div>

      <ol className="inv-spines" aria-label="The 25 trades">
        {TRADES.map((t, i) => (
          <li key={t.vol} style={{ flexGrow: t.to - t.from + 1 }}>
            <button type="button" className="inv-spine" style={{ '--spine': SPINES[i % SPINES.length] }} data-on={t === trade || undefined} aria-current={t === trade || undefined} aria-label={`Volume ${t.vol}, ${t.title}, issues ${t.from} to ${t.to}`} onClick={() => go(t.from)}>
              <span aria-hidden="true">{t.vol}</span>
            </button>
          </li>
        ))}
      </ol>

      <ul className="inv-moments" aria-label={`What happens in ${trade.title}`}>
        {moments.length ? (
          moments.map((m) => {
            const who = fileOf(m.who);
            return (
              <li key={m.issue} className="inv-moment" data-on={m === reached || undefined} data-ahead={m.issue > issue || undefined} style={{ '--file': who?.colour }}>
                <img className="inv-moment-fig" src={figureSrc(m.who, 'stand')} alt="" width="400" height="500" loading="lazy" decoding="async" />
                <button type="button" className="inv-moment-n" onClick={() => go(m.issue)} aria-label={`Go to issue ${m.issue}`}>
                  #{m.issue}
                </button>
                <p className="inv-moment-text">{m.text}</p>
              </li>
            );
          })
        ) : (
          <li className="inv-moment inv-moment-none">No turning point marked in this one. Read it anyway.</li>
        )}
      </ul>
    </div>
  );
}
