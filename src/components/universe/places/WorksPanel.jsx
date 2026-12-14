import { useState } from 'react';
import { GOODS, goodName } from '../market/goods';
import { priceAt } from '../market/trade';
import { batchesOf, feeOf, freesOf, runWork, shortOf, worksAt } from '../market/works';
import GoodIcon from '../menu/GoodIcon';
import { MARKET } from '../words';

// A docked station's works, under its market's goods (MarketTab.jsx): the
// recipes its kind of station runs (market/works.js), each as what goes in
// and what comes out, what the output sells for here and the room a batch
// frees. A recipe the hold can feed has a count to choose (− and +, up to
// what the goods and the credits run to) and a button that makes that many,
// and one that makes them all. A recipe it can't feed is shown dimmed with
// what one batch still wants aboard. `args` is the Market tab's own
// { market, economy, station, crew, room }; onSaid(text, recipeId) says what a
// press did, at its recipe.
export default function WorksPanel({ args, onSaid }) {
  const [counts, setCounts] = useState({});
  const { market, economy, station, crew, room } = args;
  const recipes = worksAt(station?.type);
  if (!market || !economy || !recipes.length) return null;
  const hold = market.hold(crew, room);
  const t = args.t ?? Date.now(); // (the dock tab's one moment, MarketTab's: its prices beside the rows' own)
  const here = { sector: station.sector, pocket: station.pocket ?? null };
  const run = (r, n) => {
    const done = runWork({ ...args, recipe: r, n });
    setCounts((c) => ({ ...c, [r.id]: 1 }));
    onSaid(done.ok ? MARKET.ran(done.n, goodName(r.out, done.n), done.paid) : MARKET.worksWhy[done.why], r.id);
  };
  return (
    <div className="universe-market-works">
      <h4>{MARKET.works}</h4>
      <ul>
        {recipes.map((r) => {
          const fee = feeOf(r);
          // (as many as the goods and the credits run to)
          const most = Math.min(batchesOf(r, hold.count), fee > 0 ? Math.floor(economy.credits / fee) : Infinity);
          const k = Math.min(Math.max(1, counts[r.id] ?? 1), Math.max(1, most));
          const ins = Object.entries(r.ins);
          const short = shortOf(r, hold.count);
          const sells = priceAt(market, station, r.out, here, t).sell;
          const set = (n) => setCounts((c) => ({ ...c, [r.id]: Math.min(Math.max(1, n), Math.max(1, most)) }));
          return (
            <li key={r.id} data-recipe={r.id} data-ready={most > 0 || undefined}>
              <span className="universe-market-recipe">
                {ins.map(([g, n]) => (
                  <span key={g} className="universe-market-in" title={GOODS[g].name}>
                    {n}
                    <GoodIcon good={g} size={18} />
                  </span>
                ))}
                <span aria-hidden="true">→</span>
                <GoodIcon good={r.out} size={18} />
                <span className="universe-market-recipe-words">{MARKET.recipe(ins.map(([g, n]) => `${n} ${goodName(g, n).toLowerCase()}`).join(' + '), goodName(r.out, 1))}</span>
                <span className="universe-market-recipe-gain">{MARKET.recipeGain(sells, freesOf(r))}</span>
                {short.length > 0 && <span className="universe-market-recipe-short">{MARKET.needsMore(short.map((x) => ({ n: x.n, name: goodName(x.good, x.n) })))}</span>}
              </span>
              {most > 0 ? (
                <span className="universe-market-make">
                  {most > 1 && (
                    <span className="universe-market-count" role="group" aria-label={MARKET.countOf(GOODS[r.out].name)}>
                      <button type="button" className="chip" disabled={k <= 1} onClick={() => set(k - 1)} aria-label={MARKET.fewer}>
                        −
                      </button>
                      <output aria-live="polite">{k}</output>
                      <button type="button" className="chip" disabled={k >= most} onClick={() => set(k + 1)} aria-label={MARKET.more}>
                        +
                      </button>
                    </span>
                  )}
                  <button type="button" className="chip" data-make="" onClick={() => run(r, k)}>
                    {MARKET.run(k, fee * k)}
                  </button>
                  {most > 1 && (
                    <button type="button" className="chip" data-all="" onClick={() => run(r, most)}>
                      {MARKET.runAll(most, fee * most)}
                    </button>
                  )}
                </span>
              ) : (
                <span className="universe-market-make">
                  <button type="button" className="chip" disabled>
                    {MARKET.run(1, fee)}
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {!recipes.some((r) => batchesOf(r, hold.count) > 0) && <p className="universe-market-works-none">{MARKET.worksNone}</p>}
    </div>
  );
}
