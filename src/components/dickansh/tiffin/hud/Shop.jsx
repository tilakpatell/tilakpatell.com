import { RiCalendarEventLine, RiCheckLine, RiCupLine, RiInboxLine, RiNotification3Line, RiSofaLine } from 'react-icons/ri';
import { UPGRADES } from '../shop';

// The shelf the tips buy from (../shop.js), at the manager with no day on
// and on the day's end: the jar's rupees to spend, each thing a picture
// with its price and what it does, bought with a press (Buy), and above
// them what the next day holds (../events.js), so it's known before the
// apron goes on.
//
// <Shop shop next day act /> — `shop`: { wallet, owned }; `next`: the next
//   day's event ({ name, say }) or null; `day`: the next day's number; `bare`: laid inside
//   another card (the manager's, ./Manager.jsx, or the day's end), not a card of its own;
//   `firstBuy`: the first thing there's money for marked the card's first action (./focus.js).

const ICONS = { ladle: RiCupLine, tray: RiInboxLine, bench: RiSofaLine, bell: RiNotification3Line };

export default function Shop({ shop, next = null, day, act, bare = false, firstBuy = false }) {
  const first = firstBuy ? Object.values(UPGRADES).find((u) => !shop?.owned.includes(u.id) && u.price <= shop.wallet)?.id : null;
  if (!shop) return null;
  return (
    <div className={bare ? 'tf-shop' : 'tf-card tf-shop'} role="group" aria-label={`The shelf: ₹${shop.wallet} to spend`} data-pad-menu={bare ? undefined : true}>
      <p className="tf-shop-head">
        <span className="tf-kicker">The shelf</span>
        <b className="tf-shop-wallet">₹{shop.wallet}</b>
      </p>
      {next && (
        <p className="tf-shop-next">
          <RiCalendarEventLine aria-hidden="true" /> Day {day}: {next.say}
        </p>
      )}
      <ul className="tf-shop-list">
        {Object.values(UPGRADES).map((u) => {
          const Icon = ICONS[u.id];
          const had = shop.owned.includes(u.id);
          const short = !had && u.price > shop.wallet;
          return (
            <li key={u.id} data-had={had || undefined}>
              <span className="tf-shop-ic" aria-hidden="true">
                <Icon />
              </span>
              <span className="tf-shop-say">
                <b>{u.name}</b>
                <small>{u.does}</small>
              </span>
              {had ? (
                <span className="tf-shop-had" aria-label="Yours">
                  <RiCheckLine aria-hidden="true" />
                </span>
              ) : (
                <button type="button" className="tf-btn tf-shop-buy" data-first={u.id === first || undefined} disabled={short} onClick={() => act('buy', u.id)} aria-label={`Buy ${u.name} for ₹${u.price}`}>
                  ₹{u.price}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
