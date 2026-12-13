import { useEffect, useRef, useState } from 'react';
import { useFrameLoop } from '../../../lib/hooks';
import { readPad, typing } from '../../games/pad';
import { newStationPad, stationPad } from './pad';

const MODALS = '[aria-modal="true"], dialog[open], #guide-panel, [data-pad-menu], .world-unfit';
const visible = (el) => el.getClientRects().length > 0;

// The cursor follows canvas coordinates, so the same ray and gestures work on
// a resized canvas as with a physical pointer. The 3D scene owns the drag.
export default function StationPad({ party }) {
  const state = useRef(newStationPad());
  const cursor = useRef(null);
  const selected = useRef(0);
  const [display, setDisplay] = useState(null);
  useEffect(() => {
    const stop = () => {
      if (state.current.held) party?.tiffin?.pointer?.('cancel');
      state.current = { ...state.current, armed: false, before: null, held: false };
    };
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      stop();
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', stop);
    };
  }, [party]);
  useFrameLoop((dt) => {
    const view = party?.tiffin?.peek?.();
    const pad = readPad();
    const canvas = document.querySelector('.dk-canvas canvas');
    const active = Boolean(view?.mode === 'station' && pad && canvas && !document.hidden && (!document.hasFocus || document.hasFocus()) && !typing(document.activeElement) && ![...document.querySelectorAll(MODALS)].some(visible));
    const step = stationPad(state.current, pad, dt, active);
    state.current = step.state;
    const tickets = view?.job?.tickets ?? [];
    selected.current = Math.max(0, Math.min(selected.current, tickets.length - 1));
    for (const [type, x, y] of step.actions) {
      if (type === 'grab') state.current.held = Boolean(party.tiffin.pointer?.(type, x, y));
      else if (type === 'drop' || type === 'cancel') {
        party.tiffin.pointer?.(type, x, y);
        state.current.held = false;
      } else if (type === 'move' || type === 'hover') party.tiffin.pointer?.(type, x, y);
      else if (type === 'previous' && tickets.length) selected.current = (selected.current + tickets.length - 1) % tickets.length;
      else if (type === 'next' && tickets.length) selected.current = (selected.current + 1) % tickets.length;
      else if (type === 'ticket' && tickets[selected.current]) party.tiffin.act(view.job?.station?.plating ? 'plate' : 'main', tickets[selected.current].n);
      else if (type === 'bell' && view.job?.station?.plating) party.tiffin.act('bell');
      else if (type === 'leave') party.tiffin.act('leave');
      else if (type === 'scrap') party.tiffin.act('scrap');
    }
    const ticket = tickets[selected.current]?.n ?? null;
    const label = active ? `${ticket ?? ''}:${Boolean(view.job?.station?.plating)}` : null;
    setDisplay((old) => old === label ? old : label);
    if (active && cursor.current) {
      const box = canvas.getBoundingClientRect();
      cursor.current.style.left = `${box.left + state.current.x * box.width}px`;
      cursor.current.style.top = `${box.top + state.current.y * box.height}px`;
    }
  }, Boolean(party));
  if (display == null) return null;
  const [ticket, plating] = display.split(':');
  return (
    <>
      <span ref={cursor} className="tf-pad-cursor" aria-hidden="true" />
      <p className="tf-pad-help" role="status">
        Stick: aim · A/Cross: hold and move · B/Circle: leave · View/Share: start again<br />
        LB/RB: ticket {ticket || '—'} · X/Square: {plating === 'true' ? 'plate' : 'select'}{plating === 'true' ? ' · Y/Triangle: serve' : ''}
      </p>
    </>
  );
}
