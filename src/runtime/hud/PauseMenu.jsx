import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { focusBack, wrapFocus } from '../../lib/focus';
import { prefersReducedMotion, useMediaQuery } from '../../lib/hooks';
import { PAD_CAPS, onPadInUse, padInUse } from '../../lib/padInUse';
import { loadAccessibilitySettings, onFeelSettingsChange } from '../../lib/feel/settings.js';
import { heldBack, letGo, regain } from '../look.js';
import { HOLD, createFocusMemory, createScrollMemory, escHeld, levelOf, menuKey, scrollEdges, scrollSpot, stepTab, tabRing } from './pause.js';
import { Back, Cap, Rule, coverCaps, coverLegend, detectPadFamily, handFor, sheetLook } from './menu/index.js';

// The frameless Cover Menu (docs/superpowers/specs/2026-12-17-game-ux-and-ui-design.md, §3–§6):
// one place for everything outside a fight, drawn over a full-bleed keel scrim (0.86 paused,
// 0.90 live, never blurred) in one centred column (<= 1,120 u) with no box slab. A skin gives
// the cover its accent, face, title face, cap cut and character top-edge Rule (sheetLook).
// Single-row word tabs sit between Q/T (or controller LB/RB) caps with an accent underline;
// the body cross-fades in 120 ms with per-tab scroll and focus memory; the foot is a single
// adaptive Legend (Esc Back, Enter Select, Q/T Tabs; controller family caps; head Back on touch).
//
// While shut, a faint chip in the corner says it is there (`chip`). Open, it is a modal dialog:
// Esc and Backspace back one level (open question, then [data-pad-back] page, then close);
// Esc held 0.5 s shuts from any depth; Q/T, number keys and arrows on tabs step tabs; Tab wraps.
// Opening frees pointer lock (look.js's letGo), and closing via click or Enter regains it.
//
//   <PauseMenu open tab tabs onTab onOpen onClose dress head foot keys enabled chip label
//     resume ownEscape view live held className>{body}</PauseMenu>

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

const typingIn = (el) => el instanceof HTMLElement && (el.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'range' && el.type !== 'checkbox'));

export default function PauseMenu({
  open = false,
  tab,
  tabs,
  onTab,
  onOpen,
  onClose,
  dress = 'house',
  edge = null,
  head = null,
  foot = null,
  keys = {},
  enabled = true,
  chip = true,
  label = 'Menu',
  resume = 'Back to flying',
  ownEscape = null,
  view = null,
  live = false,
  held = null,
  className = '',
  children = null,
}) {
  const pad = useSyncExternalStore(onPadInUse, padInUse, () => false); // (a controller flying the ship: its Start, not Esc, on the chip)
  const touch = useMediaQuery('(pointer: coarse)');
  const [scaleKept, setScaleKept] = useState(() => {
    const s = loadAccessibilitySettings().scale;
    return s === 1 ? null : s;
  });
  useEffect(() => onFeelSettingsChange(({ accessibility }) => {
    const s = accessibility?.scale ?? 1;
    setScaleKept(s === 1 ? null : s);
  }), []);

  const id = useId();
  const root = useRef(null);
  const body = useRef(null);
  const window_ = useRef(null); // (the body's window, which says there's more past an edge)
  const scrolls = useRef(null);
  scrolls.current ??= createScrollMemory();
  const focusKept = useRef(null);
  focusKept.current ??= createFocusMemory();
  const pointerHeld = useRef(null); // (what held the pointer as it opened: Back to flying gives it back)
  const escDown = useRef(null); // (when Escape went down, for the hold that shuts everything)
  const escTimer = useRef(0);
  const ids = tabs.map((t) => t.id);

  const family = pad ? detectPadFamily() : 'xbox';
  const hand = handFor({ pad, touch, family });
  const look = useMemo(() => sheetLook({ skin: dress, hand, kept: scaleKept }), [dress, hand, scaleKept]);
  const activeEdge = edge ?? look.edge;
  const caps = useMemo(() => coverCaps(hand), [hand]);
  const legend = useMemo(() => coverLegend({ hand, live, backWords: resume }), [hand, live, resume]);

  // (read inside the listener as they are now: it's made once a change of `open`)
  const now = useRef({});
  now.current = { open, tab, ids, keys, onTab, onOpen, onClose, ownEscape, view };
  // shut by a click or Enter (a press the browser lets ask for the pointer): the pointer back to what held it
  const shut = () => {
    const el = pointerHeld.current;
    pointerHeld.current = null;
    onClose?.();
    if (el) regain(el);
  };
  // touch head Back: one level back (open question, then [data-pad-back] page, else shut)
  const stepBack = () => {
    const focused = document.activeElement;
    if (focused instanceof Element && body.current?.contains(focused) && focused.closest('details[open]')) {
      const q = focused.closest('details[open]');
      q.open = false;
      q.querySelector('summary')?.focus({ preventScroll: true });
      return;
    }
    const back = root.current ? [...root.current.querySelectorAll('[data-pad-back]')].at(-1) : null;
    if (back) {
      back.click();
      back.focus({ preventScroll: true });
      return;
    }
    shut();
  };

  useEffect(() => {
    if (!enabled && !open) return undefined;
    const onKey = (e) => {
      const { tab: at, ids: list, keys: k, onTab: toTab, onOpen: opening, onClose: closing, ownEscape: own } = now.current;
      if (open && root.current?.querySelector('[data-rebinding]')) return; // (a control is listening for its new key or button)
      if (open && e.key === 'Escape' && own && root.current?.querySelector(own)) return; // (it's that one's Escape)
      // (Escape held: its repeats are swallowed, open or shut, so a held key never opens it again; HOLD down shuts it)
      if (e.key === 'Escape' && e.repeat) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (open && e.key === 'Escape') {
        const downAt = performance.now() / 1000;
        escDown.current = downAt;
        clearTimeout(escTimer.current);
        escTimer.current = setTimeout(() => {
          if (escDown.current === downAt && escHeld(downAt, performance.now() / 1000 + 0.001) && now.current.open) now.current.onClose?.();
        }, HOLD * 1000);
      }
      const other = document.querySelector('[aria-modal="true"]');
      const focused = document.activeElement;
      const inside = focused instanceof Element && root.current?.contains(focused);
      const onTabEl = Boolean(e.target instanceof Element && e.target.closest?.('[role="tab"]') && root.current?.contains(e.target));
      const act = menuKey(e, {
        open,
        tab: at,
        typing: typingIn(e.target),
        otherDialog: Boolean(other && !root.current?.contains(other)),
        onTabs: onTabEl,
        onPages: onTabEl && Boolean(body.current?.contains(e.target)),
        level: open ? levelOf({ inOpenQuestion: Boolean(inside && body.current?.contains(focused) && focused.closest('details[open]')), hasBack: Boolean(root.current?.querySelector('[data-pad-back]')) }) : null,
        keys: k,
      });
      if (!act) {
        if (open && e.key === 'Tab' && root.current) {
          const to = wrapFocus(tabRing([...root.current.querySelectorAll(FOCUSABLE)]), document.activeElement, e.shiftKey);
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
      else if (act.do === 'back' && act.from === 'question') {
        const q = focused.closest('details[open]');
        q.open = false;
        q.querySelector('summary')?.focus({ preventScroll: true });
      } else if (act.do === 'back') {
        // (a page's way back, the last marked: the one a controller's B presses, games/PadNavigation.jsx)
        const back = [...root.current.querySelectorAll('[data-pad-back]')].at(-1);
        back?.click();
        back?.focus({ preventScroll: true });
      } else if (act.do === 'page') {
        const strip = [...(e.target.closest('[role="tablist"]')?.querySelectorAll('[role="tab"]') ?? [])];
        const i = strip.indexOf(e.target.closest('[role="tab"]'));
        const to = strip[(((i + act.by) % strip.length) + strip.length) % strip.length];
        to?.click();
        to?.focus({ preventScroll: true });
      } else {
        const to = act.do === 'tab' ? act.id : act.do === 'index' ? list[act.index] : stepTab(list, at, act.by);
        if (!to) return;
        toTab?.(to);
        root.current?.querySelector(`[data-tab="${to}"]`)?.focus({ preventScroll: true });
      }
    };
    const onUp = (e) => {
      if (e.key !== 'Escape') return;
      escDown.current = null;
      clearTimeout(escTimer.current);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onUp, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onUp, true);
    };
  }, [enabled, open]);

  // opening, a held pointer's let go (the mouse is the menu's), and what held it noted for the way back
  useEffect(() => {
    if (!open) return;
    pointerHeld.current = heldBack(document);
    letGo(document);
  }, [open]);

  // focus in where it was left in this visit (the tab and its page the same), else on its tab, as it opens; kept as
  // it moves (the dialog's gone by the time it's shut); and back where it was after (or the chip)
  useEffect(() => {
    const el = root.current;
    if (!open || !el) return undefined;
    const was = document.activeElement === document.body ? null : document.activeElement;
    const items = () => [...el.querySelectorAll(FOCUSABLE)];
    const kept = focusKept.current.find(now.current.tab, now.current.view);
    const to = (kept !== null && items()[kept]) || el.querySelector('[role="tab"][aria-selected="true"]');
    to?.focus({ preventScroll: true });
    let last = -1;
    const keep = (e) => (last = items().indexOf(e.target));
    el.addEventListener('focusin', keep);
    keep({ target: document.activeElement });
    return () => {
      el.removeEventListener('focusin', keep);
      // (kept by the tab and page it's shut on, as they are now: a page backed out of just before is the overview's)
      if (last >= 0) focusKept.current.keep(now.current.tab, now.current.view, last);
      focusBack(was, () => document.querySelector('.hud-pause-chip'));
    };
  }, [open]);

  // the body's scroll: this tab's own (its top the first time, where it was left after), and its edges told as it moves
  // or its height changes (a question opened, a page's pictures in); forgotten as the menu shuts
  const shown = tabs.find((t) => t.id === tab) ?? tabs[0];
  const showing = shown?.id;
  const spot = scrollSpot(showing, view);
  useLayoutEffect(() => {
    const el = body.current;
    const kept = scrolls.current;
    if (!open || !el) return undefined;
    el.scrollTop = kept.read(spot);
    const setAttr = (node, name, on) => {
      if (!node) return;
      if (typeof node.toggleAttribute === 'function') node.toggleAttribute(name, on);
      else if (on) node.setAttribute(name, '');
      else node.removeAttribute(name);
    };
    const tell = () => {
      const { less, more } = scrollEdges({ top: el.scrollTop, height: el.scrollHeight, view: el.clientHeight });
      setAttr(window_.current, 'data-less', less);
      setAttr(window_.current, 'data-more', more);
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

  // keep the active tab scrolled cleanly into view on narrow/tablet screens
  useEffect(() => {
    if (!open || !showing) return;
    const activeTab = root.current?.querySelector(`[role="tab"][data-tab="${showing}"]`);
    activeTab?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [open, showing]);

  // a new tab's body cross-fades in 120 ms (§3.9); nothing moves; reduced motion cuts immediately
  const was = useRef(null);
  useLayoutEffect(() => {
    const el = body.current;
    const from = was.current;
    was.current = open ? showing : null;
    if (!open || !el || from === null || from === showing || typeof el.animate !== 'function') return;
    if (prefersReducedMotion()) return;
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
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

  const stepToTab = (by) => {
    const to = stepTab(ids, shown.id, by);
    if (!to) return;
    onTab?.(to);
    root.current?.querySelector(`[data-tab="${to}"]`)?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={root}
      className={`hm-root hm-cover hud-pause ${className}`.trim()}
      data-dress={dress}
      data-live={live || undefined}
      data-held={(held && !live) || undefined}
      data-hand={hand}
      data-edge={activeEdge}
      style={look.vars}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onPointerDown={(e) => e.target === e.currentTarget && shut()}
    >
      {held && !live && <img className="hm-held" alt="" src={held} />}
      <div className="hm-column hud-pause-panel">
        <div className="hm-head hud-pause-head">
          {touch && <Back onBack={stepBack} />}
          {head}
        </div>
        <div className="hm-tabbar hud-pause-tabbar">
          <div className="hud-pause-tabrow">
            {caps.last && (
              <span className="hud-pause-tab-cap" aria-hidden="true" onClick={() => stepToTab(-1)}>
                <Cap cap={caps.last} cut={look.cut} />
              </span>
            )}
            <div className="hm-tabs hud-pause-tabs" role="tablist" aria-label={label} style={{ '--n': tabs.length }}>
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
                  className="hm-tab hud-pause-tab"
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
            {caps.next && (
              <span className="hud-pause-tab-cap" aria-hidden="true" onClick={() => stepToTab(1)}>
                <Cap cap={caps.next} cut={look.cut} />
              </span>
            )}
          </div>
          <Rule edge={activeEdge} width={1120} />
        </div>
        <div ref={window_} className="hud-pause-view">
          <div ref={body} className="hm-body hud-pause-body" role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${shown.id}`} data-tab={shown.id}>
            {children}
          </div>
        </div>
        <div className="hm-legend hud-pause-foot">
          {legend.back === 'legend' && (
            <button type="button" className="hud-pause-resume" onClick={shut} aria-keyshortcuts="Escape">
              {pad ? <Cap cap={caps.back} cut={look.cut} /> : <kbd className="hud-cap hud-pause-resume-key" aria-hidden="true">Esc</kbd>}
              <span>{resume}</span>
            </button>
          )}
          {legend.acts
            .filter((a) => a.verb !== 'back')
            .map((a) => (
              <button
                key={a.verb}
                type="button"
                className="hud-pause-legend-act"
                onClick={() => {
                  if (a.verb === 'tabs') stepToTab(1);
                  else if (a.verb === 'confirm') {
                    const active = document.activeElement;
                    if (active instanceof HTMLElement && body.current?.contains(active)) active.click();
                  }
                }}
              >
                <Cap cap={a.cap} cut={look.cut} />
                <span>{a.words}</span>
              </button>
            ))}
          {foot && <div className="hud-pause-foot-extra">{foot}</div>}
          {legend.live && <span className="hm-live">Live</span>}
        </div>
      </div>
    </div>
  );
}
