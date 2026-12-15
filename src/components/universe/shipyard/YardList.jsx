import { useEffect, useId, useRef } from 'react';
import { RiArrowLeftSLine, RiArrowRightSLine, RiCheckLine, RiLock2Line } from 'react-icons/ri';
import { RAIL_LABEL } from './rail';
import { pillOf } from '../shop';
import { GROUPS, idsIn, rowsFor, statusOf } from './yardRows';
import { priced } from '../../../lib/money';

// The shipyard's list, a game garage's: one column over the showroom's left.
// Its front door is the paint, saying what's on now, and the rest (the
// record, the crew's wardrobe); the paint is its jobs, a row each: a swatch,
// the name, and on the right what it is to you (worn, staged, owned, its
// price, or locked). Pointing at a row (the mouse, or the arrow keys)
// previews it on the ship (`onLook`); a press stages it (a locked one says
// why). Up and down go along the rows, Enter or right opens and stages, left
// or Backspace goes back. `slot` null is the front door. A ship flies as it
// came from its yard: the paint is all the hangar changes.
// The rows and what each says are yardRows.js's (tested).

const SWATCH_STOCK = 'linear-gradient(135deg, #e2ded5 50%, #8a8f99 50%)';
const swatch = (p) => (p.hull ? `linear-gradient(135deg, ${p.hull} 50%, ${p.trim} 50%)` : SWATCH_STOCK);
const cr = (n) => priced(n); // (in the ship's money: lib/money.js)

export default function YardList({ slot, onSlot, draft, live, unlocked, economy, onStage, onLook, onSay, changed = new Set(), wallet = null, onRecord, crew = null, onCrew = null }) {
  const id = useId();
  const list = useRef(null);
  const back = useRef(null); // (the category left, so the front door's focus goes back to its row)
  // the first row (or the category come back from) takes the focus as the page changes, if the focus was in the list
  useEffect(() => {
    const el = list.current;
    if (!el || !el.contains(document.activeElement)) return;
    const to = (back.current && el.querySelector(`[data-slot="${back.current}"]`)) || el.querySelector('.yl-row');
    to?.focus({ preventScroll: true });
  }, [slot]);

  const open = (s) => {
    onSay(null);
    onLook(null);
    back.current = slot ?? back.current;
    onSlot(s);
  };
  const home = () => {
    back.current = slot;
    onLook(null);
    onSlot(null);
  };
  // up and down along the rows, right or Enter into them, left or Backspace back (a game menu's keys)
  const onKeyDown = (e) => {
    if (e.target instanceof HTMLInputElement) return;
    const rows = [...(list.current?.querySelectorAll('.yl-row:not([disabled])') ?? [])];
    const at = rows.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = rows[at < 0 ? 0 : (at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length];
      next?.focus();
      next?.scrollIntoView?.({ block: 'nearest' });
    } else if (e.key === 'ArrowRight' && document.activeElement?.dataset.slot) {
      e.preventDefault();
      document.activeElement.click();
    } else if ((e.key === 'ArrowLeft' || e.key === 'Backspace') && slot) {
      e.preventDefault();
      home();
    }
  };

  const headTitle = slot ? RAIL_LABEL[slot] : 'Shipyard';
  return (
    <nav className="yl" aria-label="The shipyard" onKeyDown={onKeyDown}>
      <header className="yl-head">
        {slot ? (
          <button type="button" className="yl-back" onClick={home} aria-label="Back to the shipyard">
            <RiArrowLeftSLine aria-hidden="true" />
          </button>
        ) : null}
        <h3 className="yl-title" id={`${id}-title`}>
          {headTitle}
        </h3>
        {wallet && <b className="yl-credits">{cr(wallet.credits)}</b>}
      </header>
      <div ref={list} className="yl-body" role="list" aria-labelledby={`${id}-title`}>
        {!slot && <FrontDoor draft={draft} live={live} unlocked={unlocked} changed={changed} onOpen={open} onRecord={onRecord} crew={crew} onCrew={onCrew} />}
        {slot && <Category slot={slot} draft={draft} live={live} unlocked={unlocked} economy={economy} onStage={onStage} onLook={onLook} onSay={onSay} />}
      </div>
      <footer className="yl-keys" aria-hidden="true">
        <span>
          <kbd className="hud-cap">↑</kbd>
          <kbd className="hud-cap">↓</kbd> choose
        </span>
        <span>
          <kbd className="hud-cap">Enter</kbd> {slot ? 'paint' : 'open'}
        </span>
        {slot && (
          <span>
            <kbd className="hud-cap">←</kbd> back
          </span>
        )}
        <span>drag the ship to turn it</span>
      </footer>
    </nav>
  );
}

// the categories, and what's on each now
function FrontDoor({ draft, live, unlocked, changed, onOpen, onRecord, crew, onCrew }) {
  return (
    <>
      {GROUPS.map(([group, slots]) => (
        <div key={group} className="yl-group" role="group" aria-label={group}>
          <p className="yl-group-name">{group}</p>
          {slots.map((s) => {
            const { staged } = idsIn(s, draft, live);
            const row = rowsFor(s, unlocked).find((r) => r.id === staged);
            return (
              <div key={s} role="listitem">
                <button type="button" className="yl-row yl-cat" data-slot={s} data-changed={changed.has(s) || undefined} onClick={() => onOpen(s)}>
                  <span className="yl-name">{RAIL_LABEL[s]}</span>
                  <span className="yl-now">
                    {changed.has(s) && <i className="yl-dot" aria-label="changed" />}
                    {row?.name ?? 'Factory'}
                  </span>
                  <RiArrowRightSLine className="yl-chev" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      ))}
      <div className="yl-group" role="group" aria-label="More">
        <p className="yl-group-name">More</p>
        <div role="listitem">
          <button type="button" className="yl-row yl-cat" onClick={onRecord}>
            <span className="yl-name">Flight record</span>
            <span className="yl-now">Where the credits went</span>
          </button>
        </div>
        {onCrew && crew && (
          <div role="listitem">
            <button type="button" className="yl-row yl-cat" onClick={onCrew} aria-haspopup="dialog">
              <span className="yl-name">Dress {crew}</span>
              <span className="yl-now">The wardrobe</span>
            </button>
          </div>
        )}
      </div>
    </>
  );
}

// one category's items, a row each
function Category({ slot, draft, live, unlocked, economy, onStage, onLook, onSay }) {
  const ids = idsIn(slot, draft, live);
  const rows = rowsFor(slot, unlocked, economy);
  const press = (r) => {
    if (!r.open) return onSay(`Locked. ${r.hint}.`);
    const pill = pillOf(economy, r.item);
    if (pill?.kind === 'locked') return onSay(`Locked. ${pill.text}.`);
    onSay(null);
    onStage(slot, r.id);
    return undefined;
  };
  const look = (r, pill) => onLook({ slot, id: r.id, name: r.name, blurb: r.blurb, locked: !r.open || pill?.kind === 'locked', why: !r.open ? r.hint : pill?.kind === 'locked' ? pill.text : null, price: r.item?.price ?? 0 });
  return (
    <>
      {rows.map((r) => {
        const pill = pillOf(economy, r.item);
        const st = statusOf(r, pill, ids);
        return (
          <div key={r.id} role="listitem">
            <button
              type="button"
              className="yl-row"
              aria-pressed={ids.staged === r.id}
              aria-disabled={st.kind === 'locked' || undefined}
              data-flown={ids.flown === r.id || undefined}
              onClick={() => press(r)}
              onPointerEnter={() => look(r, pill)}
              onPointerLeave={() => onLook(null)}
              onFocus={() => look(r, pill)}
              onBlur={() => onLook(null)}
            >
              <span className="yl-swatch" style={{ background: swatch(r.paint) }} aria-hidden="true" />
              <span className="yl-name">{r.name}</span>
              <span className="yl-status" data-kind={st.kind}>
                {st.kind === 'locked' && <RiLock2Line aria-hidden="true" />}
                {st.kind === 'fitted' && <RiCheckLine aria-hidden="true" />}
                {st.text}
              </span>
            </button>
          </div>
        );
      })}
    </>
  );
}
