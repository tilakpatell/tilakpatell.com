import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { local } from '../../../lib/hooks';
import { SHIP_KEY, parseShip } from '../crews';
import { useOnline } from '../online/useOnline';
import { UNIVERSES, byPath } from '../universes';
import GroundMenu from './GroundMenu';
import { waysOut } from './worldMenu';

// The menu every world has on foot: the ground menu's chip, frame and tabs
// (GroundMenu.jsx: the World, your Crew, the Cargo, Online, Settings, Help,
// the Site) for a world that isn't the galaxy's ground or the Rick and Morty
// planets, which keep their own wiring. So wherever you land as your crew,
// Esc has your crew's looks, powers and skills, your purse and your hold,
// and the ways on, as it has in the air.
//
// The page keeps it (useWorldMenu) and mounts it once; its World tab is where
// you are (`title`, `sub`) and the ways out: the world's own (`ways`, the
// same list a world's Esc used to take: back to its map, to the street) and
// back to the universe map, beside this world (byPath). The ship and crew
// are the ones flown last (crews.js's SHIP_KEY), and the dress is theirs.
//
// Escape: the world's own comes first (useWorldMenu.js): the world opens it
// from the end of its own Escape, through `menu.escape(e)`.
//
//   const menu = useWorldMenu({ enabled })
//   <WorldMenu menu title sub where only ways stats chip className />
//   menu: useWorldMenu()'s; ways: [{ label, note?, to? | run? }];
//   chip: draw the corner's chip while shut (false where the world's own corner has it); className: the chip's place
//   <WorldMenuItem menu /> in a world's own HUD Menu (the runtime kit's, top right): the way in on a touch screen,
//   which has no Esc, where the chip isn't drawn (WorldMenuItem.jsx)

// the universe a world's page belongs to, its sub-pages too ('/avengers/compound/lab' → marvel)
const universeOf = (path) => byPath(path) ?? UNIVERSES.find((u) => u.kind !== 'core' && u.to && u.to !== '/' && path.startsWith(`${u.to}/`)) ?? null;

export default function WorldMenu({ menu, title = '', sub = '', where, only = null, ways = [], stats = [], chip = true, className = '' }) {
  const { pathname } = useLocation();
  const online = useOnline();
  const [ship] = useState(() => parseShip(local.get(SHIP_KEY)));
  const u = universeOf(pathname);
  const list = waysOut({ ways, universe: u ? `/universe/${u.id}` : null });
  const { open, enabled, openMenu, closeMenu } = menu;

  // Open, the keys are the menu's: a keydown goes no further than the window's capture, so no world (its
  // own listeners, the runtime's input, all of them heard after it) walks, drives or flies behind the menu
  // while you're in it. The menu's own (PauseMenu's, on the window's capture too) still hears it, a field
  // still types and a button still presses (those are the browser's, not a listener's); a key let go still
  // gets to the world, so nothing is held down after. Another dialog over it (a party's) keeps its keys.
  useEffect(() => {
    if (!open) return undefined;
    const hold = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ([...document.querySelectorAll('[aria-modal="true"]')].some((d) => !d.closest('.hud-pause'))) return;
      e.stopPropagation();
    };
    window.addEventListener('keydown', hold, true);
    return () => window.removeEventListener('keydown', hold, true);
  }, [open]);

  // (open, the mouse is the menu's: a world that locked the pointer to look round has it back)
  useEffect(() => {
    if (open && document.pointerLockElement) document.exitPointerLock?.();
  }, [open]);

  const go = (w) => () => {
    closeMenu();
    w.run?.();
  };
  const world = (
    <div className="fm-world">
      <section className="fm-set" aria-label="Where you are">
        <h3 className="fm-h">{title}</h3>
        {sub && <p className="fm-text fm-muted">{sub}</p>}
      </section>
      {list.length > 0 && (
        <section className="fm-set" aria-label="Ways on">
          <h3 className="fm-h">Ways on</h3>
          <ul className="fm-ways">
            {list.map((w) => (
              <li key={w.id}>
                {w.to ? (
                  <Link className="fm-btn fm-way" to={w.to} onClick={closeMenu}>
                    <strong>{w.label}</strong>
                    {w.note && <small className="fm-muted">{w.note}</small>}
                  </Link>
                ) : (
                  <button type="button" className="fm-btn fm-way" onClick={go(w)}>
                    <strong>{w.label}</strong>
                    {w.note && <small className="fm-muted">{w.note}</small>}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
  // (on the page's body, so no world's stage, its transform or its clip, is the frame's box: it's fixed to the window)
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className={`fm-afoot ${className}`.trim()}>
      <GroundMenu
        open={open}
        tab={menu.tab}
        onTab={menu.setTab}
        onOpen={openMenu}
        onClose={closeMenu}
        enabled={enabled && chip}
        ship={ship}
        route={pathname}
        where={where ?? u?.id ?? 'universe'}
        only={only}
        title={title}
        sub={sub}
        stats={stats}
        world={world}
        online={online}
        keys="1–7 change tab"
      />
    </div>,
    document.body,
  );
}
