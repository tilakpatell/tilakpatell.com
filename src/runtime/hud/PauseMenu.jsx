import { useEffect, useId, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { focusBack, wrapFocus } from '../../lib/focus';
import { prefersReducedMotion } from '../../lib/hooks';
import { PAD_CAPS, onPadInUse, padInUse } from '../../lib/padInUse';
import { createScrollMemory, menuKey, scrollEdges, scrollSpot, stepTab } from './pause.js';

// The pause menu: one place for everything that isn't flying (a world's
// tabs: the ship, the cargo, the map, the settings, help and the site), over
// the world, which the world freezes or not as it likes. While it's shut,
// a faint chip in the top corner says it's there (`chip`); `Escape` is the
// page's to open it with (it backs out of what it has first), and a world's
// own keys open it on a tab (`keys`: { i: 'cargo' }). Open, it's a dialog:
// focus goes in on its tab, Tab stays inside, Escape or Back to flying shuts
// it and gives the focus back; the number keys and, from the tabs, the
// arrows change tab (pause.js's rules). Plain values in, as the kit's parts
// take: `tabs` [{ id, label, mark?, icon? }] (`mark`: a dress's own word for
// the tab, drawn beside it: the RV's element symbol; `icon`: its picture, a
// phone's tab bar draws it over the word), `head` and `foot` (the world's
// lines over and under the body), `dress` (the world's skin, on data-dress),
// and the open tab's body as children.
// The frame is one size for every tab, so nothing moves as the tab changes
// (pause.css); the body is one box, and each tab's scroll is its own: a tab
// starts at its top, and one come back to is where it was left while the
// menu's open (`view`: the tab's own page, where it has pages, kept apart).
// The body's window says when there's more of it past an edge (data-less,
// data-more: the sheet fades that edge). A phone has no Esc and no room for the foot:
// the way back is the cross in the panel's corner there.
//
//   <PauseMenu open tab tabs onTab onOpen onClose dress head foot keys enabled chip label resume ownEscape view>{body}</PauseMenu>
//     onOpen(tab?): open it (on a tab); onClose(): shut it; enabled: its keys are heard (not under a world's own dialog);
//     ownEscape: a selector for what inside it answers Escape itself while it's there (a record over a tab's body)

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

const typingIn = (el) => el instanceof HTMLElement && (el.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'range' && el.type !== 'checkbox'));

export default function PauseMenu({ open = false, tab, tabs, onTab, onOpen, onClose, dress = 'house', head = null, foot = null, keys = {}, enabled = true, chip = true, label = 'Menu', resume = 'Back to flying', ownEscape = null, view = null, className = '', children = null }) {
  const pad = useSyncExternalStore(onPadInUse, padInUse, padInUse); // (a controller flying the ship: its Start, not Esc, on the chip)
  const id = useId();
  const root = useRef(null);
  const body = useRef(null);
  const window_ = useRef(null); // (the body's window, which says there's more past an edge)
  const scrolls = useRef(null);
  scrolls.current ??= createScrollMemory();
  const ids = tabs.map((t) => t.id);
  // (read inside the listener as they are now: it's made once a change of `open`)
  const now = useRef({});
  now.current = { tab, ids, keys, onTab, onOpen, onClose, ownEscape };

  useEffect(() => {
    if (!enabled && !open) return undefined;
    const onKey = (e) => {
      const { tab: at, ids: list, keys: k, onTab: toTab, onOpen: opening, onClose: closing, ownEscape: own } = now.current;
      if (open && e.key === 'Escape' && own && root.current?.querySelector(own)) return; // (it's that one's Escape)
      const other = document.querySelector('[aria-modal="true"]');
      const act = menuKey(e, {
        open,
        tab: at,
        typing: typingIn(e.target),
        otherDialog: Boolean(other && !root.current?.contains(other)),
        onTabs: Boolean(e.target instanceof Element && e.target.closest?.('[role="tab"]') && root.current?.contains(e.target)),
        keys: k,
      });
      if (!act) {
        if (open && e.key === 'Tab' && root.current) {
          const to = wrapFocus([...root.current.querySelectorAll(FOCUSABLE)], document.activeElement, e.shiftKey);
          if (to) {
            e.preventDefault();
            to.focus();
          }
        }
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation(); // (the page's own Escape and keys stand down: this one's the menu's)
      if (act.do === 'close') closing?.();
      else if (act.do === 'open') opening?.(act.tab);
      else {
        const to = act.do === 'tab' ? act.id : act.do === 'index' ? list[act.index] : stepTab(list, at, act.by);
        if (!to) return;
        toTab?.(to);
        root.current?.querySelector(`[data-tab="${to}"]`)?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [enabled, open]);

  // focus in on its tab as it opens, and back where it was after (or the chip)
  useEffect(() => {
    if (!open) return undefined;
    const was = document.activeElement === document.body ? null : document.activeElement;
    root.current?.querySelector('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
    return () => focusBack(was, () => document.querySelector('.hud-pause-chip'));
  }, [open]);

  // the body's scroll: this tab's own (its top the first time, where it was left after), and its edges told as it moves
  // or its height changes (a question opened, a page's pictures in); forgotten as the menu shuts
  const spot = scrollSpot(tabs.find((t) => t.id === tab)?.id ?? tabs[0]?.id, view);
  useLayoutEffect(() => {
    const el = body.current;
    const kept = scrolls.current;
    if (!open || !el) return undefined;
    el.scrollTop = kept.read(spot);
    const tell = () => {
      const { less, more } = scrollEdges({ top: el.scrollTop, height: el.scrollHeight, view: el.clientHeight });
      window_.current?.toggleAttribute('data-less', less);
      window_.current?.toggleAttribute('data-more', more);
    };
    const onScroll = () => {
      kept.save(spot, el.scrollTop);
      tell();
    };
    tell();
    el.addEventListener('scroll', onScroll, { passive: true });
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(tell) : null;
    watch?.observe(el);
    for (const child of el.children) watch?.observe(child);
    return () => {
      el.removeEventListener('scroll', onScroll);
      watch?.disconnect();
    };
  }, [open, spot]);
  useEffect(() => {
    if (!open) scrolls.current.clear();
  }, [open]);
  // a new tab's body fades up in its place (not as the menu opens: the panel rises then, pause.css); nothing moves
  const showing = tabs.find((t) => t.id === tab)?.id ?? tabs[0]?.id;
  const was = useRef(null);
  useLayoutEffect(() => {
    const el = body.current;
    const from = was.current;
    was.current = open ? showing : null;
    if (!open || !el || from === null || from === showing || typeof el.animate !== 'function') return;
    if (prefersReducedMotion()) return;
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
  }, [open, showing]);

  if (!open) {
    if (!chip) return null;
    return (
      <button type="button" className={`hud-pause-chip ${className}`.trim()} data-dress={dress} onClick={() => onOpen?.()} aria-haspopup="dialog" aria-keyshortcuts="Escape">
        <kbd className="hud-cap hud-pause-chip-key" aria-hidden="true">{pad ? PAD_CAPS.menu : 'Esc'}</kbd>
        {/* (a touch screen has no Esc: three lines instead) */}
        <svg className="hud-pause-chip-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span>{label}</span>
      </button>
    );
  }
  const shown = tabs.find((t) => t.id === tab) ?? tabs[0];
  return (
    <div ref={root} className={`hud-pause ${className}`.trim()} data-dress={dress} role="dialog" aria-modal="true" aria-label={label} onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="hud-pause-tabs" role="tablist" aria-label={label} style={{ '--n': tabs.length }}>
        {tabs.map((t, i) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${id}-tab-${t.id}`}
            data-tab={t.id}
            aria-label={t.label}
            aria-selected={t.id === shown.id}
            aria-controls={`${id}-panel`}
            tabIndex={t.id === shown.id ? 0 : -1}
            className="hud-pause-tab"
            style={{ '--i': i }}
            onClick={() => onTab?.(t.id)}
          >
            <span className="hud-pause-tab-n" aria-hidden="true">
              {i + 1}
            </span>
            {t.icon && (
              <span className="hud-pause-tab-icon" aria-hidden="true">
                {t.icon}
              </span>
            )}
            {t.mark && (
              <span className="hud-pause-tab-mark" aria-hidden="true">
                {t.mark}
              </span>
            )}
            <span className="hud-pause-tab-word">{t.label}</span>
          </button>
        ))}
      </div>
      <div className="hud-pause-panel">
        {head && <div className="hud-pause-head">{head}</div>}
        {/* (a phone's way back: no Esc there, and the foot's put away) */}
        <button type="button" className="hud-pause-close" onClick={() => onClose?.()} aria-label={resume}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        {/* (the body's window: the fades at its edges are drawn over it here, never a mask on the body, which would
            cut a tab's blended picture off from the panel it blends with) */}
        <div ref={window_} className="hud-pause-view">
          <div ref={body} className="hud-pause-body" role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${shown.id}`} data-tab={shown.id}>
            {children}
          </div>
        </div>
        <div className="hud-pause-foot">
          <button type="button" className="hud-pause-resume" onClick={() => onClose?.()} aria-keyshortcuts="Escape">
            <kbd className="hud-cap hud-pause-resume-key" aria-hidden="true">Esc</kbd>
            <span>{resume}</span>
          </button>
          {foot}
        </div>
      </div>
    </div>
  );
}
