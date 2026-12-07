import { RiCheckLine, RiEmotionHappyLine, RiEmotionLaughLine, RiEmotionNormalLine, RiEmotionUnhappyLine, RiLogoutBoxRLine, RiStarFill, RiVipCrownFill } from 'react-icons/ri';
import { nameOf } from '../../names';
import { TOPPINGS } from '../menu';
import { SIDE_SPECS } from '../sides';
import { INGREDIENTS } from '../stations/stove';
import { STATION_KINDS } from '../stations';
import { mood, waiting, work } from '../cues';
import FoodIcon from './foodicons';
import { StationIcon } from './icons';
import Thumb from './Thumb';

// The day on the job, kept in view as a counter-service cooking game keeps
// it, in the Tiffin Room's painted style (../tiffin.css): its name on a
// sign at the top left over the day's card (its guests as dots, the
// points, the apron to hang up); the tickets pinned down the right (each a
// numbered slip: the dishes as pictures with where they wait, what goes
// with them as dabs of colour, and the guest's face over a patience bar
// that empties as they wait); the tips jar filling in the corner; the
// guest at the window's order in a bubble; and the row of stations along
// the foot, each its own colour, lit with the work waiting there.

const FACES = {
  happy: RiEmotionLaughLine,
  fine: RiEmotionHappyLine,
  cross: RiEmotionNormalLine,
  leaving: RiEmotionUnhappyLine,
};
const DOCK = ['window', ...STATION_KINDS];
const DOCK_WORDS = {
  window: 'Order',
  tawa: 'Tawa',
  steamer: 'Idli',
  fryer: 'Fryer',
  stove: 'Stove',
  plating: 'Plate',
  coffee: 'Coffee',
};

// the Tiffin Room's name, painted on its sign
export function Logo() {
  return (
    <p className="tf-logo">
      <span className="tf-logo-name">{nameOf('house')}</span>
      <span className="tf-logo-room">Tiffin Room</span>
    </p>
  );
}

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
      </p>
      <button type="button" className="tf-icon tf-quit" aria-label="Hang up the apron (the day isn’t counted)" title="Hang up the apron" onClick={() => act('quit')}>
        <RiLogoutBoxRLine aria-hidden="true" />
      </button>
    </div>
  );
}

// the tips jar in the corner: a coin in it for every ₹20, and the sum on its label
export function TipsJar({ tips }) {
  const coins = Math.min(14, Math.ceil(tips / 20));
  return (
    <div className="tf-jar" aria-label={`₹${tips} in tips`} role="img">
      <span className="tf-jar-lid" />
      <span className="tf-jar-coins" aria-hidden="true">
        {Array.from({ length: coins }, (_, i) => (
          <i key={i} style={{ '--x': i % 3, '--y': Math.floor(i / 3) }} />
        ))}
      </span>
      <span className="tf-jar-label">₹{tips}</span>
    </div>
  );
}

// what the guest at the window wants, in a bubble over them
export function Asks({ ids, pic }) {
  if (!ids?.length) return null;
  return (
    <div className="tf-asks" aria-label="Their order">
      {ids.map((id, k) => (
        <Thumb key={k} id={id} pic={pic} size={ids.length > 2 ? 52 : 64} />
      ))}
    </div>
  );
}

// a dish on a ticket: its picture, a mark for where it waits or that it's
// done, and under it what goes with it: its extras or its recipe in order,
// then its sides, each a dab of its colour
function Item({ i, pic }) {
  const w = work(i);
  const extras = i.wants.length ? i.wants.map((t) => TOPPINGS[t]).filter(Boolean) : [];
  const recipe = i.recipe.filter((r) => INGREDIENTS[r]).map((r) => ({ ...INGREDIENTS[r], id: r }));
  const sides = (i.sideIds ?? []).map((s, k) => ({ id: s, name: i.sides[k], c: SIDE_SPECS[s]?.c })).filter((s) => s.c);
  return (
    <li className="tf-item" data-open={i.open || undefined} data-done={w.done || undefined}>
      <Thumb id={i.id} pic={pic} size={52} />
      <span className="tf-item-at" aria-label={w.done ? 'ready' : `at the ${w.at}`}>
        {w.done ? <RiCheckLine aria-hidden="true" /> : <StationIcon kind={w.at} />}
      </span>
      {(extras.length > 0 || recipe.length > 0 || sides.length > 0 || i.note) && (
        <span className="tf-item-wants">
          {extras.map((t) => (
            <FoodIcon key={t.id} id={t.id} size={22} colour={t.colour} title={t.name} />
          ))}
          {recipe.map((r, k) => (
            <FoodIcon key={k} id={r.id} size={22} colour={r.colour} title={`${k + 1}. ${r.name}`} />
          ))}
          {sides.map((d, k) => (
            <FoodIcon key={`s${k}`} id={d.id} size={22} title={d.name} />
          ))}
          {i.note && <em>{i.note}</em>}
        </span>
      )}
    </li>
  );
}

const BARS = 5;
export function Rail({ tickets, pic }) {
  if (!tickets.length) return null;
  return (
    <ul className="tf-rail" aria-label="Orders on the rail">
      {tickets.map((t) => {
        const m = mood(t.wait);
        const Face = FACES[m];
        const left = Math.ceil((1 - t.wait) * BARS);
        return (
          <li key={t.n} className="tf-ticket" data-ready={t.ready || undefined} data-open={t.open || undefined} data-mood={m}>
            <header>
              <b className="tf-ticket-n">{String(t.n).padStart(2, '0')}</b>
              <span className="tf-ticket-name">
                {t.name}
                {t.vip && <RiVipCrownFill aria-label="the King" />}
              </span>
            </header>
            <ul>
              {t.items.map((i, k) => (
                <Item key={k} i={i} pic={pic} />
              ))}
            </ul>
            <footer className="tf-mood" aria-label={`${t.name}, ${m}`}>
              <span className="tf-face">
                <Face aria-hidden="true" />
              </span>
              <span className="tf-bars" aria-hidden="true">
                {Array.from({ length: BARS }, (_, k) => (
                  <i key={k} data-on={k < left || undefined} />
                ))}
              </span>
            </footer>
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
          data-kind={k}
          data-busy={n[k] ? true : undefined}
          data-near={near === k || undefined}
          aria-label={`${DOCK_WORDS[k]}${n[k] ? `, ${n[k]} waiting` : ''}`}
          onClick={() => act(k === 'window' ? 'window' : `station:${k}`)}
        >
          <span className="tf-dock-ic">
            <StationIcon kind={k} />
          </span>
          <span className="tf-dock-word">{DOCK_WORDS[k]}</span>
          {n[k] > 0 && <b className="tf-badge">{n[k]}</b>}
        </button>
      ))}
    </nav>
  );
}
