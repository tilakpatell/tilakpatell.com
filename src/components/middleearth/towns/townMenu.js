import { createContext, useCallback, useContext } from 'react';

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

export const WorldMenuContext = createContext(null);

const NONE = () => false;

export const useTownMenu = () => useContext(WorldMenuContext);
export function useTownEscape() {
  const escape = useContext(WorldMenuContext)?.escape ?? NONE;
  return useCallback((e) => !document.documentElement.classList.contains('ring-worn') && escape(e), [escape]);
}
