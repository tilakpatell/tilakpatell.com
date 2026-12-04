import { useEffect, useLayoutEffect, useRef } from 'react';
import { SPAN, createShipView } from './shipView';

// The ship on the nav map, the real one (shipView.js: the ship you fly, as
// you've fitted it), on a small canvas over the stage where NavChart.jsx
// has its ring and its shadow. It rides a little over the chart's plane.
//
// <ShipModel look x y length angle pitch bank driving onFail />
//   look: { kind, build, loadout }, whose ship and what's on it
//   x, y: where its middle is on the stage, in px; length: how long it's
//   drawn; angle: the way its nose points on the page before the chart is
//   tipped, in degrees (shipShapes.js's planeAngle); pitch: the chart's;
//   bank: its lean; onFail(): no WebGL here, so the chart draws its outline

const STEP = Math.PI / 180; // (drawn again for a turn of a degree)
const near = (v, step) => Math.round(v / step) * step;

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
  // (a canvas of its own each time it's made: one whose context was let go can't be given another)
  useLayoutEffect(() => {
    const canvas = document.createElement('canvas');
    ref.current.append(canvas);
    const v = createShipView(canvas);
    view.current = v;
    if (v) {
      v.size(now.current.box);
      v.pose(now.current.pose);
      v.show(now.current.look);
    } else failed.current?.();
    return () => {
      view.current = null;
      v?.dispose();
      canvas.remove();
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
