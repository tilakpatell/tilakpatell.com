import { useEconomy } from '../EconomyProvider';
import { GOODS } from '../market/goods';
import { MARKET } from '../words';
import { headOf } from '../../hangar/hangarHead';

// The flight menu's Cargo tab: the money and the hold. The credits (one purse
// on both maps and in every world: economy.js), the level and how far to the
// next, what's been earned and spent and what for, and the hold, a slot a
// good carried. The hold, the charts and the unsold data are the ships,
// economy and exploration session's shipSheet's: `hold` is its
// { used, room, goods } (the market's goods, { id, name, n }), `explored` its
// { sectors, systems, surveyed, furthest } and `data` the scans not sold yet.
// Under the hold, the deliveries taken on (the market's jobs(): { id, to,
// toLabel, good, n, pay, until }), each as the Market tab says it, with a way
// there (onFly(to): the page's travel) where the page can fly to it.

const HOLD = 12; // (the slots drawn while there's no sheet to say the room)
const n = (v) => (Number.isFinite(v) ? Math.round(v).toLocaleString('en-GB') : '0');

export default function CargoTab({ hold = null, explored = null, data = 0, jobs = [], onFly = null, now = Date.now() }) {
  const { economy } = useEconomy();
  const r = economy?.record?.() ?? null;
  const head = headOf(r);
  const goods = hold?.goods ?? [];
  const room = hold?.room ?? HOLD;
  const empty = Math.max(0, Math.min(room, 48) - goods.length);
  const stats = [
    ['Earned', `${n(r?.earned)} cr`],
    ['Spent', `${n(r?.spent)} cr`],
    ['Kills', n(r?.kills)],
    ['Rescues', n(r?.rescues)],
    ['Battles won', n(r?.wins)],
    ['Jobs done', n(r?.quests)],
    ['Systems charted', n(explored?.systems)],
    ['Data unsold', n(data)],
  ];
  return (
    <div className="fm-cargo">
      <section className="fm-money" aria-label="Credits">
        <p className="fm-h">Credits</p>
        <p className="fm-big">{n(head.credits)}</p>
        <p className="fm-sub">
          Level {head.level} · {head.title}
        </p>
        <span className="fm-bar" role="img" aria-label={`${Math.round(head.toNext * 100)}% of the way to the next level`}>
          <span style={{ '--v': head.toNext }} />
        </span>
        <dl className="fm-stats">
          {stats.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="fm-hold" aria-label="The hold">
        <div className="fm-hold-head">
          <h3 className="fm-h">The hold</h3>
          <span className="fm-muted">{hold ? `${n(hold.used)} of ${n(room)} room` : 'Empty'}</span>
        </div>
        <div className="fm-hold-grid">
          {goods.map((g) => (
            <div key={g.id} className="fm-slot" title={Number.isFinite(g.value) ? `${g.name}: ${g.n}, worth ${n(g.value)} credits` : `${g.name}: ${g.n}`}>
              <span className="fm-slot-key">×{g.n}</span>
              <span className="fm-slot-name">{g.name}</span>
            </div>
          ))}
          {Array.from({ length: empty }, (_, i) => (
            <div key={`e${i}`} className="fm-slot" data-empty="" aria-hidden="true" />
          ))}
        </div>
        {!goods.length && <p className="fm-text fm-muted">Nothing in the hold. What you pick up and buy to trade is kept here.</p>}
      </section>
      {jobs.length > 0 && (
        <section className="fm-jobs" aria-label="Deliveries">
          <h3 className="fm-h">Deliveries</h3>
          <ul>
            {jobs.map((j) => {
              const left = Math.max(0, Math.ceil((j.until - now) / 60000));
              return (
                <li key={j.id} className="fm-job" data-late={left === 0 || undefined}>
                  <span className="fm-job-what">{MARKET.onJob(j, GOODS[j.good]?.name ?? j.good, left)}</span>
                  {j.pay > 0 && <span className="fm-muted">pays {n(j.pay)} cr</span>}
                  {onFly && (
                    <button type="button" className="fm-chip fm-job-go" onClick={() => onFly(j.to)}>
                      Fly there
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
