import { useEffect, useRef } from 'react';

// The 3D jump's canvas, over everything. `scene` is the scene module, already
// loaded (see load.js). A fresh canvas each time it starts: a WebGL context
// that has been let go can’t be had again from the same element. `ride` is
// set once per jump (App’s Lightspeed keeps it), so the jump hangs on its
// look, not on the object, and a new render never starts it again.
export default function Hyperspace3D({ scene, entry, from = 0, ride = null, onPeak, onExit, onDone, onFail }) {
  const look = ride?.look ?? null;
  const cbs = useRef({ onPeak, onExit, onDone, onFail });
  cbs.current = { onPeak, onExit, onDone, onFail };

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.className = 'hyperspace-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    const uncover = () => delete document.documentElement.dataset.intro;
    let jump = null;
    try {
      jump = scene.run(canvas, {
        entry,
        from,
        ride: look ? { look } : null,
        uncover,
        onPeak: () => cbs.current.onPeak?.(),
        onExit: () => cbs.current.onExit?.(),
        onDone: () => cbs.current.onDone?.(),
        onFail: () => cbs.current.onFail?.(),
      });
    } catch (err) {
      if (import.meta.env.DEV) console.error('[hyperspace] 3D failed', err);
      canvas.remove();
      // after this render, so the parent can swap in the 2D version
      queueMicrotask(() => cbs.current.onFail?.());
      return undefined;
    }
    return () => {
      jump.stop();
      canvas.remove();
      if (entry) uncover();
    };
  }, [scene, entry, from, look]);

  return null;
}
