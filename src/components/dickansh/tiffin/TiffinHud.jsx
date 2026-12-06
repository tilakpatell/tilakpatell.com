import { useEffect, useRef, useState } from 'react';
import { RiArrowRightLine, RiCheckLine, RiCloseLine, RiRestaurantLine, RiTimeLine, RiVipCrownLine } from 'react-icons/ri';
import { useFrameLoop } from '../../../lib/hooks';
import { typing } from '../../games/pad';
import { nameOf } from '../names';
import { DISHES, RANKS } from './menu';
import './tiffin.css';

// What goes over the 3D at the Tiffin House (./run.js runs it; this reads
// its peek() every frame and sends what you do to its act()):
// - on foot, what's within reach and its key (F): a chair, the manager, a
//   station or the order window on the job;
// - sat at a table: the menu card (up to three dishes and a drink), the
//   order on its way, eating (click the food, or Take a bite), the bill and
//   its tip, and another order or up;
// - on the job: the day (its guests, the line, points and tips), the ticket
//   rail (each order, what's cooked and plated, the guest's patience), and
//   at a station its controls: hold (the button or Space), circle (the pad,
//   or hold Space), wait, tap and choose (the buttons or 1–9), the step's
//   finish (Enter); and the day's end, its grade and what it unlocked.
// Esc is the party's (../HeroEntry.jsx): up from the table, out of the station.
//
// <TiffinHud party /> — `party`: the scene's party api (its tiffin's peek,
// act and back)

const TURN = Math.PI * 2;
const MAX_ITEMS = 3;
const GROUPS = [
  { id: 'tiffin', name: 'Tiffins', te: 'టిఫిన్లు' },
  { id: 'meal', name: 'Meals', te: 'భోజనం' },
  { id: 'drink', name: 'To drink', te: 'పానీయాలు' },
];
const MENU = Object.entries(DISHES).map(([id, d]) => ({ id, ...d }));
const rupees = (n) => `₹${n}`;
const stars = (n) => '★'.repeat(Math.floor(n)) + (n % 1 ? '½' : '');

// a meter: where it's got to, and the band to stop it in
function Meter({ value, target, label }) {
  return (
    <div className="tf-meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      {target && <span className="tf-meter-band" style={{ left: `${target[0] * 100}%`, width: `${(target[1] - target[0]) * 100}%` }} />}
      <span className="tf-meter-fill" style={{ width: `${Math.min(1, value) * 100}%` }} />
    </div>
  );
}

// the stirring pad: round and round with a finger or the mouse
function CirclePad({ onTurn }) {
  const last = useRef(null);
  const angle = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
  };
  return (
    <div
      className="tf-pad"
      role="button"
      tabIndex={-1}
      aria-label="Circle here to stir and spread"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        last.current = angle(e);
      }}
      onPointerMove={(e) => {
        if (last.current == null) return;
        const a = angle(e);
        let d = a - last.current;
        if (d > Math.PI) d -= TURN;
        if (d < -Math.PI) d += TURN;
        last.current = a;
        if (Math.abs(d) > 0.001) onTurn(Math.abs(d));
      }}
      onPointerUp={() => (last.current = null)}
      onPointerCancel={() => (last.current = null)}
    >
      <span className="tf-pad-ring" aria-hidden="true" />
      <span className="tf-pad-word">Circle</span>
    </div>
  );
}

function Station({ st, act }) {
  const c = st.controls;
  if (st.result)
    return (
      <div className="tf-card tf-station tf-result" role="status">
        <p className="tf-kicker">{st.dish}</p>
        <strong className="tf-score">{st.result.total}</strong>
        <p className="tf-line">{st.result.notes.join(' · ') || 'Done'}</p>
      </div>
    );
  return (
    <div className="tf-card tf-station" aria-label={`${st.dish} at ${st.name}`}>
      <header className="tf-station-top">
        <div>
          <p className="tf-kicker">
            {st.name} · for {st.guest}
          </p>
          <h2 className="tf-title">
            {st.dish} <span lang="te">{st.te}</span>
          </h2>
          {st.note && <p className="tf-note">{st.note}</p>}
          {st.sides.length > 0 && <p className="tf-line">Sides: {st.sides.join(', ')}</p>}
        </div>
        <button type="button" className="tf-icon" aria-label="Step away from the station" onClick={() => act('leave')}>
          <RiCloseLine aria-hidden="true" />
        </button>
      </header>
      <ol className="tf-steps" aria-label="Steps">
        {st.steps.map((s) => (
          <li key={s} data-on={s === st.step || undefined} data-done={st.steps.indexOf(s) < st.steps.indexOf(st.step) || st.step === 'done' || undefined}>
            {s.replace(/^side:/, '').replace(/_/g, ' ')}
          </li>
        ))}
      </ol>
      <p className="tf-do">{c.label}</p>
      {c.hint && <p className="tf-line">{c.hint}</p>}
      {(c.type === 'hold' || c.type === 'wait' || c.target) && <Meter value={c.value} target={c.target} label={c.label} />}
      <div className="tf-controls">
        {c.type === 'hold' && (
          <button
            type="button"
            className="tf-btn tf-hold"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              act('hold-start');
            }}
            onPointerUp={() => act('hold-end')}
            onPointerCancel={() => act('hold-end')}
            onContextMenu={(e) => e.preventDefault()}
          >
            Hold <kbd>Space</kbd>
          </button>
        )}
        {c.type === 'circle' && <CirclePad onTurn={(d) => act('circle', d)} />}
        {(c.type === 'tap' || c.type === 'choose') &&
          c.options?.map((o, i) => (
            <button key={o.id} type="button" className="tf-btn tf-option" aria-pressed={c.picked?.includes(o.id) || undefined} onClick={() => act('tap', o.id)}>
              {i < 9 && <kbd>{i + 1}</kbd>} {o.label}
            </button>
          ))}
        {c.next && (
          <button type="button" className="tf-btn tf-next" onClick={() => act('next')}>
            {c.next} <kbd>Enter</kbd>
          </button>
        )}
      </div>
    </div>
  );
}

function Tickets({ tickets }) {
  if (!tickets.length) return null;
  return (
    <ul className="tf-rail" aria-label="Orders on the rail">
      {tickets.map((t) => (
        <li key={t.n} className="tf-ticket" data-ready={t.ready || undefined} data-cross={t.wait > 0.75 || undefined}>
          <header>
            <span>
              #{t.n} {t.name} {t.vip && <RiVipCrownLine aria-label="the King" />}
            </span>
            {t.ready ? <RiCheckLine aria-label="Out to the table" /> : <RiTimeLine aria-hidden="true" />}
          </header>
          <span className="tf-patience" aria-label="Patience left">
            <span style={{ width: `${(1 - t.wait) * 100}%` }} />
          </span>
          {t.items.map((i, k) => (
            <p key={k} className="tf-ticket-item" data-cooked={i.cook != null || undefined} data-plated={i.plate != null || i.drink || undefined}>
              <span>{i.dish}</span>
              <small>
                {i.cook == null ? `at the ${i.station}` : i.drink || i.plate != null ? 'ready' : 'to plate'}
                {i.note ? ` · ${i.note}` : ''}
              </small>
            </p>
          ))}
        </li>
      ))}
    </ul>
  );
}

function MenuCard({ act }) {
  const [items, setItems] = useState([]);
  const [drink, setDrink] = useState(null);
  const total = items.reduce((a, id) => a + DISHES[id].price, 0) + (drink ? DISHES[drink].price : 0);
  const add = (d) => {
    if (d.kind === 'drink') setDrink((x) => (x === d.id ? null : d.id));
    else setItems((l) => (l.includes(d.id) ? l.filter((x) => x !== d.id) : l.length < MAX_ITEMS ? [...l, d.id] : l));
  };
  return (
    <div className="tf-card tf-menu" role="dialog" aria-labelledby="tf-menu-title">
      <header className="tf-station-top">
        <div>
          <p className="tf-kicker" lang="te">
            {nameOf('houseTe')} టిఫిన్ హౌస్
          </p>
          <h2 id="tf-menu-title" className="tf-title">
            Menu
          </h2>
          <p className="tf-line">Up to three dishes and a drink.</p>
        </div>
        <button type="button" className="tf-icon" aria-label="Get up from the table" onClick={() => act('stand')}>
          <RiCloseLine aria-hidden="true" />
        </button>
      </header>
      <div className="tf-menu-list">
        {GROUPS.map((g) => (
          <section key={g.id}>
            <h3>
              {g.name} <span lang="te">{g.te}</span>
            </h3>
            {MENU.filter((d) => d.kind === g.id).map((d) => (
              <button key={d.id} type="button" className="tf-dish" aria-pressed={items.includes(d.id) || drink === d.id || undefined} onClick={() => add(d)}>
                <span>
                  {d.name} <small lang="te">{d.te}</small>
                </span>
                <b>{rupees(d.price)}</b>
              </button>
            ))}
          </section>
        ))}
      </div>
      <button type="button" className="tf-btn tf-next" disabled={!items.length && !drink} onClick={() => act('order', { items, drink })}>
        Order {total ? rupees(total) : ''}
      </button>
    </div>
  );
}

function Guest({ g, act }) {
  const lines = g.order ? [...g.order.items.map((i) => i.dish), ...(g.order.drink ? [g.order.drink] : [])] : [];
  if (g.phase === 'menu') return <MenuCard act={act} />;
  if (g.phase === 'bill')
    return (
      <div className="tf-card tf-bill" role="dialog" aria-labelledby="tf-bill-title">
        <h2 id="tf-bill-title" className="tf-title">
          The bill
        </h2>
        <ul>
          {lines.map((id, i) => (
            <li key={i}>
              <span>{DISHES[id].name}</span>
              <b>{rupees(DISHES[id].price)}</b>
            </li>
          ))}
          <li className="tf-total">
            <span>Total</span>
            <b>{rupees(g.bill)}</b>
          </li>
        </ul>
        <p className="tf-line">A tip for the server?</p>
        <div className="tf-controls">
          {[0, 10, 20, Math.round(g.bill * 0.1)].map((tip, i) => (
            <button key={i} type="button" className="tf-btn tf-option" onClick={() => act('pay', tip)}>
              {tip ? `Pay ${rupees(g.bill + tip)} (${rupees(tip)} tip)` : `Pay ${rupees(g.bill)}`}
            </button>
          ))}
        </div>
      </div>
    );
  const say =
    g.phase === 'ordered'
      ? 'The server is coming for your order'
      : g.phase === 'cooking'
        ? 'The cooks are making it. Listen to the tawa'
        : g.phase === 'coming'
          ? 'Here it comes'
          : g.phase === 'eating'
            ? 'Click on anything on the table for a bite'
            : g.phase === 'full'
              ? 'All gone. The bill is on its way'
              : 'Thank you. Come again';
  return (
    <div className="tf-card tf-guest" role="status">
      <p className="tf-kicker">{lines.map((id) => DISHES[id].name).join(' · ')}</p>
      <p className="tf-do">{say}</p>
      <div className="tf-controls">
        {g.phase === 'eating' && (
          <button type="button" className="tf-btn tf-next" onClick={() => act('bite')}>
            Take a bite <kbd>F</kbd>
          </button>
        )}
        {g.phase === 'paid' && (
          <button type="button" className="tf-btn tf-option" onClick={() => act('again')}>
            Order more
          </button>
        )}
        <button type="button" className="tf-btn tf-option" onClick={() => act('stand')}>
          Get up <kbd>Esc</kbd>
        </button>
      </div>
    </div>
  );
}

function Summary({ s, act }) {
  return (
    <div className="tf-card tf-summary" role="dialog" aria-labelledby="tf-sum-title">
      <p className="tf-kicker">Day {s.day} done</p>
      <h2 id="tf-sum-title" className="tf-grade" data-grade={s.grade}>
        {s.grade}
      </h2>
      <p className="tf-line">
        {stars(Math.round(s.stars * 2) / 2) || 'No stars'} · {s.served} served{s.walked ? `, ${s.walked} walked out` : ''} · {rupees(s.tips)} in tips · {s.points} points
      </p>
      <p className="tf-do">
        {s.rankUp ? 'Promoted to ' : ''}
        {s.rankName}
        {s.next != null ? ` · ${s.next - s.total} points to ${RANKS[s.rank + 1].name}` : ' · the top of the house'}
      </p>
      {(s.unlocked.dishes.length > 0 || s.unlocked.decor.length > 0) && <p className="tf-line">New: {[...s.unlocked.dishes, ...s.unlocked.decor.map((d) => d.replace(/_/g, ' '))].join(', ')}</p>}
      <div className="tf-controls">
        <button type="button" className="tf-btn tf-next" onClick={() => (act('summary'), act('manager'))}>
          Work the next day <RiArrowRightLine aria-hidden="true" />
        </button>
        <button type="button" className="tf-btn tf-option" onClick={() => act('summary')}>
          Done for now
        </button>
      </div>
    </div>
  );
}

export default function TiffinHud({ party }) {
  const [p, setP] = useState(null);
  const last = useRef('');
  const space = useRef(false);
  const latest = useRef(null);
  latest.current = p;
  const act = (id, value) => party?.tiffin?.act(id, value);

  // its view, each frame (only a change is drawn); held Space stirs
  useFrameLoop((ms) => {
    const v = party?.tiffin?.peek() ?? null;
    const c = v?.job?.station?.controls;
    if (space.current && c?.type === 'circle') party.tiffin.act('circle', TURN * 1.2 * (ms / 1000));
    const key = v ? JSON.stringify(v, (k, x) => (k === 'rev' ? undefined : typeof x === 'number' ? Math.round(x * 100) / 100 : x)) : '';
    if (key !== last.current) {
      last.current = key;
      setP(v);
    }
  }, Boolean(party));

  // the keys: F, Space, Enter and the numbers
  useEffect(() => {
    const down = (e) => {
      const v = latest.current;
      if (!v || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const st = v.job?.station;
      const c = st && !st.result ? st.controls : null;
      if (e.code === 'KeyF' && !e.repeat) {
        if (v.mode === 'walk' && v.near) act('near');
        else if (v.guest?.phase === 'eating') act('bite');
        else return;
      } else if (e.code === 'Space' && c) {
        if (!e.repeat) {
          if (c.type === 'hold') act('hold-start');
          space.current = true;
        }
      } else if (e.code === 'Enter' && c?.next) act('next');
      else if (/^Digit[1-9]$/.test(e.code) && c?.options) {
        const o = c.options[Number(e.code.slice(5)) - 1];
        if (!o) return;
        act('tap', o.id);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const up = (e) => {
      if (e.code !== 'Space' || !space.current) return;
      space.current = false;
      const c = latest.current?.job?.station?.controls;
      if (c?.type === 'hold') act('hold-end');
      e.preventDefault();
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  });

  if (!p) return null;
  const j = p.job;
  return (
    <div className="tf-hud hud">
      {p.toast && (
        <p key={p.toast} className="tf-toast" role="status" aria-live="polite">
          {p.toast}
        </p>
      )}

      {j && !j.summary && (
        <div className="tf-card tf-day" aria-label="The day">
          <p className="tf-kicker">
            Day {j.day} · {j.rank.name} <span lang="te">{j.rank.te}</span>
          </p>
          <p className="tf-line">
            {j.line.length ? `${j.line.length} at the window` : 'Nobody at the window'} · {j.left} still to come · {j.points} points · {rupees(j.tips)} tips
          </p>
          <button type="button" className="tf-btn tf-small" onClick={() => act('quit')}>
            Hang up the apron
          </button>
        </div>
      )}
      {j?.tickets && <Tickets tickets={j.tickets} />}

      {p.mode === 'walk' && p.near && (
        <button type="button" className="tf-prompt" onClick={() => act('near')}>
          <kbd>F</kbd> {p.near.id === 'manager' && !j ? (p.save.day > 1 ? `Work day ${p.save.day} in the kitchen` : 'Ask the manager for a job') : p.near.label}
        </button>
      )}
      {p.mode === 'walk' && !p.near && !j && <p className="tf-hint">{p.save.points ? `${p.save.rankName} · ${p.save.points} points` : ''}</p>}

      {p.mode === 'seat' && p.guest && <Guest g={p.guest} act={act} />}
      {p.mode === 'station' && j?.station && <Station st={j.station} act={act} />}
      {j?.summary && <Summary s={j.summary} act={act} />}
      {p.mode === 'walk' && !j && p.near?.id?.startsWith('seat:') && (
        <p className="tf-hint">
          <RiRestaurantLine aria-hidden="true" /> Sit down and the server takes your order.
        </p>
      )}
    </div>
  );
}
