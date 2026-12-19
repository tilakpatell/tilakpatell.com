import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import ModelCredits from '../components/ModelCredits';
import { loadEngine } from '../lib/physics/engine.js';
import { viewFrom } from '../tatooine/world/view';

// Tatooine, the standalone example world (src/tatooine/): a page that is the
// world's canvas and nothing else. Phones never reach it (handheld/rules.js).
export default function Tatooine() {
  const canvas = useRef(null);
  // (the address's query, after the hash: the site routes by its hash)
  const { search } = useLocation();
  const first = useRef(search);
  useEffect(() => {
    let world = null;
    let gone = false;
    // a tick later, so a mount that is undone at once (React's development
    // mode mounts twice) never starts a second world on the same canvas
    const start = setTimeout(() => {
      Promise.all([
        import('../tatooine/world/world'),
        import('../lib/three/livePathTracer.js'),
        import('../lib/three/hybridReflections.js'),
        import('../lib/three/webgpuParity.js'),
      ]).then(([{ createTatooineWorld }, livePathTracer, hybridReflections, webgpuParity]) =>
        // Rapier physics + Wave-1 RT/PT core handed in here: Tatooine's import fence keeps packages & src/lib/three out of src/tatooine
        createTatooineWorld({
          canvas: canvas.current,
          view: viewFrom(new URLSearchParams(first.current)),
          physicsEngine: loadEngine,
          rtPtCore: { livePathTracer, hybridReflections, webgpuParity },
          search: first.current || window.location.search || window.location.hash,
        }).then((w) => {
          if (gone) w.dispose();
          else world = w;
        }),
      );
    }, 0);
    return () => {
      gone = true;
      clearTimeout(start);
      world?.dispose();
    };
  }, []);
  // (the scanned models' makers, as their CC BY licences ask: one line at the foot)
  return (
    <>
      <canvas
        ref={canvas}
        aria-label="Tatooine"
        style={{ position: 'fixed', inset: 0, zIndex: 40, width: '100vw', height: '100vh', display: 'block', touchAction: 'none' }}
      />
      <div style={{ position: 'fixed', left: 16, right: 64, bottom: 16, zIndex: 41, fontSize: 12, opacity: 0.8 }}>
        <ModelCredits where="tatooine" line />
      </div>
    </>
  );
}
