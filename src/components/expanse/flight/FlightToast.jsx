import { useSyncExternalStore } from 'react';
import { Toast } from '../../../runtime/hud';
import { listen as onLife, news } from './lifeNews';
import { eventNow, listen as onEvent } from './eventNews';
import { newestToast } from './flightToast';

// The flight's one toast, top centre under the top row (the kit's): the
// page's, the life's news and an event as it starts, the newest of them
// (./flightToast.js). A part of its own, so FlightHud calls no hook.
export default function FlightToast({ toast }) {
  const life = useSyncExternalStore(onLife, news, () => null);
  const event = useSyncExternalStore(onEvent, eventNow, () => null);
  return <Toast toast={newestToast({ toast, life, event })} className="fly-toast" />;
}
