// A jump's canvas, fitted to the window (JumpCanvas.jsx's shader jumps and
// their 2D fallback, Hyperspace.jsx's lightspeed): the size it draws in, in
// CSS pixels, and the backing surface it keeps, in device pixels. Read again
// on the frame after a resize, so a window resized mid-jump is drawn whole
// and sharp, not stretched or cut off.
//
//   fitJump({ width, height, ratio, cap }) → { W, H, aspect, dpr, w, h }
//   (`ratio`: the device's pixel ratio; `cap`: the most it's drawn at)

export function fitJump({ width, height, ratio = 1, cap = Infinity }) {
  const W = Math.max(1, Math.round(width || 0));
  const H = Math.max(1, Math.round(height || 0));
  const dpr = Math.max(0.1, Math.min(ratio || 1, cap));
  return { W, H, aspect: W / H, dpr, w: Math.max(1, Math.round(W * dpr)), h: Math.max(1, Math.round(H * dpr)) };
}

// Whether a fit is a different size from the one drawn: a resize that comes
// back to where it was (or a rounding's worth) changes nothing.
export const refit = (was, now) => !was || was.w !== now.w || was.h !== now.h || was.W !== now.W || was.H !== now.H;
