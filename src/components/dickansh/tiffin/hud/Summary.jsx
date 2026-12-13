import { RiArrowRightLine, RiStarFill, RiStarHalfFill, RiStarLine, RiUserFollowLine, RiUserUnfollowLine } from 'react-icons/ri';
import { RANKS } from '../menu';
import Thumb from './Thumb';

// The day's end, as a stamp: the grade, the guests' stars, three counts,
// the rank's bar to the next, and what the day opened, in pictures.
export default function Summary({ s, act, pic }) {
  const stars = Math.round(s.stars * 2) / 2;
  const from = RANKS[s.rank].points;
  const to = s.next;
  const toNext = to != null ? Math.min(1, (s.total - from) / Math.max(1, to - from)) : 1;
  return (
    <div className="tf-card tf-summary" role="dialog" aria-labelledby="tf-sum-title" data-pad-menu>
      <p className="tf-kicker">Day {s.day}</p>
      <h2 id="tf-sum-title" className="tf-grade" data-grade={s.grade}>
        {s.grade}
      </h2>
      <span className="tf-stars" aria-label={`${stars} of 5 stars`}>
        {Array.from({ length: 5 }, (_, i) =>
          i + 1 <= stars ? <RiStarFill key={i} aria-hidden="true" /> : i + 0.5 === stars ? <RiStarHalfFill key={i} aria-hidden="true" /> : <RiStarLine key={i} aria-hidden="true" />,
        )}
      </span>
      <ul className="tf-tiles">
        <li aria-label={`${s.served} served`}>
          <RiUserFollowLine aria-hidden="true" /> <b>{s.served}</b>
        </li>
        {s.walked > 0 && (
          <li data-bad aria-label={`${s.walked} walked out`}>
            <RiUserUnfollowLine aria-hidden="true" /> <b>{s.walked}</b>
          </li>
        )}
        <li aria-label={`₹${s.tips} in tips`}>
          <b>₹{s.tips}</b>
        </li>
        <li aria-label={`${s.points} points`}>
          <RiStarFill aria-hidden="true" /> <b>{s.points}</b>
        </li>
      </ul>
      <div className="tf-rank" data-up={s.rankUp || undefined}>
        <span>{s.rankName}</span>
        <span className="tf-rank-bar" aria-hidden="true">
          <span style={{ width: `${toNext * 100}%` }} />
        </span>
        <span>{to != null ? RANKS[s.rank + 1].name : '★'}</span>
      </div>
      {s.unlocked.ids?.length > 0 && (
        <div className="tf-new" aria-label={`New: ${s.unlocked.dishes.join(', ')}`}>
          <small>New</small>
          {s.unlocked.ids.map((id) => (
            <Thumb key={id} id={id} pic={pic} size={48} />
          ))}
        </div>
      )}
      <div className="tf-controls">
        <button type="button" className="tf-btn tf-next" onClick={() => (act('summary'), act('manager'))}>
          Day {s.day + 1} <RiArrowRightLine aria-hidden="true" />
        </button>
        <button type="button" className="tf-btn" onClick={() => act('summary')}>
          Done
        </button>
      </div>
    </div>
  );
}
