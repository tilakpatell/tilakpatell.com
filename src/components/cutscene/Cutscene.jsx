import { Suspense, lazy, useEffect, useRef, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import ErrorBoundary from '../ErrorBoundary';
import { addressNow, isMapPath } from '../../lib/view';
import { handheld } from '../../lib/handheld';
import { cutscene, endCutscene, onCutscene } from './store';
import { returned } from './returned';
import './cutscene.css';

// The entry cutscene’s host, mounted once by the shell beside the way cover: nothing until
// ./store.js has a scene, then the overlay (./Scene.jsx). The overlay, the HUD kit's prompts and
// hud.css are fetched ahead while the universe map is up on a bigger screen, the only place a
// scene starts from, so they're here by the dive; the shell (and every phone) never takes them.
// Until they are, the scene's colour stands in, as the overlay's own first frame is; a file
// that won't come ends the scene, so the way in goes on without it. A scene whose address comes
// back to the page it was played from ends here (./returned.js).
const loadScene = () => import('./Scene.jsx');
const Scene = lazy(loadScene);

function Ended({ id }) {
  useEffect(() => endCutscene(id), [id]);
  return null;
}

export default function Cutscene() {
  const scene = useSyncExternalStore(onCutscene, cutscene, cutscene);
  const { pathname } = useLocation();
  const map = isMapPath(pathname);
  // a scene come back to where it was played (Back, before the world was up) ends at once, whether
  // its overlay has mounted or not: it can mount after the Back, and never see the address leave
  const track = useRef(null);
  useEffect(() => {
    const look = (popped = false) => {
      const r = returned(track.current, { id: scene?.id ?? null, from: scene?.from ?? null, pathname: popped ? (addressNow() ?? pathname) : pathname, popped });
      track.current = r.track;
      if (r.end) endCutscene(scene.id);
    };
    look();
    // (and the window's own step back: React's location may never have shown the world's address)
    const popped = () => look(true);
    window.addEventListener('popstate', popped);
    return () => window.removeEventListener('popstate', popped);
  }, [scene, pathname]);
  useEffect(() => {
    if (!map || handheld()) return undefined;
    const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 1500));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const id = idle(() => loadScene().catch(() => {}));
    return () => cancel(id);
  }, [map]);
  if (!scene) return null;
  return (
    <ErrorBoundary key={scene.id} fallback={<Ended id={scene.id} />}>
      <Suspense fallback={<div className="cutscene" style={{ background: scene.colour }}><div className="cutscene-stage" /></div>}>
        <Scene key={scene.id} scene={scene} />
      </Suspense>
    </ErrorBoundary>
  );
}
