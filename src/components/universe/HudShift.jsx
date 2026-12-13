import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MOVES, PARTS, SHIFT, SKIN_FONTS, shiftFor } from './hudSkin';
import { frameFor, shiftMotion, staggerFor } from './shiftMotion';
import { jumpCover, onJumpCover } from '../hyperspace3d/timeline';
import { loadThemeFonts } from '../../theme/themeFonts';
import { prefersReducedMotion } from '../../lib/hooks';
import faceUrl from '../../lib/three/rick-portal.webp';
import './skins.css';
import './frames.css'; // (each skin's shapes, and the radar's face)
import './shift.css'; // (the cruiser's portal)

// The universe HUD's skin on <html> (data-hud-skin, data-hud-corners:
// skins.css and index.css draw them), and the shift between two: the HUD's
// parts go down to a glimmer in the motion of the ship you fly, its dress's
// own opening run backwards (shiftMotion.js: the cruiser into its portal's
// light, the X-wing's readout flickering out, the Falcon's plates dropping
// away, the RV's tiles turning over), the new skin goes on once they're
// faint, and they come back up in it in that opening; the cruiser's portal,
// the site's shared face, swirls open over it and closes (shift.css). Each
// step waits for the one before, on the animations' own clock, so a page
// busy loading a world holds the HUD faint a little longer and never swaps
// it lit. With reduced motion the new skin just goes on, and under a jump
// (from its flash till its way out: timeline.js's jumpCover) it goes on
// unseen; one asked for with a jump coming waits for that jump's dark, so a
// ship that jumps into a world's region comes out in its skin.
// The first look as the map comes up goes on at once; a skin asked for
// during a shift waits for it (hudSkin.js's shiftFor).
// decisions/2026-12-13-the-shift-is-the-ships.md
//
// <HudShift skin corners dress /> → the cruiser's portal while it shifts, else nothing

const SETTLE_MS = 1500; // (a skin that changes this soon after the map comes up goes on with no shift)

const same = (a, b) => a.skin === b.skin && a.corners === b.corners;
// Each part's half of the shift in the dress's motion: the pieces (MOVES)
// moved as well as faded, one after another within the half's time, each
// from where it sits (its own translate, which a lift is added to); held
// faint at the end of the way down, and faint till its turn on the way
// back. None where the browser has no element.animate.
function play(dress, way) {
  const m = shiftMotion(dress, way);
  const total = way === 'out' ? SHIFT.outMs : SHIFT.inMs;
  const els = [...document.querySelectorAll(PARTS.join(', '))];
  const pieces = els.filter((el) => el.matches(MOVES.join(', ')));
  const gap = staggerFor(m, pieces.length, total);
  const moving = m.frames.some((f) => f.lift !== undefined || f.turn !== undefined);
  return els
    .map((el) => {
      const i = pieces.indexOf(el);
      const moves = moving && i >= 0;
      const base = moves ? getComputedStyle(el).translate : 'none';
      const frames = m.frames.map((f) => frameFor(f, { moves, base }));
      return el.animate?.(frames, { duration: m.ms, delay: i >= 0 ? i * gap : 0, fill: way === 'out' ? 'both' : 'backwards' });
    })
    .filter(Boolean);
}
const settled = (anims) => Promise.all(anims.map((a) => a.finished.catch(() => {})));

export default function HudShift({ skin, corners, dress = 'house' }) {
  const [shown, setShown] = useState({ skin, corners });
  const [playing, setPlaying] = useState(null); // (the shift under way: { n, dress }, its number and the ship whose motion it plays)
  const motion = useRef('house'); // (that ship's, for the way back)
  const ship = useRef(dress); // (the ship flown now, read as a shift starts)
  ship.current = dress;
  const now = useRef(shown); // (the skin on <html>, or going on)
  const want = useRef(shown); // (the newest asked for)
  const phase = useRef('idle'); // ('out': going down; 'swap': the new skin going on; 'in': coming back up)
  const fading = useRef([]); // (the parts' animations under way)
  const shifts = useRef(0);
  const holding = useRef(null); // (waiting on a jump's dark: the undo of its listener)
  const born = useRef(typeof performance === 'object' ? performance.now() : 0);

  const stop = useCallback(() => {
    fading.current.forEach((a) => a.cancel());
    fading.current = [];
  }, []);

  // the newest skin on, with no shift
  const putOn = useCallback(() => {
    now.current = want.current;
    setShown(want.current);
  }, []);

  // with a jump coming: the newest skin on under its dark once it's dark, or
  // a shift if it ends without (a shift under way by then takes it itself)
  const again = useRef(() => {}); // (the shift, for a jump that ends without its dark)
  const hold = useCallback(() => {
    if (holding.current) return;
    holding.current = onJumpCover((cover) => {
      if (cover === 'coming') return;
      holding.current?.();
      holding.current = null;
      if (phase.current !== 'idle' || same(want.current, now.current)) return;
      if (cover === 'hides') putOn();
      else again.current();
    });
  }, [putOn]);

  // a shift: the parts down to faint and held there, then the newest skin on (the layout effect brings them back)
  const shift = useCallback(() => {
    const cover = jumpCover();
    if (prefersReducedMotion() || cover === 'hides') {
      putOn(); // (the system's setting or the site's, or a jump's dark over it all: straight on)
      return;
    }
    if (cover === 'coming') {
      hold();
      return;
    }
    const root = document.documentElement;
    phase.current = 'out';
    loadThemeFonts(SKIN_FONTS[want.current.skin]); // (early, so the faces are in by the swap)
    root.style.setProperty('--hud-out-ms', `${SHIFT.outMs}ms`);
    root.style.setProperty('--hud-in-ms', `${SHIFT.inMs}ms`);
    root.dataset.hudGlitch = 'out';
    shifts.current += 1;
    motion.current = ship.current;
    setPlaying({ n: shifts.current, dress: ship.current });
    const down = play(motion.current, 'out');
    fading.current = down;
    settled(down).then(() => {
      if (phase.current !== 'out') return; // (gone with the map)
      phase.current = 'swap';
      now.current = want.current;
      setShown(want.current);
    });
  }, [putOn, hold]);
  again.current = shift;

  // the way back up, from faint, once the new skin is on; then another shift if a newer skin was asked for
  const comeBack = useCallback(() => {
    const root = document.documentElement;
    phase.current = 'in';
    root.dataset.hudGlitch = 'in';
    const back = play(motion.current, 'in');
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
      holding.current?.();
      holding.current = null;
      const root = document.documentElement;
      delete root.dataset.hudSkin;
      delete root.dataset.hudCorners;
      delete root.dataset.hudGlitch;
    },
    [stop],
  );

  // (the cruiser's portal in before its first shift, so it never opens blank)
  useEffect(() => {
    if (dress !== 'cruiser' || typeof Image !== 'function') return;
    const face = new Image();
    face.src = faceUrl;
    face.decode?.().catch(() => {});
  }, [dress]);

  // a new skin asked for
  useEffect(() => {
    want.current = { skin, corners };
    const settling = performance.now() - born.current < SETTLE_MS;
    const step = shiftFor({ busy: phase.current !== 'idle', settling, same: same(want.current, now.current), cover: jumpCover() });
    if (step === 'wait' || step === 'hold') loadThemeFonts(SKIN_FONTS[skin]);
    if (step === 'hold') hold();
    else if (step === 'now') setShown(want.current);
    else if (step === 'shift') shift();
  }, [skin, corners, shift, hold]);

  if (!playing || !shiftMotion(playing.dress, 'out').portal) return null;
  return (
    <div className="hud-portal" aria-hidden="true" key={playing.n}>
      <i style={{ backgroundImage: `url(${faceUrl})` }} />
    </div>
  );
}
