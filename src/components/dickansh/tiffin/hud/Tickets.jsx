import { useEffect, useRef, useState } from 'react';
import { RiArrowUpLine, RiCheckLine, RiEmotionHappyLine, RiEmotionLaughLine, RiEmotionNormalLine, RiEmotionUnhappyLine, RiFireFill, RiGroupLine, RiHeart3Fill, RiSearchEyeLine, RiStarFill, RiVipCrownFill } from 'react-icons/ri';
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
// <Line j act at waiting /> — the line and the main ticket; `at`: 'plating'
//   when you're at the plating table (a ticket's click puts it in the slot,
//   ./Station.jsx's, else it's made the main one); `waiting`: the name of a
//   guest stood at the order window to order, shown first on the line (so a
//   cook at a station knows to go), or null.
// <Slip slip pic /> — what went out.
// Drops: a ticket let go over [data-drop='main'] is the main one, over
// [data-drop='slot'] it's plated, and the main one let go over
// [data-drop='line'] goes back up.
// A regular's ticket has a heart by their name, their usual a heart on its
// picture once the house knows it, and the day's special a star (./Tag);
// the streak at the pass is a flame at the end of the line (../pass.js).

// a dish's mark: a regular's usual (a heart) or the day's special (a star)
export function Tag({ i }) {
  if (i.usual) return <i className="tf-tag" data-tag="usual" title="Their usual" aria-label="their usual"><RiHeart3Fill aria-hidden="true" /></i>;
  if (i.special) return <i className="tf-tag" data-tag="special" title="Today’s special" aria-label="today’s special"><RiStarFill aria-hidden="true" /></i>;
  return null;
}
const Regular = ({ t }) => (t.regular ? <RiHeart3Fill className="tf-regular" aria-label="a regular" /> : t.big ? <RiGroupLine className="tf-regular" aria-label="a big order" /> : t.inspector ? <RiSearchEyeLine className="tf-regular" aria-label="the inspector" /> : null);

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
  const where = i.at === 'tray' ? 'on your tray, to plate' : i.at === 'made' ? 'made, to plate' : `to make at the ${w.at}`;
  return (
    <li className="tf-item" data-open={i.open || undefined} data-done={w.done || undefined} data-at={i.at || undefined}>
      <Thumb id={i.id} pic={pic} size={52} />
      <Tag i={i} />
      <span className="tf-item-at" aria-label={where} title={where}>
        {w.done ? <RiCheckLine aria-hidden="true" /> : <StationIcon kind={i.station} />}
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
// (a ticket whose every dish is made, waiting to be plated)
const toPlate = (t) => !t.ready && t.items.every((i) => i.at);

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
            <Regular t={t} />
          </span>
          {k < 9 && <kbd aria-hidden="true">{k + 1}</kbd>}
        </span>
        <span className="tf-chip-dishes" aria-hidden="true">
          {t.items.map((i, x) => (
            <span key={x} className="tf-chip-dish" data-at={i.at || undefined} data-done={Boolean(i.at) || undefined}>
              <Thumb id={i.id} pic={pic} size={30} />
              <Tag i={i} />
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
          <Regular t={t} />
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

export function Line({ j, act, pic, at = null, waiting = null }) {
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
        {waiting && (
          <li key={`w:${waiting}`} className="tf-waiting" role="status" aria-label={`${waiting} is at the window to order`}>
            <StationIcon kind="window" />
            <b>{waiting}</b>
            <span>at the window</span>
          </li>
        )}
        {j.tickets.map((t, k) => (
          <Chip key={t.n} t={t} k={k} pic={pic} start={start} pick={(n) => drop('click', n)} dragging={drag?.n === t.n} />
        ))}
        {j.tickets.length === 0 && !waiting && <li className="tf-line-empty">No orders yet</li>}
        {j.streak >= 2 && (
          <li key={`s${j.streak}`} className="tf-streak" role="status" aria-label={`${j.streak} in a row at four stars or more`} title="In a row: the tips go up">
            <RiFireFill aria-hidden="true" />
            <b>{j.streak}</b>
          </li>
        )}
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
