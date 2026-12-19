import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { WorldMenu, useWorldMenu } from '../components/universe/shared/menu';
import WorldSwitcher from '../components/worlds/WorldSwitcher';
import { use3D } from '../lib/gpu';
import { useDocumentTitle } from '../lib/hooks';
import { wayOut } from '../components/worlds/worlds';
import { outsideOf, setOutside } from '../runtime/imperial/outsideState';
import { duelLoader } from '../runtime/imperial/spar';

const Interior = lazy(() => import('../runtime/imperial/Interior.jsx'));
const loadDeck = () => import('../components/universe/aboard/tourDeck');
// who the Destroyer fights from its stations: a side of the galaxy's own battles and its models
const loadFoes = () => import('../components/galaxy/shared/capital');
// the Seven Forms duel at the training room's console, lent unless the address has `?nospar` (runtime/imperial/spar);
// its code loads when E is pressed there
const loadDuel = () => import('../components/universe/duel/roomDuel');
const Inside = lazy(() => import('../components/deathstar/inside/Inside.jsx'));

// Where the boarded Destroyer is (`&at=<system>`, the galaxy's boarding link):
// the first Destroyer the system keeps, its world and its sun as the galaxy
// draws them, handed to the decks' windows (runtime/imperial/outsideState).
const destroyerIn = (node) => {
  if (!node || typeof node !== 'object') return null;
  if (node.kind === 'destroyer') return node;
  for (const child of Array.isArray(node) ? node : Object.values(node)) {
    const found = destroyerIn(child);
    if (found) return found;
  }
  return null;
};
async function placeShip(id) {
  const [{ systemById }, { LOOKS }] = await Promise.all([import('../components/galaxy/systems'), import('../components/galaxy/bodies')]);
  const system = systemById(id);
  if (!system) return setOutside(null);
  const ship = destroyerIn(system.pieces ?? system);
  const look = LOOKS[system.body?.look];
  // (a Destroyer that circles its world has no fixed spot: it is taken on its circle, abeam)
  const at = ship?.at ?? (ship ? [ship.radius ?? 120, ship.height ?? 20, 0] : [0, 30, 160]);
  setOutside(outsideOf({ ship: { at, yaw: ship?.yaw ?? 0 }, body: system.body, sun: system.suns?.[0]?.dir, swatch: look?.swatch, air: look?.atmo?.color }));
}

// Aboard the Death Star: both battle stations walked room by room, a world
// of its own on the runtime (../components/deathstar/inside/). Reached from
// the Death Star, the galaxy, the command palette, or this address.
export default function DeathStarInsidePage() {
  const { pathname, search } = useLocation();
  const query = new URLSearchParams(search);
  const destroyer = query.get('ship') === 'destroyer';
  const start = query.get('view');
  const at = destroyer ? query.get('at') : null;
  // (the decks open once they know where the ship is: a link with no system keeps the tour's own orbit)
  const [placed, setPlaced] = useState(at ? null : '');
  useEffect(() => {
    let live = true;
    const done = () => live && setPlaced(at ?? '');
    if (at) placeShip(at).then(done, done);
    else setOutside(null);
    return () => {
      live = false;
      setOutside(null);
    };
  }, [at]);
  const ready = placed === (at ?? '');
  const station = query.get('station'); // (a capital-ship station to board at: command, holo, gunnery or hangar)
  const title = destroyer ? 'Aboard the Star Destroyer' : 'Aboard the Death Star';
  const way = wayOut(pathname); // (the way out, by the view the visitor keeps: lib/words)
  useDocumentTitle(title);
  const navigate = useNavigate();
  const three = use3D();
  const worldMenu = useWorldMenu({ enabled: destroyer && three.on });
  const back = () => navigate('/deathstar');
  return (
    <div className="relative">
      <div className="pt-[var(--nav-h)]">
        {three.on ? (
          <Suspense fallback={<div style={{ height: 'calc(100svh - var(--nav-h, 64px))', background: '#07080a' }} aria-hidden="true" />}>
            {!destroyer ? (
              <Inside mode="page" onExit={back} />
            ) : ready ? (
              <Interior
                loadDeck={loadDeck}
                loadFoes={loadFoes}
                loadDuel={duelLoader(search, loadDuel)}
                system={query.get('system') ?? undefined}
                war={query.get('war') ?? undefined}
                against={query.get('against') ?? undefined}
                key={`${start}|${station}`}
                start={start}
                station={station}
                onLeave={back}
                onMenu={worldMenu.openMenu}
                way={way}
              />
            ) : null}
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
      {destroyer && three.on && (
        <WorldMenu
          menu={worldMenu}
          title="Imperial Star Destroyer"
          sub="Command deck & fleet tour"
          where="starwars"
          chip={false}
          ways={[
            { label: way.label, note: way.to.startsWith('/universe') ? 'Return to the universe map' : 'Return to the classic site', run: () => navigate(way.to) },
            { label: 'Back to the Death Star', note: 'Return to the Death Star page', run: back },
          ]}
        />
      )}
      <section className="shell relative z-10 py-10 md:py-14" aria-label={title}>
        <p className="eyebrow">Star Wars · {destroyer ? 'Imperial Star Destroyer' : 'The Death Star'}</p>
        <p className="lead mt-3 max-w-[62ch]">
          {destroyer ? (
            <>Command the Star Destroyer from her bridge helm or tactical hologram table, track the battle outside in real time, launch TIE squadrons or fly out of the ventral hangar bay yourself, and walk or switch straight between the bridge, gunnery, flight control, training room and hangar.</>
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
