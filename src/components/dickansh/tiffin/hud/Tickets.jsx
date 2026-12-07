import { useEffect, useRef, useState } from 'react';
import { RiArrowUpLine, RiCloseLine, RiCheckLine, RiEmotionHappyLine, RiEmotionLaughLine, RiEmotionNormalLine, RiEmotionUnhappyLine, RiStarFill, RiVipCrownFill } from 'react-icons/ri';
import { TOPPINGS } from '../menu';
import { SIDE_SPECS } from '../sides';
import { INGREDIENTS } from '../stations/stove';
import { mood, work } from '../cues';
import FoodIcon from './foodicons';
import { StationIcon } from './icons';
import Thumb from './Thumb';

// The tickets, kept as Papa's games keep them: every order a small slip on
// the line across the top (its number, the guest, the dishes as pictures,
// their patience); one dragged down off it to be the main ticket, read in
// full on the right (what's cooked from); at the plating table, a ticket
// dragged into its slot to plate it; and, as a ticket goes out, a slip of
// what was on it and how each dish did.
//
// <Line j act at /> — the line and the main ticket; `at`: 'plating' when
//   you're at the plating table with its slot empty (a ticket's click
//   plates it there, else it's made the main one).
// <PlateSlot j act /> — the plating table's slot, for the foot, while it's
//   empty (a ticket in it, its plating is ./Station.jsx's).
// <Slip slip pic /> — what went out.
// Drops: a ticket let go over [data-drop='main'] is the main one, over
// [data-drop='slot'] it's plated, and the main one let go over
// [data-drop='line'] goes back up.

const FACES = {
  happy: RiEmotionLaughLine,
  fine: RiEmotionHappyLine,
  cross: RiEmotionNormalLine,
  leaving: RiEmotionUnhappyLine,
};
const BARS = 5;
const zoneAt = (x, y) => (typeof document === 'undefined' ? null : (document.elementsFromPoint?.(x, y) ?? []).find((el) => el.dataset?.drop)?.dataset.drop ?? null);

// a ticket picked up by the pointer: a click if it hardly moved, else a drop where it's let go
function useDrag(onDrop) {
  const [drag, setDrag] = useState(null); // { n, x, y, over }
  const off = useRef(null);
  useEffect(() => () => off.current?.(), []);
  const start = (e, n) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let moved = false;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
      moved = true;
      setDrag({ n, x: ev.clientX, y: ev.clientY, over: zoneAt(ev.clientX, ev.clientY) });
    };
    const done = (ev, cancelled) => {
      off.current?.();
      setDrag(null);
      if (!cancelled) onDrop(moved ? zoneAt(ev.clientX, ev.clientY) : 'click', n);
    };
    const up = (ev) => done(ev, false);
    const cancel = (ev) => done(ev, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    off.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      off.current = null;
    };
  };
  return [drag, start];
}

// a dish on the main ticket: its picture, a mark for where it is (to cook,
// cooking, at the pass, done), and under it what goes with it, each kind
// in its own row, named and ruled off: what goes on top, what goes in the
// pot (in order), what goes on the side
function Item({ i, pic }) {
  const w = work(i);
  const extras = i.wants.length ? i.wants.map((t) => TOPPINGS[t]).filter(Boolean) : [];
  const recipe = i.recipe.filter((r) => INGREDIENTS[r]).map((r) => ({ ...INGREDIENTS[r], id: r }));
  const sides = (i.sideIds ?? []).map((s, k) => ({ id: s, name: i.sides[k], c: SIDE_SPECS[s]?.c })).filter((s) => s.c);
  const where = w.done ? 'ready' : i.at === 'cooking' ? `cooking at the ${i.station}` : i.at === 'pass' ? 'at the pass, to plate' : `to cook at the ${w.at}`;
  return (
    <li className="tf-item" data-open={i.open || undefined} data-done={w.done || undefined} data-at={i.at || undefined}>
      <Thumb id={i.id} pic={pic} size={52} />
      <span className="tf-item-at" aria-label={where} title={where}>
        {w.done ? <RiCheckLine aria-hidden="true" /> : <StationIcon kind={i.at === 'pass' ? 'plating' : i.station} />}
      </span>
      {(extras.length > 0 || recipe.length > 0 || sides.length > 0 || i.note) && (
        <span className="tf-item-wants">
          {extras.length > 0 && (
            <span className="tf-want" data-g="top" role="group" aria-label="Toppings">
              <small>On top</small>
              {extras.map((t) => (
                <FoodIcon key={t.id} id={t.id} size={22} colour={t.colour} title={t.name} />
              ))}
            </span>
          )}
          {recipe.length > 0 && (
            <span className="tf-want" data-g="pot" role="group" aria-label="In the pot, in order">
              <small>In the pot</small>
              {recipe.map((r, k) => (
                <FoodIcon key={k} id={r.id} size={22} colour={r.colour} title={`${k + 1}. ${r.name}`} />
              ))}
            </span>
          )}
          {sides.length > 0 && (
            <span className="tf-want" data-g="side" role="group" aria-label="On the side">
              <small>On the side</small>
              {sides.map((d, k) => (
                <FoodIcon key={`s${k}`} id={d.id} size={22} title={d.name} />
              ))}
            </span>
          )}
          {i.note && <em>{i.note}</em>}
        </span>
      )}
    </li>
  );
}

function Mood({ t }) {
  const m = mood(t.wait);
  const Face = FACES[m];
  const left = Math.ceil((1 - t.wait) * BARS);
  return (
    <span className="tf-mood" aria-label={`${t.name}, ${m}`}>
      <span className="tf-face">
        <Face aria-hidden="true" />
      </span>
      <span className="tf-bars" aria-hidden="true">
        {Array.from({ length: BARS }, (_, k) => (
          <i key={k} data-on={k < left || undefined} />
        ))}
      </span>
    </span>
  );
}

const num = (n) => String(n).padStart(2, '0');
// (every dish at the pass, waiting to be plated)
const toPlate = (t) => !t.ready && t.items.some((i) => !i.drink && i.plate == null) && t.items.every((i) => i.cook != null);

// a slip on the line: small, to be picked up
function Chip({ t, k, pic, start, pick, dragging }) {
  return (
    <li className="tf-chip" data-mood={mood(t.wait)} data-main={t.main || undefined} data-ready={t.ready || undefined} data-plate={toPlate(t) || undefined} data-lifted={dragging || undefined}>
      <button type="button" className="tf-chip-btn" aria-label={`Ticket ${t.n}, ${t.name}: ${t.items.map((i) => i.dish).join(', ')}${t.main ? ' (the main ticket)' : ''}${k < 9 ? `. Key ${k + 1}` : ''}`} onPointerDown={(e) => start(e, t.n)} onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          e.stopPropagation();
          pick(t.n);
        }}
      >
        <span className="tf-chip-top">
          <b>{num(t.n)}</b>
          <span className="tf-chip-name">
            {t.name}
            {t.vip && <RiVipCrownFill aria-label="the King" />}
          </span>
          {k < 9 && <kbd aria-hidden="true">{k + 1}</kbd>}
        </span>
        <span className="tf-chip-dishes" aria-hidden="true">
          {t.items.map((i, x) => (
            <span key={x} className="tf-chip-dish" data-at={i.at || undefined} data-done={(i.drink ? i.cook != null : i.plate != null) || undefined}>
              <Thumb id={i.id} pic={pic} size={30} />
            </span>
          ))}
        </span>
        <Mood t={t} />
        {t.ready && (
          <span className="tf-ticket-up">
            <RiCheckLine aria-hidden="true" /> Up
          </span>
        )}
      </button>
    </li>
  );
}

// the main ticket, in full
function Ticket({ t, pic, act }) {
  const m = mood(t.wait);
  return (
    <article className="tf-ticket" data-ready={t.ready || undefined} data-open={t.open || undefined} data-mood={m} aria-label={`The main ticket: ${num(t.n)}, ${t.name}`}>
      <header>
        <b className="tf-ticket-n">{num(t.n)}</b>
        <span className="tf-ticket-name">
          {t.name}
          {t.vip && <RiVipCrownFill aria-label="the King" />}
        </span>
        <button type="button" className="tf-icon tf-ticket-back" aria-label="Back up on the line" title="Back up on the line" onClick={() => act('main', null)}>
          <RiArrowUpLine aria-hidden="true" />
        </button>
      </header>
      <ul>
        {t.items.map((i, k) => (
          <Item key={k} i={i} pic={pic} />
        ))}
      </ul>
      <footer>
        <Mood t={t} />
      </footer>
    </article>
  );
}

export function Line({ j, act, pic, at = null }) {
  const drop = (where, n) => {
    if (where === 'slot' || (where === 'click' && at === 'plating')) act('plate', n);
    else if (where === 'main' || where === 'click') act('main', n);
    else if (where === 'line' && n === j.main) act('main', null);
  };
  const [drag, start] = useDrag(drop);
  const main = j.tickets.find((t) => t.main) ?? null;
  const lifted = drag && j.tickets.find((t) => t.n === drag.n);
  return (
    <>
      <ol className="tf-line" data-drop="line" aria-label="The orders on the line: drag one down to cook from it" data-over={drag?.over === 'line' || undefined}>
        {j.tickets.map((t, k) => (
          <Chip key={t.n} t={t} k={k} pic={pic} start={start} pick={(n) => drop('click', n)} dragging={drag?.n === t.n} />
        ))}
        {j.tickets.length === 0 && <li className="tf-line-empty">No orders yet</li>}
      </ol>
      <div className="tf-main" data-drop="main" data-over={drag?.over === 'main' || undefined} data-empty={!main || undefined}>
        {main ? (
          <div onPointerDown={(e) => !e.target.closest('button') && start(e, main.n)}>
            <Ticket t={main} pic={pic} act={act} />
          </div>
        ) : (
          j.tickets.some((t) => !t.ready) && <p className="tf-main-empty">Drag a ticket here to cook from it</p>
        )}
      </div>
      {lifted && (
        <div className="tf-chip tf-chip-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <span className="tf-chip-btn">
            <span className="tf-chip-top">
              <b>{num(lifted.n)}</b>
              <span className="tf-chip-name">{lifted.name}</span>
            </span>
            <span className="tf-chip-dishes">
              {lifted.items.map((i, x) => (
                <Thumb key={x} id={i.id} pic={pic} size={30} />
              ))}
            </span>
          </span>
        </div>
      )}
    </>
  );
}

// the plating table's ticket slot: empty (a ticket to drag in), or the ticket being plated
export function PlateSlot({ j, act }) {
  const ready = j.tickets.filter(toPlate);
  return (
    <div className="tf-card tf-station" aria-label="The plating table">
      <div className="tf-slot-zone" data-drop="slot">
        <p className="tf-now">Ticket slot</p>
        <p className="tf-slot-hint">{ready.length ? `Drag ticket ${ready.map((x) => num(x.n)).join(' or ')} here to plate it` : 'Nothing at the pass yet'}</p>
      </div>
      <button type="button" className="tf-icon tf-close" aria-label="Step away from the plating table (Esc)" onClick={() => act('leave')}>
        <RiCloseLine aria-hidden="true" />
      </button>
    </div>
  );
}

// what went out: the ticket, and each dish with its stars
export function Slip({ slip, pic }) {
  if (!slip) return null;
  return (
    <aside className="tf-card tf-slip" role="status" aria-live="polite" aria-label={`Ticket ${slip.n} out to ${slip.name}`}>
      <p className="tf-slip-head">
        <b>{num(slip.n)}</b> out to {slip.name}
      </p>
      <ul>
        {slip.items.map((i, k) => {
          const stars = Math.max(0, Math.min(5, Math.round((i.score ?? 0) / 20)));
          return (
            <li key={k}>
              <Thumb id={i.id} pic={pic} size={36} />
              <span className="tf-slip-dish">{i.dish}</span>
              <span className="tf-slip-stars" aria-label={`${stars} of 5 stars`}>
                {Array.from({ length: 5 }, (_, s) => (
                  <RiStarFill key={s} aria-hidden="true" data-on={s < stars || undefined} />
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
