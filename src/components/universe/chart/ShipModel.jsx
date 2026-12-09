import { useEffect, useLayoutEffect, useRef } from 'react';
import { SPAN, keptShipView } from './shipView';

// The ship on the nav map, the real one (shipView.js: the ship you fly, as
// you've fitted it), on a small canvas over the stage where NavChart.jsx
// has its ring and its shadow. It rides a little over the chart's plane.
// The canvas is the page's one ship view (shipView.js's keptShipView), put
// in this box once the chart has painted its first frame and taken out
// again as the map shuts, never let go: a context made for every opening
// compiled every shader again, and the map waited on it.
//
// <ShipModel look x y length angle pitch bank driving onFail />
//   look: { kind, build, loadout }, whose ship and what's on it
//   x, y: where its middle is on the stage, in px; length: how long it's
//   drawn; angle: the way its nose points on the page before the chart is
//   tipped, in degrees (shipShapes.js's planeAngle); pitch: the chart's;
//   bank: its lean; onFail(): no WebGL here, so the chart draws its outline

const STEP = Math.PI / 180; // (drawn again for a turn of a degree)
const near = (v, step) => Math.round(v / step) * step;
// (after the next paint: the stage, its names and the panel are up first, the ship a frame after them)
const afterPaint = (fn) => {
  let t = 0;
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f) => setTimeout(f, 16);
  const unraf = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout;
  const r = raf(() => {
    t = setTimeout(fn, 0);
  });
  return () => {
    unraf(r);
    clearTimeout(t);
  };
};

export default function ShipModel({ look, x, y, length, angle = 0, pitch = 0, bank = 0, driving = false, onFail = null }) {
  const ref = useRef(null);
  const view = useRef(null);
  const failed = useRef(onFail);
  failed.current = onFail;
  const box = Math.max(16, Math.ceil(length / SPAN));
  const a = near((angle * Math.PI) / 180, STEP);
  const p = near(pitch, 0.01);
  const b = near(bank, 0.02);
  const { kind, build, loadout } = look;
  const now = useRef(null);
  now.current = { box, pose: { angle: a, pitch: p, bank: b, driving }, look: { kind, build, loadout } };
  useEffect(() => {
    const host = ref.current;
    let canvas = null;
    const stop = afterPaint(() => {
      const kept = keptShipView();
      if (!kept || !host) {
        if (!kept) failed.current?.();
        return;
      }
      ({ canvas } = kept);
      host.append(canvas);
      view.current = kept.view;
      kept.view.size(now.current.box);
      kept.view.pose(now.current.pose);
      kept.view.show(now.current.look);
    });
    return () => {
      stop();
      view.current = null;
      // (kept for the next opening: only taken out of this box, and only if it's still in it)
      if (canvas && canvas.parentElement === host) canvas.remove();
    };
  }, []);
  useEffect(() => {
    view.current?.show({ kind, build, loadout });
  }, [kind, build, loadout]);
  useLayoutEffect(() => {
    view.current?.size(box);
  }, [box]);
  useLayoutEffect(() => {
    view.current?.pose({ angle: a, pitch: p, bank: b, driving });
  }, [a, p, b, driving]);
  return <div ref={ref} className="navmap-ship3d" aria-hidden="true" style={{ left: `${+(x - box / 2).toFixed(2)}px`, top: `${+(y - box / 2).toFixed(2)}px`, width: `${box}px`, height: `${box}px` }} />;
}
