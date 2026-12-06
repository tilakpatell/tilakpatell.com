import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readGroundTab } from './dress';
import { escOpens } from './worldMenu';

// The state of the menu every world has on foot (WorldMenu.jsx), the page's:
// open or shut and the tab it's on. A world's own Escape comes first, always,
// so the menu has no listener of its own: the world calls `escape(e)` at the
// end of its own Escape (the branch where it has nothing left to back out
// of), which opens it only for an Escape nothing else took (worldMenu.js's
// escOpens). A world whose Escape reaches the page a frame later, as a
// module's event (the module has backed out of what it had first), calls
// `told()` there: the same rule, for an Escape already gone by. `enabled` false (the 3D
// not up, a building's page over the world) shuts it and keeps it shut.
//
//   useWorldMenu({ enabled }) → { open, tab, setTab, openMenu(tab?), closeMenu(), escape(e) → boolean, told() → boolean, enabled }

const typingIn = (el) => typeof HTMLElement !== 'undefined' && el instanceof HTMLElement && (el.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'range' && el.type !== 'checkbox'));

export function useWorldMenu({ enabled = true } = {}) {
  const [state, setState] = useState({ open: false, tab: 'world' });
  const openMenu = useCallback((tab) => setState((m) => ({ open: true, tab: readGroundTab(typeof tab === 'string' ? tab : m.tab) })), []);
  const closeMenu = useCallback(() => setState((m) => ({ ...m, open: false })), []);
  const setTab = useCallback((t) => setState((m) => ({ ...m, tab: readGroundTab(t) })), []);
  const now = useRef({});
  now.current = { open: state.open && enabled, enabled };
  const escape = useCallback(
    (e) => {
      const ok = escOpens(e, {
        open: now.current.open,
        enabled: now.current.enabled,
        typing: typingIn(e?.target),
        otherDialog: typeof document !== 'undefined' && Boolean(document.querySelector('[aria-modal="true"]')),
        locked: typeof document !== 'undefined' && Boolean(document.pointerLockElement),
        busy: typeof document !== 'undefined' && 'playing' in document.documentElement.dataset,
      });
      if (!ok) return false;
      e.preventDefault?.();
      openMenu();
      return true;
    },
    [openMenu],
  );
  const told = useCallback(() => escape({ key: 'Escape', target: typeof document !== 'undefined' ? document.activeElement : null }), [escape]);
  useEffect(() => {
    if (!enabled) setState((m) => (m.open ? { ...m, open: false } : m));
  }, [enabled]);
  const open = state.open && enabled;
  return useMemo(() => ({ open, tab: state.tab, setTab, openMenu, closeMenu, escape, told, enabled }), [open, state.tab, setTab, openMenu, closeMenu, escape, told, enabled]);
}
