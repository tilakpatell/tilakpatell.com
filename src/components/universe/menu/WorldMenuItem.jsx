import { MenuItem } from '../../../runtime/hud/Menu.jsx';

// The way into the menu every world has (WorldMenu.jsx) from a world's own
// HUD Menu (the runtime kit's, top right): on a touch screen, which has no
// Esc, where the corner's chip isn't drawn. Its own file, so a world that
// lends it from the light face (universe/shared/afoot.js) takes in nothing
// of the menu's tabs.
//
//   <WorldMenuItem menu />   menu: useWorldMenu()'s

export function WorldMenuItem({ menu }) {
  return (
    <MenuItem onClick={() => menu.openMenu()} aria-keyshortcuts="Escape">
      Crew, cargo and more
    </MenuItem>
  );
}
