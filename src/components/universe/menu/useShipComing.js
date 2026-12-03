import { useEffect, useState } from 'react';
import { onShipState, shipComing, shipState } from '../../../lib/shipReady';

// Whether the ship picked is still coming in on the map (lib/shipReady: its
// own model over the stand-in, its pictures sent, its shaders made), for the
// flight menu to say so after a change of ship. False with no map drawing.
//   useShipComing(kind) → bool
export function useShipComing(kind) {
  const [state, setState] = useState(shipState);
  useEffect(() => {
    setState(shipState());
    return onShipState(setState);
  }, []);
  return shipComing(state, kind);
}
