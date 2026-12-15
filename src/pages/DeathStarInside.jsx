import { Suspense, lazy } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import WorldSwitcher from '../components/worlds/WorldSwitcher';
import { use3D } from '../lib/gpu';
import { useDocumentTitle } from '../lib/hooks';
import { wayOut } from '../components/worlds/worlds';

const Interior = lazy(() => import('../runtime/imperial/Interior.jsx'));
const loadDeck = () => import('../components/universe/aboard/tourDeck');
// who the Destroyer fights from its stations: a side of the galaxy's own battles and its models
const loadFoes = () => import('../components/galaxy/shared/capital');
const Inside = lazy(() => import('../components/deathstar/inside/Inside.jsx'));

// Aboard the Death Star: both battle stations walked room by room, a world
// of its own on the runtime (../components/deathstar/inside/). Reached from
// the Death Star, the galaxy, the command palette, or this address.
export default function DeathStarInsidePage() {
  const { pathname, search } = useLocation();
  const query = new URLSearchParams(search);
  const destroyer = query.get('ship') === 'destroyer';
  const start = query.get('view');
  const station = query.get('station'); // (a capital-ship station to board at: command, gunnery or hangar)
  const title = destroyer ? 'Aboard the Star Destroyer' : 'Aboard the Death Star';
  const way = wayOut(pathname); // (the way out, by the view the visitor keeps: lib/words)
  useDocumentTitle(title);
  const navigate = useNavigate();
  const three = use3D();
  const back = () => navigate('/deathstar');
  return (
    <div className="relative">
      <div className="pt-[var(--nav-h)]">
        {three.on ? (
          <Suspense fallback={<div style={{ height: 'calc(100svh - var(--nav-h, 64px))', background: '#07080a' }} aria-hidden="true" />}>
            {destroyer ? <Interior loadDeck={loadDeck} loadFoes={loadFoes} system={query.get('system') ?? undefined} war={query.get('war') ?? undefined} against={query.get('against') ?? undefined} key={`${start}|${station}`} start={start} station={station} onLeave={back} way={way} /> : <Inside mode="page" onExit={back} />}
          </Suspense>
        ) : (
          <section className="shell py-16">
            <h1 className="title">{title}</h1>
            <p className="lead mt-4 max-w-[60ch]">This tour uses 3D, which is {three.can ? 'switched off' : 'not available'} here.</p>
            {three.can && (
              <button type="button" className="btn btn-primary mt-6" onClick={() => three.set('auto')}>
                Turn 3D on
              </button>
            )}
          </section>
        )}
      </div>
      <section className="shell relative z-10 py-10 md:py-14" aria-label={title}>
        <p className="eyebrow">Star Wars · {destroyer ? 'Imperial Star Destroyer' : 'The Death Star'}</p>
        <p className="lead mt-3 max-w-[62ch]">
          {destroyer ? (
            <>Walk aft from the bridge to the lift. In the corridor, take the B4 hatch to the command deck or C6 to the training room. The deck’s white doorways open as you approach. The amber lifts lead to the corridor and the hangar, where you can board a TIE fighter.</>
          ) : (
            <>Walk the first Death Star and the second, room by room: the docking bays, the detention block, the core shaft and the throne room. Come aboard as a Rebel in borrowed armour, or serve in the garrison and catch the intruders. Follow the films’ story, or roam the station free.</>
          )}
        </p>
        <p className="mt-4 max-w-[62ch] text-sm text-muted">A fan tribute, built for this site in Three.js: Star Wars and everything in it belong to Lucasfilm.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/deathstar" className="btn btn-primary">
            Back to the Death Star
          </Link>
          <Link to={way.to} className="btn btn-ghost">
            {way.label}
          </Link>
        </div>
        <WorldSwitcher className="mt-8" />
      </section>
    </div>
  );
}
