import { useState } from 'react';
import { useEconomy } from '../EconomyProvider';
import { ordersKnown, takeOrder } from '../market/contracts';
import { goodName } from '../market/goods';
import { PLACE_MARKETS, placeMarket } from '../market/trade';
import { whereOf } from '../ships/sheet';
import { AREAS } from '../market/areas';
import { MARKET } from '../words';
import GoodIcon from './GoodIcon';

// The Cargo tab's orders at the stations you know (market/contracts.js's
// ordersKnown): this hour's order at each station you've docked at and at the
// hand-made markets, nearest first from `from` (the ship's { sector, pocket },
// or none: the best paid first), a few at a time with a way to see all. Each
// says what's wanted, by when, what it pays and how far, what of it is aboard
// and where it's made; Take takes it on from here (takeOrder: as it was shown,
// or it's gone), and Fly there is the deliveries' own travel (onFly, where the
// page has it). A taken order is a delivery, in the tab's Deliveries.
//
//   <OrdersPanel crew room from onFly onSaid />

const SHOWN = 3;
const places = () => Object.keys(PLACE_MARKETS).map(placeMarket).filter(Boolean);

export default function OrdersPanel({ crew = null, room = 0, from = null, onFly = null, onSaid = null }) {
  const { economy, market, version } = useEconomy();
  const [all, setAll] = useState(false);
  // (this hour's, worked out each time the tab draws: a hash and a price a known station, at most KNOWN_KEEP and the
  // hand-made markets, and the tab draws as the market changes, not in a frame)
  const list = market && crew && version >= 0 ? ordersKnown({ market, places: places(), from, t: Date.now() }) : [];
  if (!list.length || !market || !crew) return null;
  const hold = market.hold(crew, room);
  // (two stations of one name, the two smugglers' posts: each told apart by its area)
  const named = new Map();
  for (const x of list) named.set(x.station.label, (named.get(x.station.label) ?? 0) + 1);
  const labelOf = (st) => (st.label && named.get(st.label) > 1 && AREAS[st.area?.id] ? `${st.label}, ${AREAS[st.area.id].name}` : st.label);
  const take = (x) => {
    const r = takeOrder({ market, economy, crew, room, station: x.station, offer: x.order, t: Date.now() });
    onSaid?.(r.ok ? MARKET.tookOrderFar(x.order, goodName(x.order.good, x.order.n), labelOf(x.station)) : r.why === 'gone' ? MARKET.orderGone : MARKET.jobWhy[r.why]);
  };
  const shown = all ? list : list.slice(0, SHOWN);
  return (
    <section className="fm-orders" aria-label={MARKET.orders}>
      <h3 className="fm-h">{MARKET.orders}</h3>
      <ul>
        {shown.map((x) => {
          const name = goodName(x.order.good, x.order.n);
          return (
            <li key={x.order.id} className="fm-order" data-order={x.order.id} data-good={x.order.good}>
              <GoodIcon good={x.order.good} size={20} />
              <span className="fm-order-what">
                {MARKET.orderFar(labelOf(x.station), x.order, name)}
                <small>{MARKET.orderPays(x.order, x.d)}</small>
                <small>{MARKET.orderHave(hold.count(x.order.good), x.order.n, whereOf(x.order.good))}</small>
              </span>
              <span className="fm-order-acts">
                <button type="button" className="fm-chip fm-order-take" onClick={() => take(x)}>
                  {MARKET.take}
                </button>
                {onFly && (
                  <button type="button" className="fm-chip fm-job-go" onClick={() => onFly(x.station.stationId)}>
                    Fly there
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {list.length > SHOWN && (
        <button type="button" className="fm-chip fm-orders-more" onClick={() => setAll((v) => !v)}>
          {all ? MARKET.ordersLess : MARKET.ordersMore(list.length)}
        </button>
      )}
    </section>
  );
}
