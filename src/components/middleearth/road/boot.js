// The Road's boot behind the page's veil (module.js's prepare, told out as
// the runtime's 'prepare' events): how far along the bar each part is.
// First the stage it opens on is built (its scene's code fetched and
// built, the company's figures in); then everything in the scene is drawn
// once out of sight, and again each frame as its shaders land, until the
// pipeline guard (lib/three/pipelineGuard) has held nothing back for QUIET
// draws running, so the first frames seen build none. Each part holds the
// veil BOOT_WAIT at most: the Road walks on with whatever is still to come.
//
//   loadShare(got, of) → the bar, the parts in so far of all of them
//   shaderShare(left, most) → the bar, the shaders still to come of the most there were
//   BOOT_ROW: the veil's row under its bar (LoadingVeil's `stages`), the parts where they start

export const BOOT = { load: [0, 0.3], shaders: [0.3, 0.95] };
export const BOOT_WAIT = 20000; // ms
export const QUIET = 2;
export const BOOT_ROW = [
  { id: 'stage', label: 'The stage', at: 0 },
  { id: 'shaders', label: 'Its shaders', at: 0.3 },
  { id: 'light', label: 'First light', at: 0.95 },
];

const clamp = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
const along = ([a, b], k) => a + (b - a) * clamp(k);

export const loadShare = (got, of) => along(BOOT.load, of > 0 ? got / of : 1);
export const shaderShare = (left, most) => along(BOOT.shaders, most > 0 ? 1 - left / most : 1);

// A promise's settling as a flag to look at: true once it has, either way.
export function settled(p) {
  let done = false;
  Promise.resolve(p).then(
    () => (done = true),
    () => (done = true),
  );
  return () => done;
}
