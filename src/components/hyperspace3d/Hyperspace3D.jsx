import { useEffect, useRef } from 'react';

// The 3D jump, over everything. `scene` is the scene module, already loaded
// (see load.js); its canvas is the scene’s own, kept between jumps with its
// renderer (scene.js’s stage), put on the page as a jump runs. `ride` is
// set once per jump (App’s Lightspeed keeps it), so the jump hangs on its
// look, not on the object, and a new render never starts it again. `tunnel`
// and `seed` say which tunnel and which trip (tunnelStage.js's TUNNELS; the
// blue hyperspace when none is named or it is not here).
export default function Hyperspace3D({ scene, entry, from = 0, ride = null, tunnel = null, seed = 0, onPeak, onExit, onDone, onFail }) {
  const look = ride?.look ?? null;
  const cbs = useRef({ onPeak, onExit, onDone, onFail });
  cbs.current = { onPeak, onExit, onDone, onFail };

  useEffect(() => {
    const uncover = () => delete document.documentElement.dataset.intro;
    let jump = null;
    try {
      jump = scene.run({
        entry,
        from,
        ride: look ? { look } : null,
        tunnel,
        seed,
        uncover,
        onPeak: () => cbs.current.onPeak?.(),
        onExit: () => cbs.current.onExit?.(),
        onDone: () => cbs.current.onDone?.(),
        onFail: () => cbs.current.onFail?.(),
      });
    } catch (err) {
      if (import.meta.env.DEV) console.error('[hyperspace] 3D failed', err);
      // after this render, so the parent can swap in the 2D version
      queueMicrotask(() => cbs.current.onFail?.());
      return undefined;
    }
    return () => {
      jump.stop();
      if (entry) uncover();
    };
  }, [scene, entry, from, look, tunnel, seed]);

  return null;
}
