import { useState } from 'react';
import { GOODS } from '../market/goods';
import { batchesOf, feeOf, runWork, worksAt } from '../market/works';
import GoodIcon from '../menu/GoodIcon';
import { MARKET } from '../words';

// A docked station's works, under its market's goods (MarketTab.jsx): the
// recipes its kind of station runs (market/works.js), each as what goes in
// and what comes out, how many batches the hold makes, and a button that
// makes them all for the fee a batch. A recipe the hold can't feed is shown
// dimmed, so a pilot sees what to bring. `args` is the Market tab's own
// { market, economy, station, crew, room }.
export default function WorksPanel({ args, onSaid }) {
  const [, setRan] = useState(0);
  const { market, economy, station, crew, room } = args;
  const recipes = worksAt(station?.type);
  if (!market || !economy || !recipes.length) return null;
  const hold = market.hold(crew, room);
  const run = (r) => {
    const done = runWork({ ...args, recipe: r });
    setRan((k) => k + 1);
    onSaid(done.ok ? MARKET.ran(done.n, GOODS[r.out].name, done.paid) : MARKET.worksWhy[done.why]);
  };
  return (
    <div className="universe-market-works">
      <h4>{MARKET.works}</h4>
      <ul>
        {recipes.map((r) => {
          const k = batchesOf(r, hold.count);
          const fee = feeOf(r);
          const ins = Object.entries(r.ins);
          return (
            <li key={r.id} data-recipe={r.id} data-ready={k > 0 || undefined}>
              <span className="universe-market-recipe">
                {ins.map(([g, n]) => (
                  <span key={g} className="universe-market-in" title={GOODS[g].name}>
                    {n}
                    <GoodIcon good={g} size={18} />
                  </span>
                ))}
                <span aria-hidden="true">→</span>
                <GoodIcon good={r.out} size={18} />
                <span className="universe-market-recipe-words">{MARKET.recipe(ins.map(([g, n]) => `${n} ${GOODS[g].name.toLowerCase()}`).join(' + '), GOODS[r.out].name)}</span>
              </span>
              <button type="button" className="chip" disabled={!(k > 0) || economy.credits < fee} onClick={() => run(r)}>
                {MARKET.run(Math.max(1, k), fee * Math.max(1, k))}
              </button>
            </li>
          );
        })}
      </ul>
      {!recipes.some((r) => batchesOf(r, hold.count) > 0) && <p className="universe-market-works-none">{MARKET.worksNone}</p>}
    </div>
  );
}
