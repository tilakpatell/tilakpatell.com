import { Suspense, lazy, useCallback } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import RmWorld from '../components/rickmorty/world/RmWorld';
import { planetPage } from '../components/rickmorty/world/planetMode';
import { isBigPlanet } from '../components/rickmorty/world/dimensions/destinations';
import { homeLink } from '../components/rickmorty/adventure/ways';
import WorldSwitcher from '../components/worlds/WorldSwitcher';
import RmEarnNote from '../components/rickmorty/RmEarnNote';
import HangarAboard from '../components/hangar/HangarAboard';
import { useHangarAboard } from '../components/hangar/useHangarAboard';
import { crewById } from '../components/universe/crews';
import { WorldMenu, useWorldMenu } from '../components/universe/shared/menu';
import { useDocumentTitle } from '../lib/hooks';
import { wayOut } from '../components/worlds/worlds';

// (a big planet is the galaxy's surface engine: its code comes only for one)
const RmSurface = lazy(() => import('../components/rickmorty/planets/RmSurface'));

// A planet of the universe map's Rick and Morty sector, landed on. A big one
// (destinations.js's BIG) is a whole world on the galaxy's surface engine
// (../components/rickmorty/planets/RmSurface.jsx): the cruiser sets down,
// and taking off again is the way back to space. The rest go straight into
// C-137's game, started there (../components/rickmorty/world/planetMode.js),
// with the planet's portal back out to the ship. Only the sector's ten
// planets; anything else under /c-137/ (but the Citadel, a route of its own)
// is C-137.
export default function RmPlanet() {
  const way = wayOut(useLocation().pathname); // (the way out, by the view the visitor keeps)
  const { planet } = useParams();
  const { state } = useLocation();
  const page = planetPage(planet, state?.from);
  useDocumentTitle(page?.name ?? 'Dimension C-137');
  const navigate = useNavigate();
  // the Hangar, its door the world's own (the chip on a small planet, the
  // button on a big one); on a big one C is the foot's block, so only H opens it
  const aboard = useHangarAboard('cruiser');
  // a small planet's menu, every world's (universe/shared/menu.js); a big one wears the ground's own (RmSurface)
  const menu = useWorldMenu({ enabled: !aboard.yard.yard && Boolean(page) && !isBigPlanet(page.id) });
  const space = page?.space;
  // (out to space in the planet's place in the history, so Back from the map doesn't land him on it again)
  const leave = useCallback(() => navigate(space, { replace: true }), [navigate, space]);
  if (!page) return <Navigate to="/c-137" replace />;
  const big = isBigPlanet(page.id);
  // (a planet walked into has its Home in the HUD; a whole world's is here)
  const home = big ? homeLink(page) : null;
  return (
    <div className="relative">
      <h1 className="sr-only">{page.name}</h1>
      {big ? (
        <Suspense fallback={<div className="min-h-[70svh]" data-loading-fallback aria-busy="true" />}>
          <RmSurface id={page.id} landingShip={state?.ship} onLeave={leave} frozen={aboard.yard.yard} onHangar={aboard.open} skillFx={aboard.fx} />
        </Suspense>
      ) : (
        <RmWorld start={page.id} space={space} onLeave={leave} frozen={aboard.yard.yard} onHangar={aboard.open} menu={menu} cruiser={aboard.stats} />
      )}
      {!big && <WorldMenu menu={menu} title={page.name} sub="The Rick and Morty sector" where="rickmorty" chip={false} ways={[{ label: 'Back to space', note: 'the cruiser, parked by the planet', run: leave }]} />}
      <HangarAboard yard={aboard.yard} tab={aboard.tab} onTab={aboard.setTab} shipName={crewById('cruiser')?.ship ?? ''} doorAt=".rm-hangar-btn" crewKey={!big} />
      <RmEarnNote note={aboard.yard.yardNote} />
      <section className="shell relative z-10 py-10 md:py-14" aria-label={`About ${page.name}`}>
        <p className="eyebrow">The Rick and Morty sector</p>
        <p className="lead mt-3 max-w-[62ch]">
          {page.note} {big ? 'Get back in the cruiser and take off, and you’re out in space again, parked by the planet.' : 'Step back through its portal and you’re out in space again, parked by the planet.'}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to={space} replace className="btn btn-primary">
            Back to space
          </Link>
          {home && (
            <Link to={home.to} state={home.state} className="btn btn-ghost">
              {home.label}
            </Link>
          )}
          <Link to={way.to} className="btn btn-ghost">
            {way.label}
          </Link>
        </div>
        <WorldSwitcher className="mt-8" />
      </section>
    </div>
  );
}
