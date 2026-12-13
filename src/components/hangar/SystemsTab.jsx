import { useMemo, useState } from 'react';
import { GoodIcon, signatureLine, systemRows } from '../universe/shared/hangar';
import { useEconomy } from '../universe/shared/wallet';
import { Meter } from './Meter';
import { SYSTEM_ICONS } from './shared/icons';
import { priced } from '../../lib/money';

// The Hangar's Systems: the ship's role and its signature at the head, with
// how many of its tiers past stock are fitted and the credits to spend;
// then its seven core systems, Mk I to Mk V, a row each, read across like a
// table (the rows' columns line up, a subgrid): its mark, its name and what
// it does in a few words, its tier as a track of five (the next one
// outlined), what it does now and at the next tier, and the one button that
// fits it. A tier is bought for this crew alone (its ship, or the garage
// build it flies in its place) and never sold back; Mk III to Mk V take
// some of their price in the system's parts, made at a station's works, and
// Mk IV and Mk V a rare from far out as well (the rules: universe/ships/).
// What a tier takes runs under its row: each good's icon, how many, how
// many are aboard and where it's made or found (ships/sheet.js's wantsOf).
// A tier short of credits or locked keeps its button, dimmed, and says why
// under it.

const MKS = ['I', 'II', 'III', 'IV', 'V']; // (Mk I to Mk V: ships/profiles.js's MAX_TIER)
const ABOUT = {
  engines: 'Cruise, boost and acceleration',
  pulse: 'Speed across a system, place to place',
  hyperdrive: 'How far a jump goes, and how soon the next',
  shields: 'How much the shields can take',
  scanner: 'How far a scan reaches',
  hold: 'How much cargo the ship carries',
  reactor: 'Power for the parts you fit',
};
const RANK = <path d="M5 9.5 12 5l7 4.5M5 14.5 12 10l7 4.5M5 19.5 12 15l7 4.5" />;
const Glyph = ({ children, size = 24 }) => (
  <svg className="hangar-glyph" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const cr = (n) => priced(n); // (in the ship's money: lib/money.js)

// why a tier can't be bought yet, in a few words: the credits it's short, or what the rules say
function whyNot(r, credits) {
  if (!r.pill || r.pill.kind === 'buy') return null;
  if (r.pill.kind === 'short') return `${cr(Math.max(0, r.item.price - credits))} short`;
  return cap(r.pill.text);
}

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
  const credits = Math.max(0, economy?.credits ?? 0);
  const fitted = rows.reduce((s, r) => s + r.tier - 1, 0);
  const most = rows.length * (MKS.length - 1);
  return (
    <div className="hangar-page hangar-systems">
      <section className="hangar-sign" aria-label="The ship’s role">
        <span className="hangar-emblem hangar-sign-mark">
          <Glyph size={30}>{RANK}</Glyph>
        </span>
        <div className="hangar-sign-words">
          <span className="hangar-tag">Its role</span>
          <h3 className="hangar-sign-role">{sign.role}</h3>
          <p className="hangar-sign-line">{sign.line}</p>
        </div>
        <div className="hangar-sign-total">
          <Meter label="Tiers fitted" value={`${fitted} of ${most}`} v={most ? fitted / most : 0} />
          <p className="hangar-sign-purse">
            <span className="hangar-tag">Credits</span>
            <b>{cr(credits)}</b>
          </p>
        </div>
      </section>

      <section className="hangar-sec" aria-label="Core systems">
        <header className="hangar-sec-head">
          <h3>Core systems</h3>
          <p className="hangar-sec-meta">Each from Mk I to Mk V, bought for this ship alone</p>
        </header>
        <ul className="hangar-system-list">
          {rows.map((r) => {
            const why = whyNot(r, credits);
            const next = r.item ? `Mk ${MKS[r.tier]}` : null;
            return (
              <li key={r.id} className="hangar-system" data-system={r.id} data-tier={r.tier} data-top={r.item ? undefined : ''}>
                <span className="hangar-emblem">
                  <Glyph>{SYSTEM_ICONS[r.id] ?? SYSTEM_ICONS.reactor}</Glyph>
                </span>
                <div className="hangar-system-id">
                  <b className="hangar-system-name">{r.label}</b>
                  <span className="hangar-system-about">{ABOUT[r.id]}</span>
                </div>
                <div className="hangar-system-track" role="img" aria-label={`${r.mk} of Mk V`}>
                  {MKS.map((m, i) => (
                    <span key={m} data-on={i < r.tier ? '' : undefined} data-now={i === r.tier - 1 ? '' : undefined} data-next={r.item && i === r.tier ? '' : undefined}>
                      {m}
                    </span>
                  ))}
                </div>
                <dl className="hangar-system-values">
                  <div>
                    <dt>Now</dt>
                    <dd>{r.value}</dd>
                  </div>
                  <div data-next="">
                    <dt>{next ?? 'Top'}</dt>
                    <dd>{r.nextValue ?? 'As good as it gets'}</dd>
                  </div>
                </dl>
                <div className="hangar-system-act">
                  {r.pill ? (
                    <button type="button" className="hangar-go" data-pill={r.pill.kind} data-lit={r.pill.kind === 'buy' ? '' : undefined} disabled={r.pill.kind !== 'buy'} onClick={() => buy(r)}>
                      <span>
                        Upgrade<span className="sr-only"> to {r.item.name}</span> · {cr(r.item.price)}
                      </span>
                    </button>
                  ) : (
                    !r.item && <p className="hangar-system-done">Fitted to the top</p>
                  )}
                  {why && <p className="hangar-system-why">{why}</p>}
                </div>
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
            );
          })}
        </ul>
        <p className="hangar-note">Mk III to Mk V take parts made at a station’s works, each counted at its worth against the price; Mk IV and Mk V need a rare found far from the Core as well.</p>
        <p className="hangar-note" role="status" aria-live="polite">
          {said ?? ''}
        </p>
      </section>
    </div>
  );
}
