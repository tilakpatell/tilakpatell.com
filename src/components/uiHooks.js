import { useEffect, useRef } from 'react';
import { fitTitles } from './fitTitles';
import { onceVisible } from '../lib/observe';

// Marks the element with data-<attr>="true" the first time it is seen.
// Set directly on the DOM so it costs no React re-render.
export function useOnceVisible(attr = 'in') {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    return onceVisible(el, () => {
      el.dataset[attr] = 'true';
    });
  }, [attr]);
  return ref;
}

const pendingTitles = new Set();
function measureTitles() {
  fitTitles(pendingTitles);
  pendingTitles.clear();
}

// A big title shrinks only as far as it must for its longest word to fit its
// column, instead of breaking the word in two (Albuquerqu / e). It is measured,
// so a title that already fits keeps its size exactly; it checks again when the
// column changes width and once the fonts have loaded.
export function useFitTitle() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const title = { element: el, width: 0 };
    let alive = true;
    const later = () => {
      if (!alive) return;
      if (!pendingTitles.size) requestAnimationFrame(measureTitles);
      pendingTitles.add(title);
    };
    const again = () => {
      title.width = 0;
      later();
    };
    const ro = new ResizeObserver(later);
    ro.observe(el.parentElement);
    // ResizeObserver's initial report already supplies the first measure.
    if (document.fonts?.status !== 'loaded') document.fonts?.ready.then(again);
    return () => {
      alive = false;
      ro.disconnect();
      pendingTitles.delete(title);
    };
  }, []);
  return ref;
}

// Schedules a one-shot timer on a ref, replacing any pending timeout first.
export function resetAfter(timerRef, fn, ms = 2000) {
  clearTimeout(timerRef.current);
  timerRef.current = setTimeout(fn, ms);
  return () => clearTimeout(timerRef.current);
}
