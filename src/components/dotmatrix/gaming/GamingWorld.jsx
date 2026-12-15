import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { capturePointer } from '../../../lib/pointer';
import { newView, moveView } from './view';

// Dot Matrix's gaming world, behind /dot-matrix?gaming=1 while its zones are
// built (the design: docs/superpowers/specs/2026-12-15-dot-matrix-gaming-world-design.md).
// The ground and the zones are ./world.js's; this is the canvas, the keys and
// the drag that move the camera, and the line that names the zone it is over.
// Dev hook: window.__dmGaming__ = { view, set(view), info() }.

const KEYS = { KeyW: ['forward', 1], ArrowUp: ['forward', 1], KeyS: ['forward', -1], ArrowDown: ['forward', -1], KeyD: ['right', 1], ArrowRight: ['right', 1], KeyA: ['right', -1], ArrowLeft: ['right', -1], KeyQ: ['turn', 1], KeyE: ['turn', -1], Equal: ['zoom', -1], Minus: ['zoom', 1] };

export default function GamingWorld() {
  const canvasRef = useRef(null);
  const [state, setState] = useState({ ready: false, zone: null, error: null });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let world = null;
    let raf = 0;
    let gone = false;
    let view = newView();
    let last = 0;
    let zone = null;
    const held = new Map();
    const down = (e) => {
      const k = KEYS[e.code];
      if (k) held.set(e.code, k);
    };
    const up = (e) => held.delete(e.code);
    const wheel = (e) => {
      e.preventDefault();
      view = moveView(view, { zoom: Math.sign(e.deltaY) }, 0.12);
    };
    let drag = null;
    const press = (e) => {
      capturePointer(e, canvas);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    };
    const slide = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      view = { ...view, yaw: view.yaw - (e.clientX - drag.x) * 0.005 };
      view = moveView(view, { tilt: (e.clientY - drag.y) * 0.3 }, 0.016);
      drag.x = e.clientX;
      drag.y = e.clientY;
    };
    const lift = () => (drag = null);
    const fit = () => world?.resize(canvas.clientWidth, canvas.clientHeight);

    import('./world').then(({ createGamingWorld }) => {
      if (gone) return;
      world = createGamingWorld(canvas, { onLost: () => setState((s) => ({ ...s, error: 'The graphics chip let go of the page.' })) });
      fit();
      world.ready.then(
        (r) => !gone && setState((s) => ({ ...s, ready: true, ms: r.ms })),
        (e) => !gone && setState((s) => ({ ...s, error: String(e?.message ?? e) })),
      );
      window.__dmGaming__ = { get view() { return view; }, set: (v) => (view = { ...view, ...v }), info: () => world.info() };
      const tick = (ms) => {
        const dt = Math.min(0.05, last ? (ms - last) / 1000 : 0);
        last = ms;
        const move = {};
        for (const [name, sign] of held.values()) move[name] = (move[name] ?? 0) + sign;
        view = moveView(view, move, dt);
        world.render(view, ms);
        const here = world.zoneAt(view.x, view.z)?.name ?? null;
        if (here !== zone) {
          zone = here;
          setState((s) => ({ ...s, zone }));
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('resize', fit);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('pointerdown', press);
    canvas.addEventListener('pointermove', slide);
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', lift);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('resize', fit);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('pointerdown', press);
      canvas.removeEventListener('pointermove', slide);
      canvas.removeEventListener('pointerup', lift);
      canvas.removeEventListener('pointercancel', lift);
      delete window.__dmGaming__;
      world?.dispose();
    };
  }, []);

  return (
    <div className="relative h-[100svh] w-full overflow-hidden bg-black">
      <canvas ref={canvasRef} className="block h-full w-full touch-none" aria-label="Dot Matrix’s gaming world: Astra’s ground, the zones being built on it" />
      <div className="pointer-events-none absolute bottom-4 left-4 rounded-md bg-black/55 px-3 py-2 text-sm text-white">
        <p>{state.error ?? (state.ready ? (state.zone ?? 'The wild') : 'Reading the ground from Astra…')}</p>
        <p className="mt-1 text-xs text-white/70">W A S D to move, Q E to turn, drag to look, the wheel to zoom</p>
      </div>
      <Link to="/dot-matrix" className="btn btn-ghost absolute bottom-4 right-16">
        Back to the island
      </Link>
    </div>
  );
}
