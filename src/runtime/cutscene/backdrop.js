// The film’s backdrop as numbers, for the stage’s shader (./stage.js): how a decoded frame’s
// Y′CbCr turns back into the colour it was encoded from, and how much of the frame a screen of
// another shape shows when the film covers it, as CSS’s `object-fit: cover` does. Pure. Tested.
//
// Exports:
//   yuvToRgb(colorSpace) → { rows, offset, scale }
//     colorSpace: a VideoFrame’s ({ matrix, fullRange }, any part null); a frame that names no
//     matrix is BT.709 and one that names no range is limited, as ffmpeg writes `yuv420p`
//     a pixel’s bytes b (0 … 1) make c = (b − offset) × scale, Y′ from 0 to 1 and Cb, Cr from
//     −½ to ½, and its colour is rows × c: the same sRGB-encoded values the frame was made from
//   cover(film, screen) → [sx, sy]: the share of the film’s width and height the screen shows
//     film, screen: { width, height }
//   coverFov(fov, sy) → degrees: the vertical field of view of the part shown, of a film drawn
//     with `fov`

// each matrix’s red and blue weights (Kr, Kb), by the names WebCodecs gives them
const WEIGHTS = {
  bt709: [0.2126, 0.0722],
  bt470bg: [0.299, 0.114],
  smpte170m: [0.299, 0.114],
  'bt2020-ncl': [0.2627, 0.0593],
};

export function yuvToRgb(colorSpace) {
  const [kr, kb] = WEIGHTS[colorSpace?.matrix] ?? WEIGHTS.bt709;
  const kg = 1 - kr - kb;
  const rows = [
    [1, 0, 2 * (1 - kr)],
    [1, (-2 * kb * (1 - kb)) / kg, (-2 * kr * (1 - kr)) / kg],
    [1, 2 * (1 - kb), 0],
  ];
  const full = colorSpace?.fullRange === true;
  // (limited range: black at 16 and white at 235, the colours ±112 about 128)
  const offset = full ? [0, 128 / 255, 128 / 255] : [16 / 255, 128 / 255, 128 / 255];
  const scale = full ? [1, 1, 1] : [255 / 219, 255 / 224, 255 / 224];
  return { rows, offset, scale };
}

export function cover(film, screen) {
  const k = screen.width / screen.height / (film.width / film.height);
  // (wider than the film: its whole width and less of its height; taller: the other way round)
  return k >= 1 ? [1, 1 / k] : [k, 1];
}

export const coverFov = (fov, sy) => (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * sy);
