// C-137's hands besides the keys (./RmWorld.jsx's): the pointer (a mouse
// or trackpad through runtime/look.js, a finger's drag), and the touch kit's
// stick, jump and lift. Moved out of RmWorld.jsx unchanged.
import { useCallback, useEffect, useRef } from 'react';
import { audioContext } from '../../../lib/audio';
import { FRICTION } from '../../../lib/combat/aim';
import { createLook } from '../../../runtime/look';
import { LIFT } from './sim';

// Total Rickall: how little a click may drag the view and still be a shot (px, ms)
const CLICK = { px: 6, ms: 400 };

export function useRmHands({ sim, canvas, looker, fns, frozen, setLooking }) {
  // ── the pointer. A mouse or a trackpad looks through runtime/look.js: a
  // click locks the pointer and its movement turns the view (and in Total
  // Rickall a click is a shot), Esc lets go; a drag where the lock's refused
  // or Drag was picked (the galaxy's Menu keeps the pick for every world).
  // A finger drags the view round, as it always did. ──
  useEffect(() => {
    const host = canvas.current;
    if (!host) return undefined;
    const sense = () => setLooking({ mode: l.mode, locked: l.locked });
    const l = createLook({
      host,
      drag: { yaw: 0.0065, pitch: 0.004 },
      onTurn: (dx, dy) => {
        const s = sim.current;
        s.yaw -= dx;
        s.pitch = Math.max(s.eyes ? LIFT.eyes : LIFT.low, Math.min(LIFT.high, s.pitch + dy));
        s.dragAt = s.t;
      },
      onButton: (which, down) => {
        if (which === 0 && down && sim.current.rickall) fns.current.shoot();
      },
      onLock: sense,
    });
    l.attach();
    looker.current = l;
    sense();
    return () => {
      l.detach();
      looker.current = null;
    };
  }, [canvas, sim, fns, looker, setLooking]);
  // the page's Hangar over the world: the pointer let go, so its tabs can be
  // clicked (else Esc only takes the pointer back, and a second shuts it)
  useEffect(() => {
    if (frozen) looker.current?.release();
  }, [frozen, looker]);
  const drag = useRef(null);
  const onPointer = (e) => {
    const s = sim.current;
    if (e.type === 'pointerdown') audioContext();
    // (a mouse's the look's, unless the look is touch's)
    if (e.pointerType !== 'touch' && looker.current && looker.current.mode !== 'touch') return;
    if (e.type === 'pointerdown') {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, x0: e.clientX, y0: e.clientY, at: performance.now() };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (e.type === 'pointermove') {
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        drag.current = null;
        return;
      }
      // (slower over someone in Total Rickall's sights: aim.js's friction)
      const k = s.rickall?.aim ? FRICTION : 1;
      s.yaw -= (e.clientX - d.x) * 0.0065 * k;
      s.pitch = Math.max(s.eyes ? LIFT.eyes : LIFT.low, Math.min(LIFT.high, s.pitch + (e.clientY - d.y) * 0.004 * k));
      d.x = e.clientX;
      d.y = e.clientY;
      s.dragAt = s.t;
      return;
    }
    drag.current = null;
    if (e.type === 'pointerup' && s.rickall && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < CLICK.px && performance.now() - d.at < CLICK.ms) fns.current.shoot();
  };

  // the touch stick (the kit's, in RmHud): drag from where the thumb goes
  // down; the sound wakes on the touch itself, as iOS wants
  const onStick = (x, y) => {
    sim.current.stick = { x, y };
  };
  const onStickStart = () => audioContext();
  const onJump = () => {
    sim.current.jump = true;
    sim.current.press.press();
    audioContext();
  };
  // up and down, held, while flying (the kit's button lets go once, on the
  // lift, a lost touch or the window going)
  const onLift = (dir) => {
    sim.current.lift = dir;
    if (dir) audioContext();
  };
  return { onPointer, onStick, onStickStart, onJump, onLift };
}

// the pad's down (B's tap: the last emote again) and Back (C's: the
// wardrobe, or the page's Hangar where it has one), for padActs.js's acts
export function usePadHands({ sim, wheel, strike, onHangar, setWardrobe }) {
  const padEmote = useCallback(() => {
    const s = sim.current;
    if (s.flying || s.rickall) return;
    wheel.current.down(s.t);
    strike(wheel.current.up(s.t));
  }, [sim, wheel, strike]);
  const padWardrobe = useCallback(() => {
    if (onHangar) return onHangar();
    sim.current.keys.clear();
    setWardrobe(true);
  }, [sim, onHangar, setWardrobe]);
  return { padEmote, padWardrobe };
}

// the cruiser's height (m) and speed (km/h, to the nearest 2), written
// straight into the HUD's two readouts when they change: no render for them
export function showFlight(s, alt, kmh) {
  const a = String(s.flying ? Math.round(s.c.y) : 0);
  const k = String(s.flying ? Math.round((Math.abs(s.c.speed) * 3.6) / 2) * 2 : 0);
  if (alt && alt.textContent !== a) alt.textContent = a;
  if (kmh && kmh.textContent !== k) kmh.textContent = k;
}
