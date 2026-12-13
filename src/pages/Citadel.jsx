import { Suspense, lazy } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import WorldSwitcher from '../components/worlds/WorldSwitcher';
import { citadelOut } from '../components/rickmorty/adventure/ways';
import { useDocumentTitle } from '../lib/hooks';
import RmEarnNote from '../components/rickmorty/RmEarnNote';
import HangarAboard from '../components/hangar/HangarAboard';
import { useHangarAboard } from '../components/hangar/useHangarAboard';
import { crewById } from '../components/universe/crews';
import { WorldMenu, useWorldMenu } from '../components/universe/shared/menu';
import '@fontsource/orbitron/600.css';
import '@fontsource/orbitron/800.css';
import { wayOut } from '../components/worlds/worlds';

const CitadelWorld = lazy(() => import('../components/rickmorty/citadel/CitadelWorld'));

// The Citadel of Ricks, inside: the walkable concourse and its five scenes
// (../components/rickmorty/citadel/), reached from the C-137 page, Rick's
// garage portal, the command palette, or by flying into the Citadel on the
// universe map. The way out goes back where you came from: to space beside it
// if that was the map (Universe.jsx says so in the router's state), else home
// to C-137's garage, by its portal; and the page says which it's part of.
export default function Citadel() {
  const way = wayOut(useLocation().pathname); // (the way out, by the view the visitor keeps)
  useDocumentTitle('The Citadel of Ricks');
  const navigate = useNavigate();
  const state = useLocation().state;
  const fromMap = state?.from === 'universe' || state?.from === 'curve';
  const out = citadelOut(state);
  // the Hangar, its door the concourse's chip: H, or C on the crew
  const aboard = useHangarAboard('cruiser');
  // the menu every world has (universe/shared/menu.js): your crew, your cargo, the ways on; not over the Hangar
  const menu = useWorldMenu({ enabled: !aboard.yard.yard });
  const leave = () => navigate(out.to, { state: out.state });
  return (
    <div className="relative">
      <div className="pt-[var(--nav-h)]">
        <Suspense fallback={<div className="shire-stage" aria-hidden="true" />}>
          <CitadelWorld onLeave={leave} leaveLabel={out.label} frozen={aboard.yard.yard} onHangar={aboard.open} menu={menu} />
        </Suspense>
      </div>
      <HangarAboard yard={aboard.yard} tab={aboard.tab} onTab={aboard.setTab} shipName={crewById('cruiser')?.ship ?? ''} doorAt=".rm-hangar-btn" />
      <RmEarnNote note={aboard.yard.yardNote} />
      <WorldMenu menu={menu} title="The Citadel of Ricks" sub={fromMap ? 'The Rick and Morty sector' : 'Dimension C-137'} where="rickmorty" chip={false} ways={[{ label: out.label, run: leave }]} />
      <section className="shell relative z-10 py-10 md:py-14" aria-label="About the Citadel">
        <p className="eyebrow">{fromMap ? 'The Rick and Morty sector' : 'Dimension C-137'}</p>
        <p className="lead mt-3 max-w-[62ch]">A city of Ricks, hidden where no Rick can find it, except all of them. Round up the day care’s Mortys, stack wafers at Simple Rick’s, face the Council, vote in the election, and get out before Candidate Morty’s Cop Ricks find you.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to={out.to} state={out.state} className="btn btn-primary">
            {out.label}
          </Link>
          <Link to={way.to} className="btn btn-ghost">
            {way.label}
          </Link>
        </div>
        <p className="mt-6 max-w-[62ch] text-sm text-muted">
          The Citadel’s people were made for this site with Meshy. The props in Simple Rick’s and the Council’s chamber are from{' '}
          <a href="https://kenney.nl/assets/space-station-kit" target="_blank" rel="noopener noreferrer">
            Kenney’s Space Station Kit
          </a>{' '}
          (CC0); everything else is drawn in code.
        </p>
        <WorldSwitcher className="mt-8" />
      </section>
    </div>
  );
}
