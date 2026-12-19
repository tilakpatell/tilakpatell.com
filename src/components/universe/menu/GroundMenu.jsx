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

// The Cover Menu on the ground of a galaxy world or on foot in any world:
// the same chip in the corner while shut, and open, the frameless Cover
// PauseMenu dressed as the active crew or world (dresses.css + sheetLook),
// with seven single-row tabs (World, Crew, Cargo, Online, Settings, Help, Site)
// and the adaptive bottom Legend (Esc Back, Enter Select, Q/T Tabs; head Back on touch).
//
//   <GroundMenu open tab onTab onOpen onClose enabled ship dress route where only title sub stats world look online />

const SettingsTab = lazy(() => import('./SettingsTab'));
const OnlineTab = lazy(() => import('./OnlineTab'));
const CrewBody = lazy(() => import('./CrewBody'));
const CargoBody = lazy(() => import('./CargoBody'));
const WAIT = (
  <p className="fm-wait" role="status">
    One moment…
  </p>
);
const TABS = withIcons(GROUND_TABS);

export default function GroundMenu({
  open,
  tab,
  onTab,
  onOpen,
  onClose,
  enabled = true,
  ship = null,
  dress = null,
  route,
  where = 'galaxy-surface',
  only = null,
  title = '',
  sub = '',
  stats = [],
  world = null,
  look = null,
  online = null,
}) {
  const settings = useMenuSettings(enabled, onOpen);
  const crew = crewById(ship);
  const activeDress = dress ?? dressFor(ship);
  const names = crew ? Object.keys(crew.speakers).slice(0, 2) : [];
  const away = () => onClose?.();
  const body = {
    world: world ?? (
      <section className="fm-set" aria-label="Where you are">
        <h3 className="fm-h">Where you are</h3>
        <p className="hm-title fm-title">{title}</p>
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
          skin={activeDress}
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
    site: <SiteTab where={where} only={only} skin={activeDress} onLeave={away} />,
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
      dress={activeDress}
      live={Boolean(online?.on)}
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
            <div className="fm-crew-lines">
              <p className="hm-title fm-crew-ship">{title}</p>
              {sub && <p className="hm-note fm-muted">{sub}</p>}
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
    >
      {body[tab] ?? body.world}
    </PauseMenu>
  );
  if (open || !enabled) return frame;
  return (
    <div className="universe-toprow">
      {frame}
      <ViewSwitch size="hud" dress={activeDress} />
    </div>
  );
}
