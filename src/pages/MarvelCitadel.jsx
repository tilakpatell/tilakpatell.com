import { useCallback, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDocumentTitle, useMediaQuery, useReducedMotion } from '../lib/hooks';
import { use3D } from '../lib/gpu';
import { WorldHost, useWorld } from '../runtime';
import { Hud, Menu, MenuItem, Stick, Toast, TouchButton } from '../runtime/hud';
import { wayOut } from '../components/worlds/worlds';
import { useAchievements } from '../components/Achievements';
import citadelModule from '../components/avengers/citadel/module';
import LoadingVeil from '../components/worlds/LoadingVeil';
import { usePrepareWait } from '../components/worlds/usePrepareWait';
import WorldFallback from '../components/worlds/WorldFallback';
import ModelCredits from '../components/ModelCredits';
import { WorldMenu, WorldMenuItem, useWorldMenu } from '../components/universe/shared/menu';

// The Citadel at the End of Time (/avengers/citadel): the Marvel world's hub
// on the world runtime (components/avengers/citadel/; the design is
// docs/superpowers/specs/2026-12-13-marvel-citadel-design.md). Lane M4, its
// first stretch: the shelf, the causeway, the doors and the hall. The page
// holds the HUD: where you are, the first line each place says, the menu
// with the ways out, and the touch stick and jump.

// the first line each place says, once a visit (the design, §5)
const LINES = {
  'The shelf': 'The house at the end of time. Walk up to it.',
  'The doors': 'They open for whoever comes.',
  'The hall': 'The floor is a clock. So is the room.',
};

const ROW = [
  { id: 'rock', at: 0, label: 'The rock' },
  { id: 'house', at: 0.1, label: 'The house' },
  { id: 'light', at: 0.9, label: 'The light' },
];

// the one model here that is someone else's: Spider-Man, with his clips (the Citadel's own
// were made for the site with Meshy, credited in public/games/credits.json)
const SPIDER = ['/models/marvel/spiderman.glb'];

export default function MarvelCitadel() {
  useDocumentTitle('The Citadel at the End of Time · Marvel');
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const reduced = useReducedMotion();
  const three = use3D();
  const [attempt, setAttempt] = useState(0);
  const { unlock } = useAchievements();
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)');
  const [props] = useState(() => ({ reduced }));
  const [place, setPlace] = useState('The shelf');
  const [toast, setToast] = useState(null);
  const [said] = useState(() => new Set());
  const worldMenu = useWorldMenu();

  const onEvent = useCallback(
    (e) => {
      if (e.type === 'place') {
        setPlace(e.name);
        if (LINES[e.name] && !said.has(e.name)) {
          said.add(e.name);
          setToast({ key: `${e.name}-${Date.now()}`, text: LINES[e.name] });
        }
      } else if (e.type === 'arrived') unlock('endoftime');
    },
    [said, unlock],
  );
  const { host, status, rt, progress, meant } = useWorld(citadelModule, { props, onEvent, attempt });
  const on = status === 'on';
  const waiting = meant ? !on : Boolean(three.held);
  const patience = usePrepareWait(citadelModule, progress, meant && !on);
  const api = useCallback(() => (rt?.current?.module === citadelModule ? rt.current.world : null), [rt]);

  return (
    <div className="pt-[var(--nav-h)]">
      <WorldHost world={{ host }} className="mv-citadel-stage">
        <LoadingVeil
          shown={waiting}
          progress={on ? 1 : progress.value}
          step={progress.step}
          kicker="Marvel"
          title="The Citadel at the End of Time"
          stages={ROW}
          waiting={patience.waiting}
          onSkip={patience.onSkip}
        />
        {!meant && !three.held && <WorldFallback name="The Citadel at the End of Time" status={status} three={three} way={wayOut(pathname)} onRetry={() => setAttempt((a) => a + 1)} />}
        {on && (
          <Hud
            touch={touch}
            brand={
              <p>
                <span className="block text-xs uppercase tracking-[0.2em] opacity-70">The Citadel at the End of Time</span>
                <span className="block text-lg">{place}</span>
              </p>
            }
            tools={
              <Menu way={wayOut(pathname)}>
                <MenuItem onClick={() => navigate('/avengers')}>The Doomsday page</MenuItem>
                <MenuItem onClick={() => navigate('/avengers/compound')}>The compound</MenuItem>
                <MenuItem onClick={() => api()?.teleport({ x: 0, z: -6, yaw: 0 })}>Back to the shelf</MenuItem>
                <WorldMenuItem menu={worldMenu} />
              </Menu>
            }
            foot={!touch && <p className="text-xs opacity-80">WASD or the arrows to walk · Shift to run · Space to jump · drag to look</p>}
            thumbs={
              touch && (
                <TouchButton size={64} onPress={() => api()?.jump()} aria-label="Jump">
                  Jump
                </TouchButton>
              )
            }
          >
            {touch && <Stick onMove={(x, y) => api()?.stick(x, y)} label="Walk" />}
            <Toast toast={toast} />
          </Hud>
        )}
      </WorldHost>
      <WorldMenu
        menu={worldMenu}
        title="The Citadel at the End of Time"
        sub={place}
        where="marvel"
        chip={false}
        ways={[
          { label: 'The Doomsday page', note: 'the saga, the clock, the ways in', to: '/avengers' },
          { label: 'The compound', note: 'Avengers HQ, as it was', to: '/avengers/compound' },
        ]}
      />
      <ModelCredits where="avengers" only={SPIDER} line className="block px-4 py-3 text-xs text-muted" />
    </div>
  );
}
