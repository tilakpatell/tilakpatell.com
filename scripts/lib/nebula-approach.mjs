// The approach's flicker frame by frame (scripts/nebula-approach.mjs), plain numbers so it is tested in Node.
//
// reversalsAt(frames, threshold) → an array as long as `frames`: at frame i, how many pixels changed by more than
//   `threshold` into frame i and by more than it the other way out of it (a pixel that jumped and came straight
//   back, lib/flicker.mjs's reversal, put at the frame it happened on); 0 at the first and the last frame.

export function reversalsAt(frames, threshold = 12) {
  const n = frames.length;
  const at = new Array(n).fill(0);
  if (n < 3) return at;
  const size = frames[0].length;
  for (let i = 1; i < n - 1; i++) {
    const a = frames[i - 1];
    const b = frames[i];
    const c = frames[i + 1];
    let count = 0;
    for (let p = 0; p < size; p++) {
      const d0 = b[p] - a[p];
      const d1 = c[p] - b[p];
      if ((d0 > threshold && d1 < -threshold) || (d0 < -threshold && d1 > threshold)) count++;
    }
    at[i] = count;
  }
  return at;
}
