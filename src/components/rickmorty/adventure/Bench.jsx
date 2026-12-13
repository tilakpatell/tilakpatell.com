import { Suspense, lazy, useState } from 'react';
import { perkRows } from './benchRows';
import { CURIOS, curioById } from './curios';
import { schmeckles, usePurse } from './purse';
import { useCurios } from './useCurios';

const CurioViewer = lazy(() => import('./CurioViewer.jsx').catch(() => ({ default: () => null })));

const WHERE = { c137: 'Somewhere in C-137', portal: 'Somewhere through the portal', citadel: 'Somewhere at the Citadel' };

// Rick's bench in the garage (opened as a place: ../world/Place.jsx): a
// counter where Schmeckles (./purse.js) buy the perks (./perks.js), and the
// shelf of curios found (./curios.js), each turning in the worlds' finish
// once picked. Nothing the wardrobe or the dial has today is sold here.
export default function Bench() {
  const [tab, setTab] = useState('perks');
  const purse = usePurse();
  return (
    <div className="rm-bench">
      <p className="rm-bench-purse">{purse.balance == null ? 'Counting the Schmeckles…' : `You have ${schmeckles(purse.balance)}.`}</p>
      <div className="rm-bench-tabs" role="group" aria-label="The bench">
        {[
          ['perks', 'Perks'],
          ['shelf', 'The shelf'],
        ].map(([id, label]) => (
          <button key={id} type="button" className="rm-btn rm-btn-ghost" aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'perks' ? <Perks purse={purse} /> : <Shelf />}
    </div>
  );
}

function Perks({ purse }) {
  const [said, setSaid] = useState(null);
  const rows = perkRows(purse.owns, purse.balance);
  return (
    <>
      <ul className="rm-bench-list">
        {rows.map(({ perk, item, state, note }) => (
          <li key={perk.id} className="rm-bench-row" data-state={state}>
            <div>
              <b>{perk.name}</b>
              <span>{perk.says}</span>
            </div>
            {state === 'buy' ? (
              <button type="button" className="rm-btn" onClick={() => setSaid(purse.buy(item) ? `${perk.name}: on the bench.` : 'That didn’t go through. Try again.')}>
                {note}
              </button>
            ) : (
              <em>{note}</em>
            )}
          </li>
        ))}
      </ul>
      <p className="rm-bench-said" role="status">
        {said}
      </p>
    </>
  );
}

function Shelf() {
  const { found } = useCurios();
  const [pick, setPick] = useState(() => found[0] ?? null);
  const curio = curioById(pick);
  return (
    <div className="rm-shelf">
      <p className="rm-bench-purse">
        {found.length} of {CURIOS.length} curios found.
      </p>
      <ul className="rm-shelf-grid">
        {CURIOS.map((c) =>
          found.includes(c.id) ? (
            <li key={c.id}>
              <button type="button" className="rm-shelf-slot" aria-pressed={pick === c.id} onClick={() => setPick(c.id)}>
                {c.name}
              </button>
            </li>
          ) : (
            <li key={c.id} className="rm-shelf-slot" data-empty="">
              <span aria-hidden="true">?</span>
              <span className="sr-only">Not found yet: </span>
              {WHERE[c.world]}
            </li>
          ),
        )}
      </ul>
      {curio && (
        <figure className="rm-shelf-pick">
          <Suspense fallback={null}>
            <CurioViewer curio={curio} />
          </Suspense>
          <figcaption>
            <b>{curio.name}</b> {curio.says}
          </figcaption>
        </figure>
      )}
    </div>
  );
}
