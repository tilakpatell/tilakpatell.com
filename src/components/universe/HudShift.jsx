import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PARTS, SHIFT, SKIN_FONTS, shiftFor, shiftStyle } from './hudSkin';
import { shiftPieces } from './shiftPieces';
import { loadThemeFonts } from '../../theme/themeFonts';
import { prefersReducedMotion } from '../../lib/hooks';
import './skins.css';
import './frames.css'; // (each skin's shapes, and the radar's face)
import './shift.css'; // (the shift's motion, a ship's each)

// The universe HUD's skin on <html> (data-hud-skin, data-hud-corners:
// skins.css and index.css draw them), and the shift between two: the HUD's
// parts ease down to a glimmer as the ship you fly plays its own motion over
// them (hudSkin.js's SHIFT_STYLE: the cruiser's portal, the X-wing's scan,
// the Falcon's jump, the RV's tiles, the house look's sheen), the new skin
// goes on once they're faint, and they come back up in it (the owner: “make
// the transition … smooth not abrupt”, then “get rid of the matrix shift …
// make it more based on the theme of the vehicle”). Each step waits for the
// one before, on the animations' own clock, so a page busy loading a world
// holds the HUD faint a little longer and never swaps it lit. With reduced
// motion the new skin just goes on. The first look as the map comes up goes
// on at once; a skin asked for during a shift waits for it (hudSkin.js's
// shiftFor). decisions/2026-12-13-the-shift-is-the-ships.md
//
// <HudShift skin corners dress /> → the ship's scene while it shifts, else nothing

const SETTLE_MS = 1500; // (a skin that changes this soon after the map comes up goes on with no shift)

const same = (a, b) => a.skin === b.skin && a.corners === b.corners;
// (each part's fade, from one filter to the other; none where the browser has no element.animate)
const fade = (from, to, timing) => [...document.querySelectorAll(PARTS.join(', '))].map((el) => el.animate?.([{ filter: from }, { filter: to }], timing)).filter(Boolean);
const settled = (anims) => Promise.all(anims.map((a) => a.finished.catch(() => {})));

export default function HudShift({ skin, corners, dress = 'house' }) {
  const [shown, setShown] = useState({ skin, corners });
  const [playing, setPlaying] = useState(null); // (the shift under way: { n, dress }, its number and the ship whose motion it plays)
  const ship = useRef(dress); // (the ship flown now, read as a shift starts)
  ship.current = dress;
  const now = useRef(shown); // (the skin on <html>, or going on)
  const want = useRef(shown); // (the newest asked for)
  const phase = useRef('idle'); // ('out': going down; 'swap': the new skin going on; 'in': coming back up)
  const fading = useRef([]); // (the parts' animations under way)
  const shifts = useRef(0);
  const born = useRef(typeof performance === 'object' ? performance.now() : 0);

  const stop = useCallback(() => {
    fading.current.forEach((a) => a.cancel());
    fading.current = [];
  }, []);

  // a shift: the parts down to faint and held there, then the newest skin on (the layout effect brings them back)
  const shift = useCallback(() => {
    if (prefersReducedMotion()) {
      now.current = want.current; // (the system's setting or the site's: straight on)
      setShown(want.current);
      return;
    }
    const root = document.documentElement;
    phase.current = 'out';
    loadThemeFonts(SKIN_FONTS[want.current.skin]); // (early, so the faces are in by the swap)
    root.style.setProperty('--hud-out-ms', `${SHIFT.outMs}ms`);
    root.style.setProperty('--hud-in-ms', `${SHIFT.inMs}ms`);
    root.dataset.hudGlitch = 'out';
    shifts.current += 1;
    setPlaying({ n: shifts.current, dress: ship.current });
    const down = fade(SHIFT.lit, SHIFT.faint, { duration: SHIFT.outMs, easing: 'ease-in', fill: 'forwards' });
    fading.current = down;
    settled(down).then(() => {
      if (phase.current !== 'out') return; // (gone with the map)
      phase.current = 'swap';
      now.current = want.current;
      setShown(want.current);
    });
  }, []);

  // the way back up, from faint, once the new skin is on; then another shift if a newer skin was asked for
  const comeBack = useCallback(() => {
    const root = document.documentElement;
    phase.current = 'in';
    root.dataset.hudGlitch = 'in';
    const back = fade(SHIFT.faint, SHIFT.lit, { duration: SHIFT.inMs, easing: 'ease-out' });
    stop(); // (the way down's, held faint, let go under the way back)
    fading.current = back;
    settled(back).then(() => {
      if (phase.current !== 'in') return; // (gone with the map)
      phase.current = 'idle';
      fading.current = [];
      delete root.dataset.hudGlitch;
      setPlaying(null);
      if (!same(want.current, now.current)) shift();
    });
  }, [shift, stop]);

  // the skin shown, on <html>; its faces asked for; and, mid-shift, the parts brought back up in it
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (shown.skin === 'house') delete root.dataset.hudSkin;
    else root.dataset.hudSkin = shown.skin;
    root.dataset.hudCorners = shown.corners;
    loadThemeFonts(SKIN_FONTS[shown.skin]);
    now.current = shown;
    if (phase.current === 'swap') comeBack();
  }, [shown, comeBack]);
  // (gone with the map)
  useEffect(
    () => () => {
      phase.current = 'idle';
      stop();
      const root = document.documentElement;
      delete root.dataset.hudSkin;
      delete root.dataset.hudCorners;
      delete root.dataset.hudGlitch;
    },
    [stop],
  );

  // a new skin asked for
  useEffect(() => {
    want.current = { skin, corners };
    const settling = performance.now() - born.current < SETTLE_MS;
    const step = shiftFor({ busy: phase.current !== 'idle', settling, same: same(want.current, now.current) });
    if (step === 'wait') loadThemeFonts(SKIN_FONTS[skin]);
    else if (step === 'now') setShown(want.current);
    else if (step === 'shift') shift();
  }, [skin, corners, shift]);

  if (!playing) return null;
  // (the ship's scene: small pieces, each set in its place once, moving and fading only: shiftPieces.js, shift.css)
  const style = shiftStyle(playing.dress);
  return (
    <div className="hud-shift" aria-hidden="true" key={playing.n} data-style={style} data-dress={playing.dress}>
      {shiftPieces(style).map((p) => (
        <span key={p.key} className={p.mod ? `hs-${p.part} hs-${p.mod}` : `hs-${p.part}`} style={p.style} data-n={p.n}>
          {p.text}
        </span>
      ))}
    </div>
  );
}
