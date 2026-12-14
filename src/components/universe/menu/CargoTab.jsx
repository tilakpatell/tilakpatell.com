import { useEconomy } from '../EconomyProvider';
import { GOODS, goodName } from '../market/goods';
import { WORKS } from '../market/works';
import { placeMarkets, shortAt } from '../market/trade';
import { bestKnown } from '../market/wanted';
import { minutesLeft } from '../market/shortage';
import { useState } from 'react';
import { sectorAt } from '../../../lib/space/address.js';
import { AIDS, MARKET, CARGO_TAB as CARGO } from '../words';
import { AIDS as AID } from '../market/aids';
import { headOf } from '../../hangar/hangarHead';
import GoodIcon from './GoodIcon';
import { useWantsNear } from './useWantsNear';
import OrdersPanel from './OrdersPanel';
import MarketTab from '../places/MarketTab';
import './cargo.css';

// The flight menu's Cargo tab: the money and the hold. The credits (one purse
// on both maps and in every world: economy.js), the level and how far to the
// next, what's been earned and spent and what for, and the hold, a card a
// good: its icon and colour, where the oldest of it came from, what it's
// worth and the best a station you know pays, what a station's works make of
// it (market/manifest.js's manifestOf, handed in as `manifest`), where it's
// paid more (its `wanted`, with the nearest such area from `from`, the ship's
// { sector, pocket }: market/wanted.js through useWantsNear, said once it's
// worked out at idle) and the nearest station you know that pays more, with
// a way there (wanted.js's bestKnown; Fly there through onFly, or “not charted
// yet” where you know none), and a hull
// patch's use (`onUse(id)`, with the hull's `wear`), and a shield cell's or an
// ammo pack's (the same `onUse`, which answers market/aids.js's { ok, why }:
// said under the cards). With no manifest (no
// market yet), the ships session's sheet's `hold` ({ used, room, goods })
// is drawn plain. The charts and the unsold data are its `explored` and
// `data`. Under the hold, the deliveries taken on (the market's jobs(): { id,
// to, toLabel, good, n, pay, until }), each as the Market tab says it, with a
// way there (onFly(to): the page's travel) where the page can fly to it.
// Parked at a station with a market (`trade`: { station | dest, name }, the
// page's), its Market comes first, Trade here: the side panel's own
// (places/MarketTab.jsx), where a controller can walk it. Over
// them, this hour's orders at the stations you know (OrdersPanel.jsx, for the
// `crew` and its hold's `room`), each taken from here.

const HOLD = 12; // (the room drawn while there's no sheet to say it)
const n = (v) => (Number.isFinite(v) ? Math.round(v).toLocaleString('en-GB') : '0');

export default function CargoTab({ trade = null, crew = null, room: roomOf = 0, from = null, hold = null, manifest = null, wear = 0, onUse = null, explored = null, data = 0, jobs = [], onFly = null, now = Date.now(), podHere = null }) {
  const { economy, market } = useEconomy();
  // (the stations you know and the hand-made markets: where a good is paid more, the nearest of them)
  const known = market ? [...market.known(), ...placeMarkets()] : [];
  // (the nearest area wanting each good, from the ship's sector: worked out at idle, said when ready)
  const near = useWantsNear(from);
  // (a fight's aid used: what it did, or why it couldn't be: market/aids.js's answer, through onUse)
  const [said, setSaid] = useState(null);
  const aid = (id) => {
    const r = onUse?.(id);
    if (!r) return;
    setSaid(r.ok ? (Number.isFinite(r.shield) ? AIDS.done.cells(Math.round(r.shield)) : AIDS.done.ammo(r.ammo)) : (AIDS.why[r.why] ?? AIDS.why.unknown));
  };
  // (your cargo pod, where you went down: how much, how far and a course to it here; in another space, where, with
  // no way from here; nothing said while the map can't say which: signatures/pod.js, trips.js's toPod)
  const pod = market?.pod?.() ?? null;
  const mine = pod && crew && pod.crew === crew ? pod : null;
  const podUnits = mine ? mine.lots.reduce((k, l) => k + l.n, 0) : 0;
  const podWorth = mine ? mine.lots.reduce((k, l) => k + (GOODS[l.good]?.base ?? 0) * l.n, 0) : 0;
  const podLine = !mine || podHere === null ? null : podHere ? { here: true, text: CARGO.pod(podUnits, podWorth, from?.sector ? Math.max(...sectorAt(...podHere.at).map((v, i) => Math.abs(v - from.sector[i]))) : null) } : { here: false, text: CARGO.podAway(podUnits, podWorth, mine.spaceName ?? (mine.space ? 'a pocket universe' : 'the universe')) };
  const r = economy?.record?.() ?? null;
  const head = headOf(r);
  const rows = manifest?.rows ?? (hold?.goods ?? []).map((g) => ({ id: g.id, name: g.name, n: g.n, worth: (GOODS[g.id]?.base ?? 0) * g.n, story: null, best: null, makes: [], use: null }));
  const room = manifest?.room || hold?.room || HOLD;
  const used = manifest?.used ?? hold?.used ?? 0;
  const worth = rows.reduce((k, g) => k + (g.worth ?? 0), 0);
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
      {/* (parked at a station with a market: its Market first, what a docked pilot came to do; the side panel's,
          here where a controller walks the menu, its Fly there shutting the menu first as the deliveries' do) */}
      {trade && crew && (
        <section className="fm-trade" aria-label={CARGO.tradeHere(trade.name)}>
          <p className="fm-h">{CARGO.tradeHere(trade.name)}</p>
          <MarketTab station={trade.station ?? null} dest={trade.dest ?? null} crew={crew} onFly={onFly} />
        </section>
      )}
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
      {podLine && (
        <p className="fm-good-way fm-pod" data-pod={podLine.here ? 'here' : 'away'}>
          <span>{podLine.text}</span>
          {podLine.here && onFly && (
            <button type="button" className="fm-chip fm-good-go" onClick={() => onFly('pod')}>
              Fly there
            </button>
          )}
        </p>
      )}
      <section className="fm-hold" aria-label="The hold">
        {/* (the hold's head, its room and the family bar: pinned over the cards as they scroll, above the body's edge fade) */}
        <div className="fm-hold-top">
          <div className="fm-hold-head">
            <h3 className="fm-h">The hold</h3>
            <span className="fm-muted">
              {n(used)} of {n(room)} room{worth > 0 ? ` · ${CARGO.worth(worth)}` : ''}
            </span>
          </div>
          {/* (the hold's room, filled by family: each its colour) */}
          <span className="fm-hold-fill" role="img" aria-label={CARGO.fill(used, room)}>
            {(manifest?.families ?? []).map((f) => (
              <span key={f.family} data-family={f.family} style={{ '--w': f.n / Math.max(1, room), '--c': f.colour }} />
            ))}
          </span>
        </div>
        {rows.length > 0 && (
          <ul className="fm-goods">
            {rows.map((g) => (
              <li key={g.id} className="fm-good" data-good={g.id} data-family={GOODS[g.id]?.family} style={g.look ? { '--c': g.look.colour } : undefined}>
                <GoodIcon good={g.id} size={34} className="fm-good-icon" />
                <div className="fm-good-body">
                  <p className="fm-good-name">
                    <span>{g.name}</span>
                    <b>×{n(g.n)}</b>
                    {g.look?.grade && <em data-grade={g.look.grade}>{g.look.grade}</em>}
                  </p>
                  {g.story && <p className="fm-good-story">{g.story}</p>}
                  <p className="fm-good-worth">
                    {CARGO.base(GOODS[g.id]?.base ?? 0)}
                    {g.best && <span> · {CARGO.best(g.best)}</span>}
                  </p>
                  {g.makes?.length > 0 && <p className="fm-good-makes">{CARGO.makes(g.makes)}</p>}
                  {g.wanted && CARGO.wanted(g.wanted, near?.[g.id] ?? null) && <p className="fm-good-wanted">{CARGO.wanted(g.wanted, near?.[g.id] ?? null)}</p>}
                  {g.wanted && CARGO.wanted(g.wanted) && <WayThere way={bestKnown(g.id, known, from, { liveOf: (st) => shortAt(market, st, g.id, now) })} onFly={onFly} now={now} />}
                  {g.use === 'patch' && (
                    <button type="button" className="fm-chip fm-good-use" disabled={!onUse || !(wear > 0)} onClick={() => onUse?.(g.id)}>
                      {wear > 0 ? CARGO.patch(Math.round(wear * 100), Math.round(Math.min(wear, WORKS.mends) * 100)) : CARGO.sound}
                    </button>
                  )}
                  {g.use === 'aid' && (
                    <button type="button" className="fm-chip fm-good-use" data-aid={g.id} disabled={!onUse} onClick={() => aid(g.id)}>
                      {g.id === 'cells' ? AIDS.use.cells(AID.cells.shield) : AIDS.use.ammo}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {!rows.length && <p className="fm-text fm-muted">{CARGO.empty}</p>}
        <p className="fm-text fm-muted fm-aid-said" role="status" aria-live="polite">
          {said ?? ''}
        </p>
      </section>
      {/* (this hour's orders at the stations you know, taken from here: OrdersPanel.jsx) */}
      <OrdersPanel crew={crew} room={roomOf} from={from} onFly={onFly} onSaid={setSaid} />
      {jobs.length > 0 && (
        <section className="fm-jobs" aria-label="Deliveries">
          <h3 className="fm-h">Deliveries</h3>
          <ul>
            {jobs.map((j) => {
              const left = Math.max(0, Math.ceil((j.until - now) / 60000));
              return (
                <li key={j.id} className="fm-job" data-late={left === 0 || undefined}>
                  <GoodIcon good={j.good} size={20} />
                  <span className="fm-job-what">{MARKET.onJob(j, goodName(j.good, j.n), left)}</span>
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

// (the wanted line's way there: the nearest station you know that pays more, with Fly there where the page can fly)
export function WayThere({ way, onFly, now = Date.now() }) {
  return (
    <p className="fm-good-way" data-to={way?.station.stationId ?? undefined}>
      <span>{way ? CARGO.wantedAt(way.station.label, way.d, way.short ? { mul: way.short.mul, min: minutesLeft(way.short.until, now) } : null, way.station.seen) : CARGO.wantedNone}</span>
      {way && onFly && (
        <button type="button" className="fm-chip fm-good-go" onClick={() => onFly(way.station.stationId)}>
          {CARGO.wantedGo}
        </button>
      )}
    </p>
  );
}
