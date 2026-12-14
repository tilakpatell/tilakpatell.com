// Waiting for the graphics chip to have done what it was sent, so a frame's
// cost can be read off the clock whatever the display's beat is
// (lib/headroom's timed frames). On WebGPU the queue says so itself; on
// WebGL a one-pixel read does not come back until the chip has caught up
// (lib/three/calibrate times its frames the same way). No three.js here.
//
// caughtUp(renderer) → Promise<true | false>   (false: no way to wait on it)

const px = new Uint8Array(4);

export function caughtUp(renderer) {
  const queue = renderer?.backend?.device?.queue;
  if (typeof queue?.onSubmittedWorkDone === 'function') {
    try {
      return queue.onSubmittedWorkDone().then(
        () => true,
        () => false,
      );
    } catch {
      return Promise.resolve(false);
    }
  }
  let gl = null;
  try {
    gl = renderer?.getContext?.() ?? null;
  } catch {
    gl = null;
  }
  if (!gl || typeof gl.readPixels !== 'function') return Promise.resolve(false);
  try {
    if (gl.isContextLost?.()) return Promise.resolve(false);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  } catch {
    return Promise.resolve(false);
  }
  return Promise.resolve(true);
}
