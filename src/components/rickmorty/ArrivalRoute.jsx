import { Suspense, useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Outlet, useLocation } from 'react-router-dom';
import { use3D } from '../../lib/gpu';
import { byId } from '../universe/shared/places';
import CruiserArrival from './CruiserArrival';
import { GroundArrival } from './arrivalContext';

function Approach({ place, state }) {
  const [status, report] = useState('loading');
  const [finished, finish] = useState(false);
  const done = useCallback(() => finish(true), []);
  const showing = !finished && status !== 'flat';
  const context = useMemo(() => ({ showing, report }), [showing]);
  return (
    <GroundArrival.Provider value={context}>
      <div inert={showing || undefined}>
        <Suspense fallback={null}><Outlet /></Suspense>
      </div>
      {showing && createPortal(<CruiserArrival
        place={place}
        ship={state?.ship}
        portal={state?.from === 'c137' || state?.arrive === 'garage'}
        crash={state?.approach === 'crash'}
        ready={status === 'live'}
        onDone={done}
      />, document.body)}
    </GroundArrival.Provider>
  );
}

export default function ArrivalRoute() {
  const { pathname, state } = useLocation();
  const { on } = use3D();
  const place = pathname.split('/')[2] || 'c137';
  const known = place === 'c137' || place === 'citadel' || byId(place)?.kind === 'moon';
  if (!on || !known || state?.arrive === 'station') return <Outlet />;
  return <Approach key={pathname} place={place} state={state} />;
}
