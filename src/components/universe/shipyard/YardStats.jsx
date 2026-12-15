import { RiLock2Line } from 'react-icons/ri';
import { READOUT_LABEL } from '../outfit';
import { priced } from '../../../lib/money';

// The shipyard's card over the showroom's right: what's pointed at (a
// paint's name and price, or why it's locked), then the ship's performance:
// its own, as it came from its yard, with the crew's skills and its core
// systems' tiers on it. `look`: YardList's onLook record.

const cr = (n) => priced(n); // (in the ship's money: lib/money.js)
const pct = (n) => `${n > 0 ? '+' : '−'}${Math.abs(n)}%`;

export default function YardStats({ look = null, now }) {
  return (
    <aside className="ys" aria-label="Performance">
      {look && (
        <section className="ys-item" aria-live="polite">
          <h3 className="ys-name">
            {look.locked && <RiLock2Line aria-hidden="true" />}
            {look.name}
          </h3>
          {look.locked ? <p className="ys-why">Locked. {look.why}.</p> : look.blurb && <p className="ys-blurb">{look.blurb}</p>}
          {look.price > 0 && (
            <p className="ys-meta">
              <span>{cr(look.price)}</span>
            </p>
          )}
        </section>
      )}
      <section className="ys-perf">
        <h3 className="ys-h">Performance</h3>
        <dl className="ys-bars">
          {now.map((r) => (
            <div key={r.id} className="ys-bar-row">
              <dt>{READOUT_LABEL[r.id]}</dt>
              <dd>
                <span className="ys-bar" style={{ '--now': r.bar, '--then': r.bar }}>
                  <i />
                  <b />
                </span>
                <span className="ys-change">{r.change ? pct(r.change) : 'Stock'}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </aside>
  );
}
