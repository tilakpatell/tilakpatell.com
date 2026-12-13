import { useEffect, useRef, useSyncExternalStore } from 'react';
import { wrapFocus } from './focus';
import { isPaletteKey } from './palette';

// One behaviour for the shell's dialogs: focus goes in, Tab is kept inside a
// modal one, Escape closes the topmost only (dialogs open over each other as
// a stack), the page's scroll is locked by a count (the last to close lets
// go, whatever order they close in), and focus goes back to what opened it.
// A dialog that is not modal (the colours panel) keeps no Tab and locks
// nothing; it closes when focus moves out of it.
//
//   const panel = useDialog({ open, onClose, modal: true, focus: buttonRef });
//   <div ref={panel} role="dialog" aria-modal="true">…</div>
//
// `ref` may be passed in instead of the one returned (a popover whose
// opener sits inside it). `focus` is where focus goes in: that element, or
// its first focusable thing; by default the dialog's first focusable thing,
// or the dialog itself.

const FOCUSABLE = 'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
export const focusables = (el) => (el ? [...el.querySelectorAll(FOCUSABLE)].filter((x) => !x.disabled && x.offsetParent !== null) : []);

// The stack, on a window and its document (passed in, so a test can give
// its own). → push(entry) and remove(entry), with what the test reads.
export function dialogStack(win, doc) {
  const open = [];
  let locks = 0;
  let was = '';
  const html = () => doc.documentElement;

  const lock = () => {
    if (locks++ === 0) {
      was = html().style.overflow;
      html().style.overflow = 'hidden';
    }
  };
  const unlock = () => {
    if (locks > 0 && --locks === 0) html().style.overflow = was;
  };

  const told = new Set();
  const tell = () => told.forEach((fn) => fn());
  const onKey = (e) => {
    const top = open.at(-1);
    if (!top) return;
    if (top.modal && !top.paletteKey && isPaletteKey(e)) {
      // (the palette's key opens nothing under a modal one: its host,
      // App.jsx, listens after this, and never hears it)
      e.preventDefault();
      e.stopImmediatePropagation();
    } else if (e.key === 'Escape') {
      // (this dialog's Escape, not the page's too: the map would back out)
      e.preventDefault();
      e.stopImmediatePropagation();
      top.onClose?.();
    } else if (e.key === 'Tab' && top.modal) {
      const to = wrapFocus(focusables(top.el()), doc.activeElement, e.shiftKey);
      if (to) {
        e.preventDefault();
        to.focus();
      }
    }
  };
  // a popover closes once focus has left it
  const onFocus = (e) => {
    for (const d of [...open].reverse()) {
      if (d.modal) break;
      const el = d.el();
      if (el && !el.contains(e.target)) d.onClose?.();
    }
  };

  return {
    push(entry) {
      if (!open.length) {
        win.addEventListener('keydown', onKey, true);
        doc.addEventListener('focusin', onFocus);
      }
      open.push(entry);
      if (entry.lock) lock();
      tell();
      return entry;
    },
    remove(entry) {
      const at = open.indexOf(entry);
      if (at < 0) return;
      open.splice(at, 1);
      if (entry.lock) unlock();
      tell();
      if (!open.length) {
        win.removeEventListener('keydown', onKey, true);
        doc.removeEventListener('focusin', onFocus);
      }
      // focus back to the opener, unless the visitor has put it somewhere
      // else since (Tab out of a popover, a click on the page)
      const now = doc.activeElement;
      const el = entry.el();
      const lost = !now || now === doc.body || !now.isConnected || (el && el.contains(now));
      if (lost && entry.opener?.isConnected) entry.opener.focus?.({ preventScroll: true });
    },
    top: () => open.at(-1) ?? null,
    modalOpen: () => open.some((d) => d.modal),
    // (told whenever one opens or closes)
    subscribe: (fn) => {
      told.add(fn);
      return () => told.delete(fn);
    },
    locks: () => locks,
  };
}

let shared = null;
const stack = () => (shared ??= typeof window === 'undefined' ? null : dialogStack(window, document));

// Whether a modal dialog of the shell is up (a key that opens another
// dialog asks this first).
export const modalOpen = () => stack()?.modalOpen() ?? false;

// Whether something modal covers the page: one on the stack, one that keeps
// its own keys still (aria-modal: the palette), or the phone menu
// (html[data-menu]). A key that opens a panel does nothing then, and a panel
// under it leaves Escape to it. (Not the tour's card: the tour routes the
// keys itself, and lets ? through at a stop that asks for it.)
export function covered(doc = document, s = stack()) {
  return Boolean(s?.modalOpen() || doc.querySelector('[aria-modal="true"]:not(.tour-card)') || 'menu' in (doc.documentElement.dataset ?? {}));
}

// covered(), kept up to date, for what waits while something modal is up
// (the achievements' toast): told by the stack, and by <html> as the phone
// menu opens and closes.
const watchCovered = (fn) => {
  const off = stack()?.subscribe(fn);
  const watch = new MutationObserver(fn);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-menu'] });
  return () => {
    off?.();
    watch.disconnect();
  };
};
export const useDialogUp = () => useSyncExternalStore(watchCovered, () => covered(), () => false);

// `paletteKey`: this dialog is the palette, whose own key shuts it.
export function useDialog({ open = true, onClose, modal = true, lock = modal, ref = null, focus = null, paletteKey = false } = {}) {
  const own = useRef(null);
  const el = ref ?? own;
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const s = stack();
    if (!open || !s) return undefined;
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    const entry = s.push({ el: () => el.current, modal, lock, opener, paletteKey, onClose: () => close.current?.() });
    const box = el.current;
    const start = focus?.current ?? box;
    if (box && start && !start.contains(document.activeElement)) {
      const to = start.matches?.(FOCUSABLE) ? start : (focusables(start)[0] ?? box);
      if (to === box && !box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
      to.focus({ preventScroll: true });
    }
    return () => s.remove(entry);
    // (el and focus are refs: the same objects every render)
  }, [open, modal, lock, el, focus, paletteKey]);

  return el;
}
