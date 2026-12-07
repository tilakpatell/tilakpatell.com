import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SKIN_FONTS, rainColumns } from './hudSkin';
import { loadThemeFonts } from '../../theme/themeFonts';
import { prefersReducedMotion } from '../../lib/hooks';
import './skins.css';
import './frames.css'; // (each skin's shapes, and the radar's face)

// The universe HUD's skin on <html> (data-hud-skin, data-hud-corners:
// skins.css and index.css draw them), and the shift between two: the HUD
// glitches, code rains over the screen, and the new skin is in under the
// glitch, there as it clears (the owner: “it shifts (glitches like
// matrix)”). With reduced motion the colours just ease over. The first
// look as the map comes up is put on at once, with no shift.
// decisions/2026-12-07-the-universe-wears-a-character.md
//
// <HudShift skin corners /> → the rain while it shifts, else nothing

const SHIFT_MS = 640;
const SWAP_AT = 0.42; // (the new skin goes on under the glitch's brightest step)
const SETTLE_MS = 1500; // (a skin that changes this soon after the map comes up goes on with no shift)

export default function HudShift({ skin, corners }) {
  const [shown, setShown] = useState({ skin, corners });
  const [raining, setRaining] = useState(0); // (a shift's number while it rains; 0 dry)
  const now = useRef(shown);
  const born = useRef(typeof performance === 'object' ? performance.now() : 0);

  // the skin shown, on <html>; its faces asked for
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (shown.skin === 'house') delete root.dataset.hudSkin;
    else root.dataset.hudSkin = shown.skin;
    root.dataset.hudCorners = shown.corners;
    loadThemeFonts(SKIN_FONTS[shown.skin]);
    now.current = shown;
  }, [shown]);
  // (gone with the map)
  useEffect(
    () => () => {
      const root = document.documentElement;
      delete root.dataset.hudSkin;
      delete root.dataset.hudCorners;
      delete root.dataset.hudGlitch;
    },
    [],
  );

  // a new skin: the glitch and the rain, the swap under them
  useEffect(() => {
    if (skin === now.current.skin && corners === now.current.corners) return undefined;
    const settling = performance.now() - born.current < SETTLE_MS;
    if (settling) {
      setShown({ skin, corners });
      return undefined;
    }
    const root = document.documentElement;
    const still = prefersReducedMotion(); // (the system's setting or the site's)
    loadThemeFonts(SKIN_FONTS[skin]); // (early, so the faces are in by the swap)
    root.dataset.hudGlitch = '';
    root.style.setProperty('--hud-shift-ms', `${SHIFT_MS}ms`);
    if (!still) setRaining((n) => n + 1);
    const swap = setTimeout(() => setShown({ skin, corners }), still ? 100 : SHIFT_MS * SWAP_AT);
    const done = setTimeout(
      () => {
        delete root.dataset.hudGlitch;
        setRaining(0);
      },
      still ? 220 : SHIFT_MS,
    );
    return () => {
      clearTimeout(swap);
      clearTimeout(done);
    };
  }, [skin, corners]);

  const rain = useMemo(() => (raining ? rainColumns(typeof window === 'object' ? window.innerWidth : 1280) : null), [raining]);
  if (!rain) return null;
  return (
    <div className="hud-rain" aria-hidden="true" key={raining}>
      {rain.map((c) => (
        <span key={c.key} data-head={c.head} style={{ '--delay': `${c.delay}ms`, '--fall': c.fall }}>
          {c.text}
        </span>
      ))}
    </div>
  );
}
