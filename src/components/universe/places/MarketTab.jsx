import { useEffect, useMemo, useRef, useState } from 'react';
import { useEconomy } from '../EconomyProvider';
import { STATION_TYPES } from '../market/stations';
import { KIND_SALE, PLACE_MARKETS, boardOf, buyGood, jettison, placeMarket, placeMarkets, priceMoved, quoteKind, sellGood, sellKind, shortAt, stationFor } from '../market/trade';
import { accept, deliverAt, lapse, offersAt, orderAt } from '../market/contracts';
import { GOODS, goodName } from '../market/goods';
import { tipsFor } from '../market/tips';
import { coreOf, tiersOf } from '../ships/tiers';
import { WEAR, repairCost } from '../ships/repairs';
import { holdWorth, insureFee } from '../market/sinks';
import { DOCK_WORDS, HAGGLE, MARKET } from '../words';
import { counter, stallBuy, stallSell } from '../market/haggle';
import { FAMILY_LOOK, lookOf, storyOf } from '../market/looks';
import { PRICE, yoursDown } from '../market/prices';
import { usesOf, worksAt } from '../market/works';
import GoodIcon from '../menu/GoodIcon';
import WorksPanel from './WorksPanel';
import MarketAnswer from './MarketAnswer';
import { useWantsNear } from '../menu/useWantsNear';
import { bestKnown, wantedOf } from '../market/wanted';
import { minutesLeft } from '../market/shortage';
import { AREAS } from '../market/areas';
import { CARGO_TAB } from '../words';
import { useMoney } from '../../../lib/useMoney';
import './market.css';

// A docked station's market: what it sells and buys, at what, and what's in
// the crew's hold. A unit at a time, or all of a good at once; each sale
// takes a little off the next one there (market/prices.js), and the prices
// drift with the hours. The rules are market/trade.js's. Docked, the station
// goes in the trade log (store.js's know), and each good shows the best one
// you've docked at would pay for it now, and how far (market/tips.js). Its
// delivery contracts are under the goods (market/contracts.js): a load to take
// to another station for a deposit and pay; one due here is delivered as you
// dock, or with its button once the goods are aboard. Given `onFly` (the
// card's: the page's travel), a tip and a job elsewhere each have a way there.
// Each good shows its icon and colour (market/looks.js), its grade, what a
// station's works make of it, a held lot's story, and whether this station
// wants it (stations.js's needs: it pays PRICE.need for them, said under the
// head); the station's own works, its refinery and workshop, are under the
// goods (WorksPanel.jsx, market/works.js), and now and then an order of its
// own beside the contracts: a few of a refined or made good it needs, brought
// here for its price and a premium (contracts.js's orderAt). Over the goods,
// a chip a bulk family held (raw, salvage, refined, trade goods) sells all of
// it in one press (trade.js's sellKind: the same total as a press a unit),
// keeping aboard what a delivery taken on needs, and says what it pays
// (quoteKind, at the render's moment; every press buys or sells at its own, and
// where the price has moved since, its line says so: trade.js's priceMoved). A held good
// this station doesn't pay more for says where it's paid more (market/wanted.js:
// the nearest area that wants it, worked out at idle, the kinds of station that
// need it, and the nearest station you know that does, or “not charted yet”).
// Where your own selling has a good's price here down a twentieth or more, its
// row says by how much and when it's back to full (prices.js's yoursDown).
// At a stall (StallDialog.jsx, given `vendor`: haggle.js's vendorAt), its
// rows are at its vendor's prices, over the board's to buy and under it to
// sell, and each has Haggle: a counter, both prices a step your way, said in
// the vendor's words (words.js's HAGGLE), the deal held for every unit while
// you're at the stall; three at most, the third maybe seeing them walk away.
// The vendor's line (who keeps the stall) is where every answer there is said,
// a line the width of the dialog, the goods' names left to be read.
// (how long a press's answer is said for)
const ANSWER_MS = 4000;
const HOUR_MS = 3600 * 1000;

// (what of it shows: the side panel's, all of it; a stall's, given `family`, its rows; a station's
// service's, given `part` (StallDialog.jsx: the workshop's bench, the job board), its own)
const PARTS = Object.freeze({ works: ['insure', 'repair', 'works'], jobs: ['jobs'] });

export default function MarketTab({ dest = null, station: given = null, crew, onFly = null, family = null, vendor = null, part = null, onTrade = null }) {
  const { economy, market, version } = useEconomy();
  useMoney(); // (its sums in the ship's money, lib/money.js: drawn again as it changes)
  // (what a press did, and where: MarketAnswer.jsx lays it over a line at that place for ANSWER_MS, a newer one
  // in its stead and its time again; `n` tells a new answer from the same words said twice)
  const [said, setSaidNow] = useState(null);
  const frame = useRef(null);
  const setSaid = (text, ...at) => setSaidNow((was) => (text ? { text, at: [...at, 'wants', 'head'], n: (was?.n ?? 0) + 1 } : null));
  useEffect(() => {
    if (!said) return undefined;
    const gone = setTimeout(() => setSaidNow(null), ANSWER_MS);
    return () => clearTimeout(gone);
  }, [said]);
  // (a look again every few seconds while it's open: a job's minutes, the prices' drift)
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const every = setInterval(() => setTick((n) => n + 1), 5000);
    return () => clearInterval(every);
  }, []);
  // (a generated station's trade from its place; a hand-made place's handed in: trade.js's placeMarket)
  const station = useMemo(() => {
    const s = given ?? stationFor(dest);
    return s.label || !dest?.name ? s : { ...s, label: dest.name };
  }, [given, dest]);
  // (the nearest area wanting each good, from this station's sector: worked out at idle, said when ready)
  const near = useWantsNear({ sector: station.sector, pocket: station.pocket ?? null });
  // (and the nearest station you know that pays more, said but not flown to from a dock: wanted.js's bestKnown)
  const wayOf = (good) => {
    const t = now; // (the tab's one moment, below: called as it's drawn)
    const way = market ? bestKnown(good, [...market.known(), ...placeMarkets()], { sector: station.sector, pocket: station.pocket ?? null }, { liveOf: (st) => (st.stationId === station.stationId ? null : shortAt(market, st, good, t)) }) : null;
    return way ? CARGO_TAB.wantedAt(way.station.label, way.d, way.short ? { mul: way.short.mul, min: minutesLeft(way.short.until, t) } : null, way.station.seen) : CARGO_TAB.wantedNone;
  };
  // (into the trade log, as docked here: its name and where, for the tips at the other stations;
  // the late jobs dropped, and any due here delivered)
  useEffect(() => {
    if (!market) return;
    market.know(station);
    const t = Date.now();
    lapse(market, t);
    const room = economy && crew ? coreOf(economy, crew).hold : 0;
    const done = deliverAt({ market, economy, crew, room, station, t });
    if (done.length) setSaid(MARKET.delivered(done.reduce((n, d) => n + d.paid, 0)), 'head');
  }, [market, economy, crew, station]);
  const room = useMemo(() => (version >= 0 && crew ? coreOf(economy, crew).hold : 0), [economy, crew, version]);
  // (the one moment all the tab shows is read at, taken again as the market changes or the tick comes: its rows' prices
  // and badges, the works' and the jobs' alike, so nothing on it says a moment another part of it has left; a press
  // buys or sells at its own moment, and says where the price moved since)
  const now = useMemo(() => (version >= 0 && tick >= 0 ? Date.now() : 0), [version, tick]);
  // (a stall's haggling, a good at a time: its counters so far, { k, gone, last }, held while it's open)
  const [deals, setDeals] = useState({});
  const dealOf = (good) => (vendor ? { kind: vendor.kind, level: vendor.level, k: deals[good]?.k ?? 0 } : null);
  // (a stall's: the rows of its family alone, StallDialog.jsx, at its vendor's prices)
  const rows = useMemo(
    () => (version >= 0 && market && crew ? boardOf({ market, economy, station, crew, room, t: now, deals: vendor ? (good) => ({ kind: vendor.kind, level: vendor.level, k: deals[good]?.k ?? 0 }) : null }).filter((r) => !family || GOODS[r.id].family === family) : []),
    [market, economy, station, crew, room, version, family, vendor, deals, now],
  );
  // (each good from where the oldest of it held was got, as it would sell: else from here)
  const tips = useMemo(() => {
    if (!(version >= 0) || !market || !crew) return {};
    const lots = market.hold(crew, room).lots;
    return tipsFor({ market, station, goods: rows.map((r) => ({ id: r.id, from: lots.find((l) => l.good === r.id)?.from })), t: now });
  }, [market, station, crew, room, rows, version, now]);
  if (!market || !economy || !crew) return <p className="mt-4 text-sm text-muted">{MARKET.opening}</p>;
  // the stations a contract can send you to: those you know (docked at, or only charted by the scan, a delivery
  // there said “(charted)”), and the hand-made places' markets
  const places = [...market.known(), ...Object.keys(PLACE_MARKETS).map(placeMarket)].filter((p, i, all) => p && all.findIndex((q) => q?.stationId === p.stationId) === i);
  const hold = market.hold(crew, room);
  const args = { market, economy, station, crew, room, t: now };
  // (a row's place, then the rows now either side of it, where it's sold empty and goes; at a stall, its vendor's line first)
  const rowAt = (r) => {
    const i = rows.findIndex((x) => x.id === r.id);
    return [...(vendor ? ['vendor'] : []), ...[r.id, rows[i + 1]?.id, rows[i - 1]?.id].filter(Boolean).map((id) => `row:${id}`)];
  };
  // (what's bought or sold face to face is carried between the stall and the ship: StallDialog.jsx's onTrade, the
  // dock's loaders, places/haul.js)
  // (a press buys at its own moment, as a sale does: a price that's moved since the button was drawn, said)
  const buy = (r) => {
    const b = buyGood({ ...args, t: Date.now(), good: r.id, n: 1, deal: dealOf(r.id) });
    setSaid(b.ok ? MARKET.bought(goodName(r.id, 1), b.paid, priceMoved(r.buy, b.paid)) : MARKET.why[b.why], ...rowAt(r));
    if (b.ok) onTrade?.({ good: r.id, n: b.n ?? 1, way: 'load' });
  };
  // (a press sells at its own moment, not the render's: a price that's drifted since, said; one unit's quote is the button's)
  const sell = (r, n) => {
    const s = sellGood({ ...args, t: Date.now(), good: r.id, n, deal: dealOf(r.id) });
    const moved = n === 1 && s.n === 1 && priceMoved(r.sell, s.got);
    setSaid(s.ok ? MARKET.sold(s.n, goodName(r.id, s.n), s.got, moved) : MARKET.why[s.why], ...rowAt(r));
    if (s.ok) onTrade?.({ good: r.id, n: s.n, way: 'unload' });
  };
  // (a counter at a stall, haggle.js's: both the row's prices a step your way, said in the vendor's words;
  // the price said is theirs to sell you it, if they do, else to buy it)
  const haggle = (r) => {
    const next = counter({ quote: r.quote, deal: { ...dealOf(r.id), gone: deals[r.id]?.gone }, station: station.stationId, good: r.id, hour: Math.floor(args.t / HOUR_MS) });
    setDeals((was) => ({ ...was, [r.id]: { k: next.k, gone: next.gone, last: next.last } }));
    const price = r.quote.buy ? stallBuy(r.quote.buy, next) : stallSell(r.quote.sell, next);
    setSaid(HAGGLE.said(vendor.kind, vendor.family, { ...next, price, feared: vendor.feared }), ...rowAt(r));
  };
  const take = (o) => {
    const r = accept({ ...args, offer: o, station });
    setSaid(r.ok ? (o.kind === 'order' ? MARKET.tookOrder(o, goodName(o.good, o.n)) : MARKET.took(o, goodName(o.good, o.n))) : MARKET.jobWhy[r.why], `job:${o.id}`);
  };
  const deliver = (j) => {
    const done = deliverAt({ ...args, station });
    setSaid(done.length ? MARKET.delivered(done.reduce((n, d) => n + d.paid, 0)) : MARKET.jobWhy.short, `job:${j.id}`);
  };
  const jobs = market.jobs();
  // the hull's wear (ships/repairs.js): repaired here for credits, by the ship's tiers
  const worn = market.wearOf(crew);
  const fix = repairCost(worn, tiersOf((key) => economy.owns(key), crew));
  // the hold insured here (market/sinks.js): a fee on what isn't covered yet, half paid back if you're shot down
  const worth = holdWorth(hold.lots);
  const cover = market.insuredOf(crew);
  const premium = worth > cover ? insureFee(worth - cover) : 0;
  const insure = () => {
    if (!premium || !economy.spend(premium)) return setSaid(MARKET.jobWhy.credits, 'insure');
    market.insure(crew, worth);
    setSaid(MARKET.insured(worth, premium), 'insure');
  };
  const repair = () => {
    if (!fix || !economy.spend(fix)) return setSaid(MARKET.jobWhy.credits, 'repair');
    market.setWear(crew, 0);
    setSaid(MARKET.repaired(fix), 'repair');
  };
  const offers = offersAt({ market, station, places, t: args.t });
  const order = orderAt({ market, station, t: args.t });
  const wants = STATION_TYPES[station.type]?.needs ?? [];
  // (a bulk family's goods sold at once: what it would sell, less a delivery's, and what it pays, quoted at
  // this render's t by the sale's own loop, trade.js's quoteKind; the press sells at its own moment, so where
  // the price has drifted since, what's paid isn't the chip's figure and the line says the price moved)
  // (none at a stall: face to face, a good at a time)
  const shows = (what) => (part ? (PARTS[part] ?? []).includes(what) : !family || what === 'rows');
  const kinds = KIND_SALE.filter((f) => !vendor && shows('rows') && (!family || f === family))
    .map((f) => ({ family: f, ...quoteKind({ ...args, family: f }) }))
    .filter((k) => k.n > 0);
  const sellAll = (k) => {
    const s = sellKind({ ...args, family: k.family, t: Date.now() });
    setSaid(s.ok ? MARKET.soldKind(s.n, s.got, s.kept, s.n === k.n && priceMoved(k.got, s.got)) : MARKET.why[s.why], 'wants');
  };
  // (where your own selling has a good's price here down a twentieth or more: by how much, and when it's back, prices.js)
  const downs = Object.fromEntries(rows.map((r) => [r.id, yoursDown(market.yours(station.stationId, r.id, args.t))]).filter(([, d]) => d && d.down >= 0.05));
  // (a war good short here while this station's system fights, market/shortage.js, and a good an event near has made
  // dearer to buy here, market/events.js: each row's own, r.short and r.dear, at its prices' t, boardOf's)
  // (a held good this station already pays more for, by its kind or its area: no word of elsewhere on its row)
  const paysMore = (good) => wants.includes(good) || (AREAS[station.area?.id]?.wants ?? []).includes(good);
  const dump = (r) => {
    const n = jettison({ ...args, good: r.id, n: 1 });
    setSaid(n ? MARKET.dumped(goodName(r.id, 1)) : null, ...rowAt(r));
  };
  return (
    <section ref={frame} className="universe-market mt-5" aria-label={MARKET.title}>
      <div className="universe-market-head">
        <h3>{MARKET.title}</h3>
        <span>{station.label ?? MARKET.type(STATION_TYPES[station.type].name)}</span>
        <span>{MARKET.hold(hold.used, hold.room)}</span>
      </div>
      {vendor && (
        <p className="universe-market-vendor" data-vendor={vendor.kind}>
          {HAGGLE.who(vendor.kind, vendor.family)}
        </p>
      )}
      {shows('insure') && worth > 0 && (
        <p className="universe-market-repair" data-insure="">
          <span>{cover ? MARKET.coverOn(cover, worth) : MARKET.coverOff(worth)}</span>
          {premium > 0 && (
            <button type="button" className="chip" disabled={economy.credits < premium} onClick={insure}>
              {MARKET.insure(premium)}
            </button>
          )}
        </p>
      )}
      {shows('repair') && worn > 0 && (
        <p className="universe-market-repair" data-repair="">
          <span>{MARKET.worn(Math.round(worn * 100), Math.round(WEAR.slows * worn * 100))}</span>
          <button type="button" className="chip" disabled={economy.credits < fix} onClick={repair}>
            {MARKET.repair(fix)}
          </button>
        </p>
      )}
      {shows('wants') && wants.length > 0 && (
        <p className="universe-market-wants">
          <span>{MARKET.wants(PRICE.need)}</span>
          {wants.map((g) => (
            <span key={g} className="universe-market-want" data-good={g} style={{ '--c': lookOf(g).colour }}>
              <GoodIcon good={g} size={16} />
              {goodName(g, 2).toLowerCase()}
            </span>
          ))}
        </p>
      )}
      {kinds.length > 0 && (
        <p className="universe-market-kinds" aria-label={MARKET.kinds}>
          {kinds.map((k) => (
            <button key={k.family} type="button" className="chip" data-kind={k.family} style={{ '--c': FAMILY_LOOK[k.family].colour }} data-quote={k.got} onClick={() => sellAll(k)}>
              {MARKET.sellKind(FAMILY_LOOK[k.family].name, k.n, k.got)}
            </button>
          ))}
        </p>
      )}
      {shows('rows') && (
        <ul className="universe-market-rows">
          {rows.map((r) => (
            <li key={r.id} data-good={r.id} data-family={GOODS[r.id].family} style={{ '--c': lookOf(r.id).colour }}>
              <span className="universe-market-name">
                <GoodIcon good={r.id} size={20} />
                <span>
                  {r.name}
                  {r.have > 0 && <b> × {r.have}</b>}
                  {lookOf(r.id).grade && <em data-grade={lookOf(r.id).grade}>{lookOf(r.id).grade}</em>}
                  {wants.includes(r.id) && <em data-wanted="">{MARKET.wanted}</em>}
                </span>
              </span>
              {r.have > 0 && storyOf(hold.lots.find((l) => l.good === r.id)) && <span className="universe-market-story">{storyOf(hold.lots.find((l) => l.good === r.id))}</span>}
              {downs[r.id] && <span className="universe-market-yours">{MARKET.yoursDown(Math.round(downs[r.id].down * 100), downs[r.id].back)}</span>}
              {r.short && <span className="universe-market-short" data-short="">{MARKET.shortHere(r.short.mul, minutesLeft(r.short.until, args.t))}</span>}
              {r.dear && r.buy !== null && <span className="universe-market-short" data-dear="">{MARKET.dearHere(r.dear.mul, minutesLeft(r.dear.until, args.t))}</span>}
              {r.have > 0 && !paysMore(r.id) && !r.short && CARGO_TAB.wanted(wantedOf(r.id), near?.[r.id] ?? null) && <span className="universe-market-wanted">{CARGO_TAB.wanted(wantedOf(r.id), near?.[r.id] ?? null)} · {wayOf(r.id)}</span>}
              {usesOf(r.id).length > 0 && <span className="universe-market-makes">{MARKET.makes([...new Set(usesOf(r.id).map((u) => GOODS[u.out].name))])}</span>}
              {tips[r.id] && (
                <span className="universe-market-tip">
                  {MARKET.tip(tips[r.id])}
                  {onFly && <FlyThere to={tips[r.id].stationId} label={tips[r.id].label} onFly={onFly} />}
                </span>
              )}
              {/* (what it pays, then what it costs: a board's bid and ask, on one line beside the name) */}
              <span className="universe-market-acts">
                <button type="button" className="chip" disabled={!r.canSell} onClick={() => sell(r, 1)}>
                  {MARKET.sell(r.sell)}
                </button>
                {r.buy !== null && (
                  <button type="button" className="chip" data-price={r.buy} disabled={!r.canBuy} onClick={() => buy(r)}>
                    {MARKET.buy(r.buy)}
                  </button>
                )}
                {vendor && (
                  <button type="button" className="chip" data-haggle={deals[r.id]?.k ?? 0} disabled={Boolean(deals[r.id]?.last)} aria-label={HAGGLE.label(r.name.toLowerCase())} onClick={() => haggle(r)}>
                    {HAGGLE.press}
                  </button>
                )}
                {r.have > 1 && (
                  <button type="button" className="chip" onClick={() => sell(r, r.have)}>
                    {MARKET.sellAll}
                  </button>
                )}
                {r.have > 0 && (
                  <button type="button" className="chip" onClick={() => dump(r)}>
                    {MARKET.dump}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {shows('works') && <WorksPanel args={args} onSaid={(text, id) => setSaid(text, `recipe:${id}`)} />}
      {part === 'works' && !worksAt(station.type).length && !(worn > 0) && !(worth > 0) && <p className="universe-market-none">{DOCK_WORDS.noWork}</p>}
      {part === 'jobs' && !(jobs.length > 0 || offers.length > 0 || order) && <p className="universe-market-none">{DOCK_WORDS.noJobs}</p>}
      {shows('jobs') && (jobs.length > 0 || offers.length > 0 || order) && (
        <div className="universe-market-jobs">
          <h4>{MARKET.jobs}</h4>
          <ul>
            {jobs.map((j) => (
              <li key={j.id} data-job={j.id}>
                <span>{MARKET.onJob(j, goodName(j.good, j.n), Math.max(0, Math.ceil((j.until - args.t) / 60000)))}</span>
                {j.to === station.stationId ? (
                  <button type="button" className="chip" disabled={hold.count(j.good) < j.n} onClick={() => deliver(j)}>
                    {MARKET.deliver(j.deposit + j.pay)}
                  </button>
                ) : (
                  onFly && <FlyThere to={j.to} label={j.toLabel} onFly={onFly} chip />
                )}
              </li>
            ))}
            {order && (
              <li key={order.id} data-offer={order.id} data-order="">
                <span>
                  <GoodIcon good={order.good} size={16} /> {MARKET.order(order, goodName(order.good, order.n))}
                  <small>{MARKET.orderTerms(order)}</small>
                </span>
                <button type="button" className="chip" onClick={() => take(order)}>
                  {MARKET.take}
                </button>
              </li>
            )}
            {offers.map((o) => (
              <li key={o.id} data-offer={o.id}>
                <span>
                  {MARKET.offer(o, goodName(o.good, o.n))}
                  <small>{MARKET.offerTerms(o)}</small>
                </span>
                <button type="button" className="chip" onClick={() => take(o)}>
                  {MARKET.take}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* (what a press did: said over a line where it was pressed, MarketAnswer.jsx; and to a screen reader here, unseen) */}
      <MarketAnswer said={said} root={frame} />
      <p className="sr-only" role="status" aria-live="polite">
        {said?.text ?? ''}
      </p>
    </section>
  );
}

// the way to a station a tip or a job names: the card's own travel there (a jump, hops past the drive's range)
function FlyThere({ to, label, onFly, chip = false }) {
  return (
    <button type="button" className={chip ? 'chip universe-market-fly' : 'universe-market-fly'} onClick={() => onFly(to)} aria-label={MARKET.flyTo(label)}>
      {MARKET.flyThere}
    </button>
  );
}
