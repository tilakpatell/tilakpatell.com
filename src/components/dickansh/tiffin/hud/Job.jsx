import { RiCheckLine, RiEmotionHappyLine, RiEmotionLaughLine, RiEmotionNormalLine, RiEmotionUnhappyLine, RiLogoutBoxRLine, RiStarFill, RiVipCrownFill } from 'react-icons/ri';
import { TOPPINGS } from '../menu';
import { INGREDIENTS } from '../stations/stove';
import { STATION_KINDS } from '../stations';
import { mood, waiting, work } from '../cues';
import { StationIcon } from './icons';
import Thumb from './Thumb';

// The day on the job, as Papa's games keep it in view: the day's bar (its
// guests as dots, the points and the tips, the apron to hang up), the
// ticket rail (each guest's face souring as they wait, each dish a picture
// with where it waits), and the dock of stations along the foot, each
// lit with the work waiting there.

const FACES = {
  happy: RiEmotionLaughLine,
  fine: RiEmotionHappyLine,
  cross: RiEmotionNormalLine,
  leaving: RiEmotionUnhappyLine,
};
const DOCK = ['window', ...STATION_KINDS];
const DOCK_WORDS = {
  window: 'Window',
  tawa: 'Tawa',
  steamer: 'Idli',
  fryer: 'Fryer',
  stove: 'Stove',
  plating: 'Plate',
  coffee: 'Coffee',
};
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

export function DayBar({ j, act }) {
  return (
    <div className="tf-card tf-day" aria-label={`Day ${j.day}, ${j.rank.name}`}>
      <span className="tf-day-name">
        Day {j.day} <small>{j.rank.name}</small>
      </span>
      <ol className="tf-dots" aria-label={`${j.guests.filter((g) => g === 'served').length} of ${j.guests.length} guests served`}>
        {j.guests.map((g, i) => (
          <li key={i} data-g={g} />
        ))}
      </ol>
      <p className="tf-day-stats">
        <span className="tf-stat" aria-label={`${j.points} points`}>
          <RiStarFill aria-hidden="true" /> {j.points}
        </span>
        <span className="tf-stat" aria-label={`₹${j.tips} in tips`}>
          ₹{j.tips}
        </span>
      </p>
      <button type="button" className="tf-icon tf-quit" aria-label="Hang up the apron (the day isn’t counted)" title="Hang up the apron" onClick={() => act('quit')}>
        <RiLogoutBoxRLine aria-hidden="true" />
      </button>
    </div>
  );
}

// a dish on a ticket: its picture, and a mark for where it waits or that it's done
function Item({ i, pic }) {
  const w = work(i);
  const extras = i.wants.length ? i.wants.map((t) => TOPPINGS[t]).filter(Boolean) : [];
  const recipe = i.recipe.map((r) => INGREDIENTS[r]).filter(Boolean);
  return (
    <li className="tf-item" data-open={i.open || undefined} data-done={w.done || undefined}>
      <Thumb id={i.id} pic={pic} size={44} />
      <span className="tf-item-at" aria-label={w.done ? 'ready' : `at the ${w.at}`}>
        {w.done ? <RiCheckLine aria-hidden="true" /> : <StationIcon kind={w.at} />}
      </span>
      {(extras.length > 0 || recipe.length > 0 || i.note) && (
        <span className="tf-item-wants">
          {extras.map((t) => (
            <i key={t.id} style={{ '--c': hex(t.colour) }} title={t.name} />
          ))}
          {recipe.map((r, k) => (
            <i key={k} style={{ '--c': hex(r.colour) }} title={`${k + 1}. ${r.name}`} />
          ))}
          {i.note && <em>{i.note}</em>}
        </span>
      )}
    </li>
  );
}

export function Rail({ tickets, pic }) {
  if (!tickets.length) return null;
  return (
    <ul className="tf-rail" aria-label="Orders on the rail">
      {tickets.map((t) => {
        const m = mood(t.wait);
        const Face = FACES[m];
        return (
          <li key={t.n} className="tf-ticket" data-ready={t.ready || undefined} data-open={t.open || undefined} data-mood={m}>
            <header>
              <span className="tf-face" style={{ '--left': 1 - t.wait }} aria-label={`${t.name}, ${m}`}>
                <Face aria-hidden="true" />
              </span>
              <span className="tf-ticket-name">
                {t.name}
                {t.vip && <RiVipCrownFill aria-label="the King" />}
              </span>
              <small>#{t.n}</small>
            </header>
            <ul>
              {t.items.map((i, k) => (
                <Item key={k} i={i} pic={pic} />
              ))}
            </ul>
            {t.ready && (
              <p className="tf-ticket-up">
                <RiCheckLine aria-hidden="true" /> Up
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}


export function Dock({ j, act, near }) {
  const n = waiting(j);
  return (
    <nav className="tf-dock" aria-label="The kitchen">
      {DOCK.map((k) => (
        <button
          key={k}
          type="button"
          className="tf-dock-btn"
          data-busy={n[k] ? true : undefined}
          data-near={near === k || undefined}
          aria-label={`${DOCK_WORDS[k]}${n[k] ? `, ${n[k]} waiting` : ''}`}
          onClick={() => act(k === 'window' ? 'window' : `station:${k}`)}
        >
          <StationIcon kind={k} />
          <span>{DOCK_WORDS[k]}</span>
          {n[k] > 0 && <b className="tf-badge">{n[k]}</b>}
        </button>
      ))}
    </nav>
  );
}
