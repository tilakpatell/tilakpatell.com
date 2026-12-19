import { Suspense, lazy } from 'react';
import PauseMenu from '../../../runtime/hud/PauseMenu.jsx';
import '../../../runtime/hud/pause.css'; // (the kit's parts by their files, as FlightMenu.jsx takes them)
import ViewSwitch from '../../ViewSwitch';
import { crewById } from '../crews';
import Face from '../Faces';
import { GROUND_TABS, dressFor } from './dress';
import { useMenuSettings } from './useFlightMenu';
import HelpTab from './HelpTab';
import SiteTab from './SiteTab';
import { withIcons } from './tabIcons';
import './menu.css';
import './dresses.css';

// The flight menu on the ground of a galaxy world (pages/GalaxySurface.jsx
// owns its state): the same chip in the same corner, the same frame (the
// HUD kit's PauseMenu) in the same dress, the crew's who flew you down
// (dresses.css), and the same Cargo, Online, Settings, Help and Site tabs
// (Online is multiplayer: OnlineTab.jsx, loaded when it's first opened). In
// place of the Ship and the Map there are two: the World, where you are, what
// there is to do and the ways on, the page's own (`world`), and the Crew,
// your crew's looks, powers and skills (CrewBody.jsx, the Hangar's pages);
// the Cargo is the purse and the hold (CargoBody.jsx), the same in every
// world. Both are loaded when first opened. The page's
// own Esc opens it, once it has nothing else to back out of. With it, the
// site's nav is put away over the world as it is over a flight
// (useFlightMode), and the corner's buttons are the World tab's.
// The design: docs/superpowers/specs/2026-11-30-quiet-ground-design.md.
//
//   <GroundMenu open tab onTab onOpen onClose enabled ship route where only title sub stats world look online keys />
//   title, sub: the head's two lines (the world, the place); stats: [[value, words]] beside them;
//   world: the World tab's body (null: where you are, from title and sub); look: the Settings tab's first column (how you look round), or null;
//   where, only: whose models to credit (ModelCredits); online: as FlightMenu's;
//   keys: the foot's line of keys, the world's own (the galaxy's by default)
// A world outside the galaxy that draws its ground wears it too (the Rick and
// Morty planets, through universe/shared/menu.js), and so does every other
// world on foot, through WorldMenu.jsx (the same face).

const SettingsTab = lazy(() => import('./SettingsTab'));
const OnlineTab = lazy(() => import('./OnlineTab'));
const CrewBody = lazy(() => import('./CrewBody'));
const CargoBody = lazy(() => import('./CargoBody'));
// (a tab whose code is still on its way: a line where its body will be, as FlightMenu.jsx says it)
const WAIT = (
  <p className="fm-wait" role="status">
    One moment…
  </p>
);
const TABS = withIcons(GROUND_TABS);

export default function GroundMenu({ open, tab, onTab, onOpen, onClose, enabled = true, ship = null, route, where = 'galaxy-surface', only = null, title = '', sub = '', stats = [], world = null, look = null, online = null, keys = '1–7 change tab · Q things to do · J jobs · H the controls' }) {
  const settings = useMenuSettings(enabled, onOpen);
  const crew = crewById(ship);
  const names = crew ? Object.keys(crew.speakers).slice(0, 2) : [];
  const away = () => onClose?.();
  const body = {
    world: world ?? (
      <section className="fm-set" aria-label="Where you are">
        <h3 className="fm-h">{title}</h3>
        {sub && <p className="fm-text fm-muted">{sub}</p>}
      </section>
    ),
    crew: (
      <Suspense fallback={WAIT}>
        <CrewBody ship={crew ? ship : null} />
      </Suspense>
    ),
    cargo: (
      <Suspense fallback={WAIT}>
        <CargoBody ship={crew ? ship : null} />
      </Suspense>
    ),
    online: (
      <Suspense fallback={WAIT}>
        <OnlineTab online={online} onLeave={away} afoot />
      </Suspense>
    ),
    settings: (
      <Suspense fallback={WAIT}>
        <SettingsTab
          {...settings}
          skin={dressFor(ship)}
          defaultFight="foot"
          first={
            look ?? (
              <section className="fm-set" aria-label="On foot">
                <h3 className="fm-h">On foot</h3>
                <p className="fm-text fm-muted">Drag anywhere to look round.</p>
              </section>
            )
          }
          onLeave={away}
        />
      </Suspense>
    ),
    help: <HelpTab route={route} onLeave={away} />,
    site: <SiteTab where={where} only={only} onLeave={away} />,
  };
  const frame = (
    <PauseMenu
      open={open}
      tab={tab}
      tabs={TABS}
      onTab={onTab}
      onOpen={onOpen}
      onClose={onClose}
      enabled={enabled}
      chip={enabled} // (not over the mode menu or the deploy screen, which have the whole page and their own Escape)
      dress={dressFor(ship)}
      className="fm"
      ownEscape="[data-rebinding]"
      resume="Back to the world"
      head={
        <>
          <div className="fm-crew">
            {crew && (
              <span className="fm-faces" aria-hidden="true">
                {names.map((w) => (
                  <Face key={w} who={w} className="fm-face" />
                ))}
              </span>
            )}
            <div>
              <p className="fm-crew-ship">{title}</p>
              <p className="fm-muted">{sub}</p>
            </div>
          </div>
          <p className="fm-head-stats">
            {stats.map(([value, words]) => (
              <span key={words}>
                <b>{value}</b> {words}
              </span>
            ))}
          </p>
        </>
      }
      foot={<span className="fm-muted fm-foot-keys">{keys}</span>}
    >
      {body[tab] ?? body.world}
    </PauseMenu>
  );
  if (open || !enabled) return frame;
  // (shut, the chip's row, as on the map: the view switch beside it, the
  // bar's one thing left while the world has the screen, styles/extras.css)
  return (
    <div className="universe-toprow">
      {frame}
      <ViewSwitch size="hud" dress={dressFor(ship)} />
    </div>
  );
}
