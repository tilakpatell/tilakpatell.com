import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '../lib/hooks';
import { decodeMs, scramble } from '../lib/glitch';

// A line of text that decodes out of noise when it appears (and again when
// it changes). A screen reader hears the words, never the noise; reduced
// motion shows them at once.
export default function Decode({ text }) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? text : scramble(text, 0)));

  useEffect(() => {
    if (prefersReducedMotion()) {
      setShown(text);
      return undefined;
    }
    const ms = decodeMs(text);
    const t0 = performance.now();
    // (a timer, not a frame loop: 25 steps a second is all noise needs)
    const id = setInterval(() => {
      const k = (performance.now() - t0) / ms;
      setShown(scramble(text, k));
      if (k >= 1) clearInterval(id);
    }, 40);
    return () => clearInterval(id);
  }, [text]);

  if (shown === text) return text;
  return (
    <>
      {/* (no ligatures: noise that joins into an arrow changes width, and the line would jump) */}
      <span aria-hidden="true" style={{ fontVariantLigatures: 'none' }}>
        {shown}
      </span>
      <span className="sr-only">{text}</span>
    </>
  );
}
