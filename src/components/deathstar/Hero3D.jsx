import { useEffect, useRef, useState } from 'react';
import { useInView } from '../../lib/hooks';
import { settle } from '../../lib/settle';
import { whenUp } from './module';
import '../../styles/lazy/deathstar.css';

// The Death Star page's hero in WebGL, over the SVG it replaces. It loads
// Three.js and the scene only when it mounts, follows the page's state, and
// reports 'on' once it has drawn, or 'lost' / 'failed', so the page can show
// the SVG again. It draws on the page's world (./module.js, mounted by the
// page): a view of the runtime's canvas, a tick of its loop while on screen.
export default function Hero3D({ onState, svgRef, ...state }) {
  const canvas = useRef(null);
  const api = useRef(null);
  const [status, setStatus] = useState('loading');
  const [ref, inView] = useInView({ rootMargin: '120px' });
  const latest = useRef(state);
  latest.current = state;
  const report = useRef(onState);
  report.current = onState;
  const first = useRef(true);
  const fitRef = useRef(null);
  const tick = useRef(null);

  useEffect(() => {
    report.current?.(status);
  }, [status]);

  useEffect(() => {
    let dead = false;
    const fail = (why) => {
      tick.current?.dispose();
      tick.current = null;
      api.current?.dispose();
      api.current = null;
      if (!dead) setStatus(why);
    };
    // The canvas spans the whole hero; the SVG's box inside it fixes the
    // scale, so the 3D scene lands exactly where the 2D one would.
    const fit = () => {
      const c = canvas.current;
      if (!c || !api.current) return;
      const r = c.getBoundingClientRect();
      const svg = svgRef?.current?.getBoundingClientRect();
      const vb = latest.current.vb;
      let frame = null;
      if (svg && svg.width > 0 && vb) {
        const k = vb.w / svg.width;
        frame = { x0: vb.x - (svg.left - r.left) * k, x1: vb.x + (r.right - svg.left) * k, y0: vb.y - (svg.top - r.top) * k, y1: vb.y + (r.bottom - svg.top) * k };
      }
      api.current.resize(Math.round(r.width), Math.round(r.height), frame);
    };
    fitRef.current = fit;
    Promise.all([whenUp(), import('./DeathStar3D')])
      .then(([world, { createDeathStar3D }]) => {
        if (dead || !canvas.current) return;
        try {
          const a = createDeathStar3D(canvas.current, { world, onLost: () => fail('lost') });
          api.current = a;
          // each frame, on the world's loop: false stops it (a failure)
          tick.current = world.tick(
            (ms) => {
              if (!api.current || api.current !== a || a.lost) return false;
              try {
                a.render(ms);
              } catch {
                fail('failed');
                return false;
              }
              if (first.current) {
                first.current = false;
                setStatus('on'); // drawn once: now the SVG can step aside
              }
              return true;
            },
            { el: canvas.current },
          );
          a.update(latest.current);
          fit();
          // its shaders link in the background: the first frame waits for them
          // (the SVG meanwhile), so drawing it doesn't stop the page
          settle(a.ready).then(() => {
            if (dead || api.current !== a || a.lost) return;
            first.current = true;
            setStatus('ready');
          });
        } catch {
          fail('failed');
        }
      })
      .catch(() => fail('failed'));
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    if (canvas.current) ro?.observe(canvas.current);
    if (svgRef?.current) ro?.observe(svgRef.current);
    window.addEventListener('resize', fit);
    return () => {
      dead = true;
      ro?.disconnect();
      window.removeEventListener('resize', fit);
      tick.current?.dispose();
      tick.current = null;
      api.current?.dispose();
      api.current = null;
    };
  }, [svgRef]);

  useEffect(() => {
    api.current?.update(state);
  });
  // a different crop (phone or desktop) moves the SVG: fit again
  const vbKey = state.vb ? `${state.vb.x},${state.vb.y},${state.vb.w},${state.vb.h}` : '';
  useEffect(() => {
    fitRef.current?.();
  }, [vbKey]);

  // drawn while on screen and ready, as its frame loop was
  const drawing = inView && (status === 'ready' || status === 'on');
  useEffect(() => {
    if (drawing) tick.current?.start();
    else tick.current?.stop();
  }, [drawing]);

  return (
    <div ref={ref} className="ds-gl" aria-hidden="true">
      <canvas ref={canvas} data-on={status === 'on' || undefined} />
    </div>
  );
}
