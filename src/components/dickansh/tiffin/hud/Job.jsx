import { RiLogoutBoxRLine, RiStarFill } from 'react-icons/ri';
import { nameOf } from '../../names';
import Thumb from './Thumb';

// The day on the job, kept in view as a counter-service cooking game keeps
// it, in the Tiffin Room's painted style (../tiffin.css): its name on a
// sign at the top left over the day's card (its guests as dots, the
// points, the apron to hang up); the tips jar filling in the corner; and
// the guest at the window's order in a bubble. The tickets are
// ./Tickets.jsx's; the stations are signs over them in 3D
// (../stationsigns.js), walked to.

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
