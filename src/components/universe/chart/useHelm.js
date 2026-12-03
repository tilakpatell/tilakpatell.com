import { useCallback, useEffect, useRef, useState } from 'react';
import { shownLoop } from '../../../lib/shownLoop';
import { HELM, berthFor, helmCan, helmFrom, helmMoving, helmStep, helmTo, steerHeading } from './helm';

// The nav map's helm, wired to the page (the rules are helm.js's, tested in
// Node): W A S D or the arrows drive the ship across the chart, a click on
// the open chart sends it there, and when it has been at rest a moment the
// scene puts the ship where it stopped (`onMove`), parked at a place if it
// stopped beside one (`berth`). While it's driven, and until the scene's own
// word catches up, the chart draws the helm's ship; otherwise where()'s.
// Frames come from lib/shownLoop, only while it's under way, and only on a
// chart that's on the page: behind a phone's list the keys are the list's.
//
// useHelm({ boxRef, viewRef, frameRef, now, fence, places, berth, onMove })
//   boxRef: the chart's box (the loop runs while it's on screen)
//   viewRef, frameRef: the chart's view and frame, read each frame
//   now: where(), as the map last read it
//   fence(x, z) → false where the helm may not go
//   places() → [{ id, at, reach }]: what it can stop beside
//   berth(id, [x, z]) → the pose it parks in at that place, or null
//   onMove(pose, id | null) → whether the scene put the ship there
// → { ship, driving, why, sail([x, z]), flush() }
//   ship: the helm's { x, y, z, heading, speed, bank }, or null (draw where()'s)
//   driving: under way now; why: helm.js's helmCan (null when it can be driven)
//   sail: send it to a point; flush: put the ship where the helm is, now
//   (before a trip by a drive, and as the map closes)

const KEYS = { w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right' };
const HOLD = 1500; // (ms the helm's ship is kept on the chart after it's put there, while where() catches up)
const typing = (e) => e.target instanceof Element && e.target.matches('input, textarea, select, [contenteditable="true"]');
// (an arrow on a row of tabs, a choice or a slider is that control's own: the flight menu's tabs, where the map is its Map tab)
const steering = (e) => e.key.startsWith('Arrow') && e.target instanceof Element && Boolean(e.target.closest('[role="tablist"], [role="radiogroup"], [role="slider"], [role="listbox"], [role="menu"]'));

export function useHelm({ boxRef, viewRef, frameRef, now, fence = null, places = null, berth = null, onMove = null }) {
  const [ship, setShip] = useState(null);
  const helm = useRef(null); // the helm while it's driven, and after till the scene's word comes
  const dirty = useRef(false); // (driven somewhere the scene hasn't been told of)
  const held = useRef({ up: false, down: false, left: false, right: false });
  const loop = useRef(null);
  const last = useRef(0);
  const kept = useRef(null); // { until }: put there, held till where() agrees
  const live = useRef({});
  const why = helmCan(now);
  live.current = { now, why, fence, places, berth, onMove };

  const stop = () => {
    loop.current?.stop();
    loop.current = null;
  };
  const drop = useCallback(() => {
    stop();
    helm.current = null;
    kept.current = null;
    dirty.current = false;
    setShip(null);
  }, []);
  // the ship put where the helm is: at a place's own berth when it stopped beside one
  const flush = useCallback(() => {
    const h = helm.current;
    if (!h || !dirty.current) return;
    dirty.current = false;
    const { places: all, berth: park, onMove: move } = live.current;
    const frame = frameRef.current;
    const view = viewRef.current;
    const reach = frame && view ? (HELM.snap / frame.r) * view.range : 0;
    const id = all ? berthFor(h, all(), reach) : null;
    const at = (id && park?.(id, [h.x, h.z])) || null;
    const pose = at ? { x: at.x, y: at.y ?? h.y, z: at.z, heading: at.heading ?? h.heading } : { x: h.x, y: h.y, z: h.z, heading: h.heading };
    if (!move?.(pose, at ? id : null)) return drop();
    helm.current = { ...h, ...pose, speed: 0, bank: 0, goal: null };
    kept.current = { until: performance.now() + HOLD };
    setShip(helm.current);
  }, [drop, frameRef, viewRef]);

  const frame = useCallback(
    (t) => {
      const dt = Math.min(0.05, Math.max(0, (t - last.current) / 1000));
      last.current = t;
      const h = helm.current;
      const view = viewRef.current;
      if (!h || !view) return stop();
      const next = helmStep(h, { want: steerHeading(held.current, view.yaw), dt, range: view.range, fence: live.current.fence });
      if (next !== h) {
        if (next.x !== h.x || next.z !== h.z || next.heading !== h.heading) dirty.current = true;
        helm.current = next;
        setShip(next);
      }
      if (!helmMoving(next) && next.idle >= HELM.settle) {
        stop();
        flush();
      }
    },
    [flush, viewRef],
  );
  // the chart has gone from the page with the ship under way (a phone's list over it): it stops where it is, and is put there
  const rest = useCallback(() => {
    stop();
    held.current = { up: false, down: false, left: false, right: false };
    if (!helm.current) return;
    helm.current = { ...helm.current, speed: 0, bank: 0, goal: null };
    if (dirty.current) flush();
    else drop();
  }, [drop, flush]);
  const start = useCallback(() => {
    const { now: n, why: no } = live.current;
    if (no || !n?.ship) return false;
    // (only on a chart that's on the page: with a phone's list over it there's nothing to drive across, and no frame would come)
    if (!boxRef.current?.getClientRects().length) return false;
    if (!helm.current || kept.current) {
      // (from where the ship is: the scene's word, or the helm's own while that's still on its way)
      helm.current = helm.current && kept.current ? { ...helm.current, idle: 0 } : helmFrom(n.ship);
      kept.current = null;
    }
    if (!loop.current) {
      last.current = performance.now();
      loop.current = shownLoop(boxRef.current, frame, { onShown: (shown) => !shown && rest() });
    }
    return true;
  }, [boxRef, frame, rest]);

  const sail = useCallback(
    (point) => {
      if (!start()) return false;
      helm.current = helmTo(helm.current, point);
      setShip(helm.current);
      return true;
    },
    [start],
  );

  // the keys: held while down, and never while typing (the search) or with a modifier
  useEffect(() => {
    const onDown = (e) => {
      const way = KEYS[e.key?.toLowerCase?.()];
      if (!way || typing(e) || steering(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (live.current.why || !start()) return; // (it can't be driven: the key is whoever else's)
      e.preventDefault();
      e.stopPropagation();
      held.current[way] = true;
    };
    const onUp = (e) => {
      const way = KEYS[e.key?.toLowerCase?.()];
      if (way) held.current[way] = false;
    };
    const letGo = () => {
      held.current = { up: false, down: false, left: false, right: false };
    };
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
      window.removeEventListener('blur', letGo);
    };
  }, [start]);

  // it can't be driven any more (jammed, down, out on foot, a jump under way): the helm lets go, the ship is where the scene says
  useEffect(() => {
    if (why && helm.current) drop();
  }, [why, drop]);
  // put there and the scene agrees (or it has been long enough): the chart draws where()'s again
  const sx = now?.ship?.x;
  const sz = now?.ship?.z;
  useEffect(() => {
    const k = kept.current;
    const h = helm.current;
    if (!k || !h || loop.current) return;
    const there = Number.isFinite(sx) && Math.hypot(sx - h.x, sz - h.z) <= Math.max(1, (viewRef.current?.range ?? 1) * 1e-4);
    if (there || performance.now() >= k.until) drop();
  }, [sx, sz, now, drop, viewRef]);
  // the map closes with the ship under way: it's put where it is
  useEffect(
    () => () => {
      stop();
      flush();
    },
    [flush],
  );

  return { ship, driving: helmMoving(ship), why, sail, flush };
}
