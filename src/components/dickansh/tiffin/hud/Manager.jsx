import { useRef } from 'react';
import { RiArrowRightLine, RiLogoutBoxRLine, RiVipCrownFill } from 'react-icons/ri';
import Shop from './Shop';
import { useCardFocus } from './focus';

// The manager's card, down the right while you stand by him (../tiffin.css,
// “the regions”: the main ticket's column, free of the party's rail then),
// so the manager and his counter stay in sight in the middle. With no day
// on: the day to work and what it holds, Start (F, or X/Square), Start as
// Owner (Y, or Y/Triangle) while there are ranks to climb, and the shelf the
// tips buy from (./Shop.jsx). With a day on: the apron to hang up (Y).
// Not a menu for the controller's focus while you stand there (the stick
// still walks you away); Up on a controller takes the shelf (`padded`, the
// house's `shelf`: ../../pad.js), the card then a controller menu, the focus
// on the first thing you can buy, and B or Done gives the stick back.
//
// <Manager p act owner /> — `p`: the house's peek; `act(id, value)`: its
// act; `owner`: whether Start as Owner is offered.

export default function Manager({ p, act, owner }) {
  const j = p.job;
  if (j && !j.summary)
    return (
      <section className="tf-card tf-manager" aria-label="The manager">
        <p className="tf-kicker">The manager</p>
        <h2 className="tf-title">Day {j.day} is on</h2>
        <button type="button" className="tf-btn tf-wide" onClick={() => act('quit')}>
          <RiLogoutBoxRLine aria-hidden="true" /> Hang up the apron <kbd className="hud-cap tf-key">Y</kbd>
        </button>
      </section>
    );
  return p.shelf ? <Shelf p={p} act={act} /> : (
    <section className="tf-card tf-manager" aria-label="The manager">
      <p className="tf-kicker">The manager</p>
      <h2 className="tf-title">{p.save.day > 1 ? `Day ${p.save.day}` : 'Ask for a job'}</h2>
      <div className="tf-manager-go">
        <button type="button" className="tf-btn tf-next tf-wide" onClick={() => act('manager')}>
          <kbd className="hud-cap tf-key">F</kbd> {p.save.day > 1 ? `Work day ${p.save.day}` : 'Start'} <RiArrowRightLine aria-hidden="true" />
        </button>
        {owner && (
          <button type="button" className="tf-btn tf-owner tf-wide" onClick={() => act('owner')} title="Work a day as the Owner: every dish and every piece of decor open">
            <RiVipCrownFill aria-hidden="true" /> Start as Owner <kbd className="hud-cap tf-key">Y</kbd>
          </button>
        )}
      </div>
      <Shop shop={p.shop} next={p.next} day={p.save.day} act={act} bare />
      <p className="tf-manager-pad">
        <kbd className="hud-cap">↑</kbd> on a controller: the shelf
      </p>
    </section>
  );
}

// the shelf taken by a controller: a menu of its own, the focus on what you can buy
function Shelf({ p, act }) {
  const card = useRef(null);
  useCardFocus(card);
  return (
    <section ref={card} className="tf-card tf-manager" aria-label="The shelf" data-pad-menu>
      <p className="tf-kicker">The manager</p>
      <Shop shop={p.shop} next={p.next} day={p.save.day} act={act} bare firstBuy />
      <button type="button" className="tf-btn tf-wide" data-pad-back onClick={() => act('shelf', false)}>
        Done <kbd className="hud-cap tf-key">B</kbd>
      </button>
    </section>
  );
}
