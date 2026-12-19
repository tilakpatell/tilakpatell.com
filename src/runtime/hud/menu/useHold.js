// React hook for the 0.6 s hold-to-confirm guard (the game UI's design, §4.7, A28):
// steps hold.js's pure state across animation frames while pointer, touch or keyboard
// (Enter / Space) is held down. Releasing before HOLD_MS (600 ms) cancels cleanly with
// feedback and never triggers onConfirm. Lives in src/runtime/hud/menu/ so its frame
// stepping stays inside the runtime layer.
//
//   useHold({ onConfirm, onCancel, disabled, clock }) → { share, holding, cancelled, confirmed, start, stop, reset, bind }

import { useCallback, useEffect, useRef, useState } from 'react';
import { hold, press, release, step } from './hold.js';

const CANCEL_FEEDBACK_MS = 2600;
const defaultClock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function useHold({ onConfirm, onCancel, disabled = false, clock = defaultClock } = {}) {
  const stateRef = useRef(hold());
  const rafRef = useRef(0);
  const timerRef = useRef(0);
  const confirmRef = useRef(onConfirm);
  const cancelRef = useRef(onCancel);
  const clockRef = useRef(clock);
  confirmRef.current = onConfirm;
  cancelRef.current = onCancel;
  clockRef.current = clock;

  const [ui, setUi] = useState({ share: null, holding: false, cancelled: false, confirmed: false });

  const clearFrame = useCallback(() => {
    if (!rafRef.current) return;
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafRef.current);
    else clearTimeout(rafRef.current);
    rafRef.current = 0;
  }, []);

  const clearFeedback = useCallback(() => {
    if (!timerRef.current) return;
    clearTimeout(timerRef.current);
    timerRef.current = 0;
  }, []);

  const schedule = useCallback(
    (fn) => {
      if (typeof requestAnimationFrame === 'function') rafRef.current = requestAnimationFrame(fn);
      else rafRef.current = setTimeout(fn, 16);
    },
    [],
  );

  const stop = useCallback(
    ({ cancel = true } = {}) => {
      clearFrame();
      const prev = stateRef.current;
      if (prev.at == null) return;
      const wasFired = prev.fired;
      stateRef.current = release(prev);
      if (!wasFired && cancel) {
        setUi({ share: null, holding: false, cancelled: true, confirmed: false });
        cancelRef.current?.();
        clearFeedback();
        timerRef.current = setTimeout(() => {
          timerRef.current = 0;
          setUi((cur) => (cur.cancelled ? { ...cur, cancelled: false } : cur));
        }, CANCEL_FEEDBACK_MS);
      } else {
        setUi({ share: null, holding: false, cancelled: false, confirmed: wasFired });
      }
    },
    [clearFeedback, clearFrame],
  );

  const start = useCallback(() => {
    if (disabled || stateRef.current.at != null) return;
    clearFeedback();
    clearFrame();
    stateRef.current = press(hold(), clockRef.current());
    setUi({ share: 0, holding: true, cancelled: false, confirmed: false });

    const tick = () => {
      rafRef.current = 0;
      const next = step(stateRef.current, clockRef.current());
      stateRef.current = next;
      if (next.now) {
        stateRef.current = release(next);
        setUi({ share: 1, holding: false, cancelled: false, confirmed: true });
        confirmRef.current?.();
        return;
      }
      if (next.at != null) {
        setUi({ share: next.share, holding: true, cancelled: false, confirmed: false });
        schedule(tick);
      }
    };
    schedule(tick);
  }, [clearFeedback, clearFrame, disabled, schedule]);

  const reset = useCallback(() => {
    clearFrame();
    clearFeedback();
    stateRef.current = hold();
    setUi({ share: null, holding: false, cancelled: false, confirmed: false });
  }, [clearFeedback, clearFrame]);

  useEffect(
    () => () => {
      clearFrame();
      clearFeedback();
    },
    [clearFeedback, clearFrame],
  );

  const bind = {
    onPointerDown: (e) => {
      if (disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try {
        e.currentTarget?.setPointerCapture?.(e.pointerId);
      } catch {
        // synthetic or unsupported pointer capture
      }
      start();
    },
    onPointerUp: () => stop({ cancel: true }),
    onPointerCancel: () => stop({ cancel: true }),
    onLostPointerCapture: () => {
      if (stateRef.current.at != null) stop({ cancel: true });
    },
    onKeyDown: (e) => {
      if (disabled) return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (!e.repeat) start();
    },
    onKeyUp: (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      stop({ cancel: true });
    },
    onBlur: () => {
      if (stateRef.current.at != null) stop({ cancel: true });
    },
    onContextMenu: (e) => {
      if (stateRef.current.at != null) e.preventDefault();
    },
  };

  return { ...ui, start, stop, reset, bind };
}
