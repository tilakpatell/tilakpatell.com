import { useEffect, useRef } from 'react';
import { NAME, bodyOf } from './looks';

// The wardrobe's turntable: the look on the figure, turning (preview.js,
// loaded when it's first shown, made while this is mounted), with the
// body's name under it. The Wardrobe's dialog holds it, and so does the
// Hangar's Crew (through rickmorty/shared/wardrobe.js).
export default function WardrobeStage({ who, look, reduced = false }) {
  const canvas = useRef(null); // (the box the page's turntable canvas is put in)
  const preview = useRef(null);
  const label = useRef('');
  const latest = useRef(look); // (for the turntable, made after a wait)
  latest.current = look;
  const body = bodyOf(who, look?.body);
  label.current = `${NAME[who]}, as ${body?.name ?? ''}: drag to turn him round`;

  // the turntable, while it's here: the page's one (preview.js's
  // keptPreview), made the first time only and put in this box
  useEffect(() => {
    if (!canvas.current) return undefined;
    let gone = false;
    let held = null;
    import('./preview').then(({ keptPreview }) => {
      if (gone || !canvas.current) return;
      held = keptPreview.adopt(canvas.current, { reduced });
      if (!held) return;
      held.canvas.className = 'rm-wardrobe-canvas';
      held.canvas.setAttribute('aria-label', label.current);
      preview.current = held.view;
      preview.current.show(latest.current);
    });
    return () => {
      gone = true;
      held?.release();
      preview.current = null;
    };
    // (made once while it's here, showing the look as it is by then; changes after are the effect below's)
  }, [reduced]);
  useEffect(() => {
    preview.current?.show(look);
  }, [look]);
  useEffect(() => {
    canvas.current?.querySelector('canvas')?.setAttribute('aria-label', label.current);
  }, [who, body?.name]);

  return (
    <div className="rm-wardrobe-stage">
      <div ref={canvas} className="rm-wardrobe-canvas-box" />
      <p className="rm-wardrobe-who">{body?.name}</p>
    </div>
  );
}
