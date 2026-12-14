import { useCallback, useState } from 'react';
import { local } from '../../lib/hooks';
import { CONTROLS_KEY, readControls } from './controls';
import { setMarkersNow } from './finding';

// The flight settings (controls.js), kept between visits: the page's, so the
// map's scene and the flight menu's Settings tab read and change the one.
//   useControls() → [controls, setControls]
export function useControls() {
  const [controls, setState] = useState(() => {
    const first = readControls(local.get(CONTROLS_KEY));
    setMarkersNow(first.markers); // (the places' tags read the mode from here each frame: finding.js)
    return first;
  });
  const setControls = useCallback((c) => {
    const next = readControls(c);
    setState(next);
    setMarkersNow(next.markers);
    local.set(CONTROLS_KEY, next);
  }, []);
  return [controls, setControls];
}
