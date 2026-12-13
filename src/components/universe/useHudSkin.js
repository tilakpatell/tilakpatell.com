import { useEffect, useRef, useState } from 'react';
import { WORLD_SKIN, hudSkin, worldNear } from './hudSkin';

// The universe HUD's skin as the ship flies (hudSkin.js says which):
// where the ship is, read off the scene twice a second (a region is
// thousands of units across: half a second is soon enough to cross into
// one), the world it's in the region of kept between looks so the way out
// is a little past the way in. With no ship, the place the camera is at.
//
// useHudSkin({ ship, read }) → { skin, corners, world, dress }
//   read() → the scene's where() (whereNow.js), or null while there's none

const EVERY = 500;

export function useHudSkin({ ship, read }) {
  const [look, setLook] = useState(() => hudSkin({ ship, world: null }));
  const was = useRef(null);
  useEffect(() => {
    const tick = () => {
      let w = null;
      try {
        w = read();
      } catch {
        w = null; // (a scene coming up or going: no answer this time)
      }
      const world = !w ? null : w.ship ? worldNear(w.ship, was.current) : WORLD_SKIN[w.at] ? w.at : null;
      was.current = world;
      const next = hudSkin({ ship, world });
      setLook((prev) => (prev.skin === next.skin && prev.corners === next.corners && prev.world === next.world && prev.dress === next.dress ? prev : next));
    };
    tick();
    const t = setInterval(tick, EVERY);
    return () => clearInterval(t);
  }, [ship, read]);
  return look;
}
