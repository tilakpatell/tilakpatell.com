import { useEffect, useState } from 'react';
import { useScene } from '../../lib/three/useScene';
import '../../styles/lazy/cybertron.css';

// The transformation's stage. In WebGL (./transform3d.js) Optimus's own
// model changes, panel by panel, and Megatron stands up out of his jet, and
// the figure turns under your hand; without WebGL, the drawn figure it's
// given (the SVG Optimus or Megatron) stays.
//
// The drawn figure is there first, with or without WebGL: the scene and its
// models (Optimus's is 4.3 MB) are fetched only once they are wanted, which
// is when the stage has been well in sight for a moment, or the visitor
// reaches for it (the pointer, the keyboard, Transform). The drawn figure
// steps aside when the 3D one is drawn. One scene serves both sides (its
// `side` is a prop), kept once made, so neither a change of sides nor a
// scroll down the page and back makes its WebGL context again.
const load = () => import('./transform3d');
const DWELL = 500; // ms well in sight before it's taken as wanted
const IN_SIGHT = 0.4; // of the stage on screen

export default function TransformStage({ side, mode, matrix = false, firing = false, children }) {
  const [wanted, setWanted] = useState(false);
  const { wrap, on } = useScene(load, { id: 'cy-transform', enabled: wanted, keep: true, props: { side, mode, matrix, firing } });
  // (pressing Transform, opening the Matrix or firing is reaching for it)
  const asked = mode !== 'alt' || matrix || firing;
  useEffect(() => {
    if (asked) setWanted(true);
  }, [asked]);
  useEffect(() => {
    const el = wrap.current;
    if (wanted || !el) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setWanted(true);
      return undefined;
    }
    let timer = 0;
    const want = () => setWanted(true);
    const io = new IntersectionObserver(
      ([e]) => {
        clearTimeout(timer);
        if (e.isIntersecting) timer = setTimeout(want, DWELL);
      },
      { threshold: IN_SIGHT },
    );
    io.observe(el);
    el.addEventListener('pointerenter', want);
    el.addEventListener('focusin', want);
    return () => {
      clearTimeout(timer);
      io.disconnect();
      el.removeEventListener('pointerenter', want);
      el.removeEventListener('focusin', want);
    };
  }, [wanted, wrap]);
  return (
    <div ref={wrap} className="cy-stage-3d" role="img" aria-label={side === 'autobot' ? `Optimus Prime, as ${mode === 'alt' ? 'a cab-over truck' : 'a robot'}. Drag to turn him.` : `Megatron, as ${mode === 'alt' ? 'a Cybertronian jet' : 'a robot'}. Drag to turn him.`}>
      {!on && children}
    </div>
  );
}
