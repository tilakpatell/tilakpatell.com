// The film's rules, apart from its browser (scripts/nebula-film.mjs):
//
// filmRadii(from, to, n) → n distances, the first `from` and the last `to`:
//   frame i at from · (to / from)^s, s the smoothstep of i / (n − 1), so the
//   eye closes by the same share each frame in the middle of the film and
//   eases at both ends.
// probeFaults(stream, { width, height, frames, fps }) → what is wrong with a
//   film as ffprobe reads it back, in words; none for H.264 at that size,
//   that many frames, that rate, 4:2:0, tagged BT.709 throughout.
export function filmRadii(from, to, n) {
  if (!(from > 0 && to > 0 && n >= 2)) throw new Error('a film runs between two distances over two frames or more');
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return from * (to / from) ** (t * t * (3 - 2 * t));
  });
}

export function probeFaults(stream, { width, height, frames, fps }) {
  const faults = [];
  if (!stream) return ['no video stream'];
  if (stream.codec_name !== 'h264') faults.push(`codec ${stream.codec_name}, not h264`);
  if (stream.width !== width || stream.height !== height) faults.push(`${stream.width} × ${stream.height}, not ${width} × ${height}`);
  if (Number(stream.nb_read_frames) !== frames) faults.push(`${stream.nb_read_frames} frames, not ${frames}`);
  const [num, den = 1] = String(stream.r_frame_rate).split('/').map(Number);
  if (Math.abs(num / den - fps) > 1e-6) faults.push(`${stream.r_frame_rate} frames a second, not ${fps}`);
  if (stream.pix_fmt !== 'yuv420p') faults.push(`pixel format ${stream.pix_fmt}, not yuv420p`);
  for (const tag of ['color_space', 'color_primaries', 'color_transfer']) if (stream[tag] !== 'bt709') faults.push(`${tag} ${stream[tag] ?? 'untagged'}, not bt709`);
  return faults;
}
