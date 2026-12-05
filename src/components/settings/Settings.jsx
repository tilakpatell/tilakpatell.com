import { useEffect, useRef, useState } from 'react';
import { CloseButton } from '../ui';
import SettingsContent from './SettingsContent';
import { SECTIONS, sectionAt } from './sections.js';
import { InSheet } from './sheet.js';

// The gear's sheet: the one settings panel (SettingsContent) with a list of
// its sections beside it. The list is a column on a desktop and a row of
// chips on a phone; a press scrolls the body to that section, and the list
// marks the section the body is at.

// the focusable things in the sheet, for keeping Tab inside it
const focusables = (el) => [...el.querySelectorAll('button, a[href], input, summary, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);

const heading = (body, id) => body?.querySelector(`#settings-${id}`) ?? null;

export default function Settings({ onClose, at = null }) {
  const sheet = useRef(null);
  const rail = useRef(null);
  const [here, setHere] = useState(() => (SECTIONS.some((s) => s.id === at) ? at : SECTIONS[0].id));
  // a section asked for (opened at it, or picked from the list) stays marked
  // until the visitor scrolls away themselves: a late section may never
  // reach the top before the body bottoms out
  const held = useRef(SECTIONS.some((s) => s.id === at) ? at : null);

  // focus in, kept in, and given back on the way out; Escape closes
  useEffect(() => {
    const back = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'Tab' && sheet.current) {
        const all = focusables(sheet.current);
        if (!all.length) return;
        const [first, last] = [all[0], all.at(-1)];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (!sheet.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey, true);
      html.style.overflow = overflow;
      if (back instanceof HTMLElement) back.focus({ preventScroll: true });
    };
  }, [onClose]);

  // the list marks where the body is (once a frame at most)
  useEffect(() => {
    const body = sheet.current?.querySelector('.settings-body');
    if (!body) return undefined;
    let frame = 0;
    const read = () => {
      frame = 0;
      if (held.current) return;
      const zero = body.getBoundingClientRect().top - body.scrollTop;
      const tops = SECTIONS.map((s) => [s.id, heading(body, s.id)]).filter(([, el]) => el).map(([id, el]) => [id, el.getBoundingClientRect().top - zero]);
      const next = sectionAt(tops, { top: body.scrollTop, height: body.clientHeight, full: body.scrollHeight });
      if (next) setHere(next);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    // (a key lets go only if it scrolls: Tab into the section's controls doesn't)
    const letGo = (e) => {
      if (e.type === 'keydown' && !['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) return;
      held.current = null;
    };
    body.addEventListener('scroll', onScroll, { passive: true });
    for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) body.addEventListener(type, letGo, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      body.removeEventListener('scroll', onScroll);
      for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) body.removeEventListener(type, letGo);
    };
  }, []);

  // (a phone's row of chips keeps the marked one in sight)
  useEffect(() => {
    const row = rail.current;
    const chip = row?.querySelector('[aria-current="true"]');
    if (!chip || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2 });
  }, [here]);

  const go = (id) => {
    const head = heading(sheet.current, id);
    if (!head) return;
    held.current = id;
    setHere(id);
    head.scrollIntoView({ block: 'start' });
    // (into the section, so the next Tab is its first control)
    head.focus({ preventScroll: true });
  };

  return (
    <div className="settings-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={sheet} className="settings-sheet card dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header className="settings-head">
          <h2 id="settings-title" className="dialog-title">
            Settings
          </h2>
          <CloseButton label="Close settings" onClick={onClose} />
        </header>

        <div className="settings-main">
          <nav ref={rail} className="settings-rail" aria-label="Settings sections">
            {SECTIONS.map((s) => (
              <button key={s.id} type="button" className={`chip settings-jump${here === s.id ? ' chip-accent' : ''}`} data-to={s.id} aria-current={here === s.id ? 'true' : undefined} onClick={() => go(s.id)}>
                {s.label}
              </button>
            ))}
          </nav>
          <InSheet.Provider value>
            <SettingsContent onNavigate={onClose} at={at} />
          </InSheet.Provider>
        </div>
      </div>
    </div>
  );
}
