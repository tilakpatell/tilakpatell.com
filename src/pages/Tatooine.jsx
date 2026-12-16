import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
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
    import('../tatooine/world/world').then(({ createTatooineWorld }) =>
      createTatooineWorld({ canvas: canvas.current, view: viewFrom(new URLSearchParams(first.current)) }).then((w) => {
        if (gone) w.dispose();
        else world = w;
      }),
    );
    return () => {
      gone = true;
      world?.dispose();
    };
  }, []);
  return (
    <canvas
      ref={canvas}
      aria-label="Tatooine"
      style={{ position: 'fixed', inset: 0, zIndex: 40, width: '100vw', height: '100vh', display: 'block', touchAction: 'none' }}
    />
  );
}
