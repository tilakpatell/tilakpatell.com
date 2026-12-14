import { RiArrowRightLine, RiFireFill, RiHeart3Fill, RiStarFill, RiStarHalfFill, RiStarLine, RiUserFollowLine, RiUserUnfollowLine } from 'react-icons/ri';
import { RANKS } from '../menu';
import { useRef } from 'react';
import Thumb from './Thumb';
import { useCardFocus } from './focus';

// The day's end, as a stamp: the grade, the guests' stars, three counts,
// the rank's bar to the next, and what the day opened, in pictures; and
// what the pass added (../pass.js): the best streak, the regulars served
// their usual, the specials sent out.
// (`shelf`: the shop, ./Shop.jsx, laid in under the tiles before the buttons)
// It takes the focus as it opens (./focus.js: the next day) and gives it back;
// Esc, or B on a controller, is Done (../TiffinHud.jsx).
export default function Summary({ s, act, pic, shelf = null }) {
  const card = useRef(null);
  useCardFocus(card);
  const stars = Math.round(s.stars * 2) / 2;
  const from = RANKS[s.rank].points;
  const to = s.next;
  const toNext = to != null ? Math.min(1, (s.total - from) / Math.max(1, to - from)) : 1;
  return (
    <div ref={card} className="tf-card tf-summary" role="dialog" aria-labelledby="tf-sum-title" data-pad-menu>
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
      {(s.best >= 2 || s.usuals > 0 || s.specials > 0) && (
        <ul className="tf-tiles tf-pass">
          {s.best >= 2 && (
            <li data-pass="streak" aria-label={`Best run: ${s.best} in a row`} title="Best run">
              <RiFireFill aria-hidden="true" /> <b>{s.best}</b>
            </li>
          )}
          {s.usuals > 0 && (
            <li data-pass="usual" aria-label={`${s.usuals} regular${s.usuals > 1 ? 's' : ''} served their usual`} title="Regulars’ usuals">
              <RiHeart3Fill aria-hidden="true" /> <b>{s.usuals}</b>
            </li>
          )}
          {s.specials > 0 && s.special && (
            <li data-pass="special" aria-label={`${s.specials} of the day’s special`} title="The day’s special">
              <Thumb id={s.special} pic={pic} size={28} /> <b>×{s.specials}</b>
            </li>
          )}
        </ul>
      )}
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
      {shelf}
      <div className="tf-controls">
        <button type="button" className="tf-btn tf-next" data-first onClick={() => (act('summary'), act('manager'))}>
          Day {s.day + 1} <RiArrowRightLine aria-hidden="true" />
        </button>
        <button type="button" className="tf-btn" data-pad-back onClick={() => act('summary')}>
          Done <kbd className="hud-cap tf-key">Esc</kbd>
        </button>
      </div>
    </div>
  );
}
