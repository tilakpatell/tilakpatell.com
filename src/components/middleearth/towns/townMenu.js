import { createContext, useCallback, useContext, useEffect, useRef } from 'react';

// The menu every world has on foot (universe/menu/WorldMenu.jsx: your crew,
// your cargo, the ways on), handed down by the Middle-earth page to whichever
// chapter is up (pages/MiddleEarth.jsx keeps it and mounts it once). A town
// calls `useTownEscape()`'s function at the end of its own walking Escape,
// the branch where it has nothing left to back out of; TownMenu (TownHud.jsx)
// puts its way in on the HUD's Menu, for a touch screen with no Esc. Null
// outside the page (a town drawn alone, a test): nothing happens. Never
// while the Ring is worn (../Ring.jsx, html.ring-worn): its Esc takes it off.
//
//   <WorldMenuContext.Provider value={useWorldMenu()'s}>
//   useTownMenu() → the menu, or null; useTownEscape() → (e) => boolean, never null
//   useTownList(onClose): a town's list is open while the caller is mounted

export const WorldMenuContext = createContext(null);

const NONE = () => false;

// The town's open list (TownHud.jsx's QuestList says so while it is up): Esc
// with a list open closes the list, and only the Esc after it opens the menu.
//   listSlot() → { open(close) → undo, close() → whether one was open }
export function listSlot() {
  let up = null;
  return {
    open(close) {
      up = close;
      return () => {
        if (up === close) up = null;
      };
    },
    close() {
      if (!up) return false;
      up();
      return true;
    },
  };
}
const lists = listSlot();
export function useTownList(onClose) {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  }, [onClose]);
  useEffect(() => lists.open(() => latest.current?.()), []);
}

export const useTownMenu = () => useContext(WorldMenuContext);
export function useTownEscape() {
  const escape = useContext(WorldMenuContext)?.escape ?? NONE;
  return useCallback(
    (e) => {
      if (document.documentElement.classList.contains('ring-worn')) return false;
      if (lists.close()) {
        e?.preventDefault?.();
        return true;
      }
      return escape(e);
    },
    [escape],
  );
}
