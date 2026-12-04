import { useLayoutEffect, useState } from 'react';
import { stageFrame } from './stage';

// The nav map's stage, measured: the chart's box on the page and what floats
// over it (the dialog's header and filters along its top, the side panel
// down its right, the bar at its foot), so the chart is fitted to the part
// left clear and no name is put under a panel. On a phone nothing floats:
// the stage is a box of its own over the panel, and the frame is all of it.
// Measured again when the map switches panels or any of its boxes resize.
//
// useStageFrame(boxRef, mode, wide) → { frame, covers }
//   frame: stage.js's stageFrame, in the page's pixels; covers: the boxes of
//   what's over the stage, [{ x0, y0, x1, y1 }], from its top-left

const TOPS = '.navmap-head, .navmap-filters';
const SIDES = '.navmap-side';
const FOOTS = '.navmap-bar';
const START = { frame: stageFrame(), covers: [] };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function useStageFrame(boxRef, mode, wide) {
  const [stage, setStage] = useState(START);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const root = el.closest('.navmap-frame') ?? el.parentElement;
    const over = (sel, b) =>
      [...(root?.querySelectorAll(sel) ?? [])]
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top)
        .map((r) => ({ x0: Math.round(r.left - b.left), y0: Math.round(r.top - b.top), x1: Math.round(r.right - b.left), y1: Math.round(r.bottom - b.top) }));
    const measure = () => {
      const b = el.getBoundingClientRect();
      const w = Math.round(b.width);
      const h = Math.round(b.height);
      if (!w || !h) return;
      const tops = over(TOPS, b);
      const sides = over(SIDES, b);
      const top = Math.max(0, ...tops.map((r) => r.y1));
      const right = Math.max(0, ...sides.map((r) => w - r.x0));
      const next = {
        frame: stageFrame({ w, h }, { top, right }),
        // (the header's strip whole: a name between its title and its buttons would read as one of them)
        covers: [...(top ? [{ x0: 0, y0: 0, x1: w, y1: top }] : []), ...sides, ...over(FOOTS, b)],
      };
      setStage((was) => (same(was, next) ? was : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const e of root?.querySelectorAll(`${TOPS}, ${SIDES}, ${FOOTS}`) ?? []) ro.observe(e);
    return () => ro.disconnect();
  }, [boxRef, mode, wide]);
  return stage;
}
