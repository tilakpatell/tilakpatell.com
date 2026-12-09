import { useLayoutEffect, useState } from 'react';
import { HOUSE_INK, chartInk } from './ink';

// The chart's colours, read off the stylesheet: navmap.css's --chart-accent
// and --chart-ground as the chart's box has them (the flight menu's dress,
// the HUD's skin, or neither: the house's blue), and read again when the
// skin on <html> (HudShift.jsx's data-hud-skin) or the menu's dress changes.
// A colour in a stylesheet's own words that ink.js can't read (a
// color-mix(), a name) goes through a canvas's fillStyle first, which gives
// back every colour it knows as #rrggbb or rgba(…).
//
// useChartInk(box) → ink.js's chartInk: box is the chart's ref

const UNSET = '#010203'; // (what a fillStyle keeps when it's handed a colour it doesn't know)

export function useChartInk(box) {
  const [ink, setInk] = useState(HOUSE_INK);
  useLayoutEffect(() => {
    const el = box.current;
    const view = el?.ownerDocument?.defaultView;
    if (!el || typeof view?.getComputedStyle !== 'function') return undefined;
    const doc = el.ownerDocument;
    const g = doc.createElement('canvas').getContext?.('2d') ?? null;
    const plain = (css) => {
      const v = css.trim();
      if (!v || !g) return v;
      g.fillStyle = UNSET;
      g.fillStyle = v;
      const out = String(g.fillStyle);
      return out === UNSET && v !== UNSET ? v : out;
    };
    let key = null;
    const read = () => {
      const style = view.getComputedStyle(el);
      const accent = plain(style.getPropertyValue('--chart-accent'));
      const ground = plain(style.getPropertyValue('--chart-ground'));
      if (`${accent}|${ground}` === key) return;
      key = `${accent}|${ground}`;
      setInk(chartInk({ accent, ground }));
    };
    read();
    if (typeof view.MutationObserver !== 'function') return undefined;
    const watch = new view.MutationObserver(read);
    watch.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-hud-skin'] });
    const dress = el.closest('[data-dress]');
    if (dress) watch.observe(dress, { attributes: true, attributeFilter: ['data-dress'] });
    return () => watch.disconnect();
  }, [box]);
  return ink;
}
