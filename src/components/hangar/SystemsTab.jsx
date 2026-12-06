import { useMemo, useState } from 'react';
import { GoodIcon, signatureLine, systemRows } from '../universe/shared/hangar';
import { useEconomy } from '../universe/shared/wallet';

// The Hangar's Systems: the ship's seven core systems, Mk I to Mk V, each
// with what it does now and at the next tier, and the next tier for sale.
// A tier is bought for this crew alone (its ship, or the garage build it
// flies in its place) and never sold back; Mk III to Mk V take some of their
// price in the system's parts, made at a station's works, and Mk IV and Mk V
// a rare from far out as well (the rules: universe/ships/). Under each row,
// what its next tier takes: each good's icon, how many, how many are aboard
// and where it's made or found (ships/sheet.js's wantsOf).

export default function SystemsTab({ ship, build = null }) {
  const { economy, market, version } = useEconomy();
  const [said, setSaid] = useState(null);
  // (the wallet's version says its credits or what it owns changed: read here, as useYard reads it)
  const sign = useMemo(() => signatureLine(ship, build), [ship, build]);
  const rows = useMemo(() => (version >= 0 ? systemRows({ crew: ship, build, economy, market }) : []), [ship, build, economy, market, version]);
  const buy = (row) => {
    const r = economy?.checkout([row.item]);
    setSaid(r?.ok ? `${row.item.name} fitted` : null);
  };
  return (
    <div className="hangar-page hangar-systems">
      <section aria-label="Core systems">
        <h3>{sign.role}</h3>
        <p className="hangar-note">{sign.line}</p>
        <h3>Core systems</h3>
        <p className="hangar-note">Each tier is this ship’s own. Mk III to Mk V take parts made at a station’s works from alloys, fuel cells and components, each counted at its worth against the price; Mk IV and Mk V need a rare found far from the Core as well.</p>
        <ul className="hangar-lines">
          {rows.map((r) => (
            <li key={r.id} data-system={r.id} data-tier={r.tier}>
              <span className="hangar-line-key">{r.mk}</span>
              <b className="hangar-line-name">{r.label}</b>
              <span className="hangar-line-does">
                {r.value}
                {r.nextValue && ` → ${r.nextValue}`}
              </span>
              {r.pill ? (
                <button type="button" data-pill={r.pill.kind} disabled={r.pill.kind !== 'buy'} onClick={() => buy(r)}>
                  {r.pill.kind === 'buy' ? `${r.item.name} · ${r.item.price.toLocaleString('en-GB')} ¢` : r.pill.text}
                </button>
              ) : (
                <span className="hangar-unique-open">{r.item ? '' : 'Top tier'}</span>
              )}
              {r.wants?.length > 0 && (
                <ul className="hangar-wants" aria-label={`${r.item.name} takes`}>
                  {r.wants.map((w) => (
                    <li key={w.id} data-good={w.id} data-short={w.short > 0 || undefined}>
                      <GoodIcon good={w.id} size={18} />
                      <b>
                        {w.n} {w.name.toLowerCase()}
                      </b>
                      <span>{w.short > 0 ? `${w.have} aboard, ${w.short} short` : `${w.have} aboard`}</span>
                      {w.where && <span className="hangar-wants-where">{w.where}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        <p className="hangar-note" role="status" aria-live="polite">
          {said ?? ''}
        </p>
      </section>
    </div>
  );
}
