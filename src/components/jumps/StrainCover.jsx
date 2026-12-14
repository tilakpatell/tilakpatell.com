import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { STRAIN, strainAt, strainOf } from './strain';

// The black hole a strained jump was torn out of, over the page's jump
// (strain.js says what and when): drawn by App.jsx's Lightspeed beside
// whichever crew's overlay plays, just over it, from the same point on the
// timeline (`from`). Its own frames, on its own clock; nothing with no strain.
// <StrainCover strain={0.6} from={0} />
export default function StrainCover({ strain, from = 0 }) {
  const box = useRef(null);
  const k = strainOf(strain);
  useEffect(() => {
    if (!k) return undefined;
    const start = performance.now() - from;
    let raf = 0;
    const draw = () => {
      const el = box.current;
      if (!el) return;
      const f = strainAt(k, performance.now() - start);
      if (f.gone) {
        el.style.opacity = '0';
        return;
      }
      const m = Math.min(window.innerWidth, window.innerHeight);
      const at = `circle at calc(50% + ${(f.x * m).toFixed(1)}px) calc(50% + ${(f.y * m).toFixed(1)}px)`;
      const w = STRAIN.ring * m;
      const layers = [];
      if (f.hole > 0) {
        const r = f.hole * m;
        layers.push(`radial-gradient(${at}, rgba(0,0,0,0.92) 0 ${r.toFixed(1)}px, rgba(255,214,160,${(0.9 * f.ring).toFixed(3)}) ${(r + 1.5).toFixed(1)}px, rgba(255,150,70,${(0.4 * f.ring).toFixed(3)}) ${(r + w * 0.35).toFixed(1)}px, rgba(255,120,40,0) ${(r + w).toFixed(1)}px)`);
      }
      if (f.burst > 0 && f.flare > 0.005) {
        const r = f.burst * m;
        layers.push(`radial-gradient(${at}, rgba(255,170,90,0) ${Math.max(0, r - 2 * w).toFixed(1)}px, rgba(255,214,160,${f.flare.toFixed(3)}) ${r.toFixed(1)}px, rgba(255,120,40,0) ${(r + w).toFixed(1)}px)`);
      }
      el.style.opacity = String(f.show);
      el.style.background = layers.length ? layers.join(', ') : 'none';
      raf = window.requestAnimationFrame(draw);
    };
    raf = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(raf);
  }, [k, from]);
  if (!k) return null;
  return createPortal(<div ref={box} className="jump-strain" aria-hidden="true" />, document.body);
}
