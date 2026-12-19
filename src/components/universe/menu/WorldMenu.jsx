import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { local } from '../../../lib/hooks';
import { Bar, Chev, sheetLook } from '../../../runtime/hud/menu/index.js';
import { SHIP_KEY, parseShip } from '../crews';
import { useOnline } from '../online/useOnline';
import { UNIVERSES, byPath } from '../universes';
import { dressFor } from './dress';
import GroundMenu from './GroundMenu';
import { waysOut } from './worldMenu';

// The Cover Menu every world has on foot: GroundMenu's chip, frameless Cover
// and seven tabs (World, Crew, Cargo, Online, Settings, Help, Site). Its World
// tab renders `Ways on` as flat hairline rows matching the Cover Menu rail
// (no heavy nested cards, 3 px character-edge accent focus bar, 5% subtle wash,
// clear one-line notes and 44 px minimum targets on coarse pointers).
//
//   const menu = useWorldMenu({ enabled })
//   <WorldMenu menu title sub where only ways stats chip className />

// the universe a world's page belongs to, its sub-pages too ('/avengers/compound/lab' → marvel)
const universeOf = (path) => byPath(path) ?? UNIVERSES.find((u) => u.kind !== 'core' && u.to && u.to !== '/' && path.startsWith(`${u.to}/`)) ?? null;

export default function WorldMenu({ menu, title = '', sub = '', where, only = null, ways = [], stats = [], chip = true, className = '' }) {
  const { pathname } = useLocation();
  const online = useOnline();
  const [ship] = useState(() => parseShip(local.get(SHIP_KEY)));
  const [focusWay, setFocusWay] = useState(0);
  const u = universeOf(pathname);
  const list = waysOut({ ways, universe: u ? `/universe/${u.id}` : null });
  const { open, enabled, openMenu, closeMenu } = menu;
  const shipDress = dressFor(ship);
  const activeDress = shipDress !== 'house' ? shipDress : (where === 'hogwarts' || u?.id === 'potter') ? 'hogwarts' : 'house';
  const { edge } = sheetLook({ skin: activeDress });

  // Open, the keys are the menu's: a keydown goes no further than the window's capture, so no world (its
  // own listeners, the runtime's input, all of them heard after it) walks, drives or flies behind the menu
  // while you're in it.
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

  const go = (w) => () => {
    closeMenu();
    w.run?.();
  };
  const world = (
    <div className="fm-world fm-world-rail">
      {/* (where you are is the cover's head, `title` and `sub`: the tab is the ways on, said once as flat hairline rows) */}
      {list.length > 0 && (
        <section className="fm-set" aria-label="Ways on">
          <h3 className="fm-h">Ways on</h3>
          <ul className="hm-list fm-ways">
            {list.map((w, i) => {
              const focused = focusWay === i;
              const inner = (
                <>
                  {focused && <Bar edge={edge} />}
                  <span className="hm-name">{w.label}</span>
                  {w.note && <span className="hm-note">{w.note}</span>}
                  <span className="hm-end">
                    <Chev />
                  </span>
                </>
              );
              return (
                <li key={w.id} className="fm-ways-item">
                  {w.to ? (
                    <Link
                      className="hm-row fm-way"
                      to={w.to}
                      data-focus={focused || undefined}
                      onFocus={() => setFocusWay(i)}
                      onPointerEnter={() => setFocusWay(i)}
                      onClick={closeMenu}
                    >
                      {inner}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="hm-row fm-way"
                      data-focus={focused || undefined}
                      onFocus={() => setFocusWay(i)}
                      onPointerEnter={() => setFocusWay(i)}
                      onClick={go(w)}
                    >
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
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
        dress={activeDress}
        route={pathname}
        where={where ?? u?.id ?? 'universe'}
        only={only}
        title={title}
        sub={sub}
        stats={stats}
        world={world}
        online={online}
      />
    </div>,
    document.body,
  );
}
