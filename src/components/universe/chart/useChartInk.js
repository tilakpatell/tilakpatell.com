import { useLayoutEffect, useState } from 'react';
import { INK_DEFAULT, inkOf } from './paint';

// The chart's ink (paint.js's inkOf: navmap.css's --nm-chart-*, the HUD's
// skin's colours where it wears one), read off the chart's box as the map
// opens and again when the skin on <html> (HudShift.jsx's data-hud-skin) or
// the flight menu's dress changes: not at every painting, which was a style
// read each time, and a painting each render to go with it. The same ink
// read again is the same object, so nothing is painted for it.
//
// useChartInk(box) → inkOf's ink; box is the chart's ref

export function useChartInk(box) {
  const [ink, setInk] = useState(INK_DEFAULT);
  useLayoutEffect(() => {
    const el = box.current;
    const view = el?.ownerDocument?.defaultView;
    if (!el || typeof view?.getComputedStyle !== 'function') return undefined;
    let key = null;
    const read = () => {
      const style = view.getComputedStyle(el);
      const next = inkOf((name) => style.getPropertyValue(name));
      const k = JSON.stringify(next);
      if (k === key) return;
      key = k;
      setInk(next);
    };
    read();
    if (typeof view.MutationObserver !== 'function') return undefined;
    const watch = new view.MutationObserver(read);
    watch.observe(el.ownerDocument.documentElement, { attributes: true, attributeFilter: ['data-hud-skin'] });
    const dress = el.closest('[data-dress]');
    if (dress) watch.observe(dress, { attributes: true, attributeFilter: ['data-dress'] });
    return () => watch.disconnect();
  }, [box]);
  return ink;
}
