// Which way a tangent-space normal map's green points, read from the map
// alone. glTF and three read green as up the picture (OpenGL's way); some
// tools write it down the picture (DirectX's), and drawn so a model's panels
// light inside out: a groove lit where its far wall should be.
//
// A normal map is the slope of a height field, so read either way it should
// sum to nothing round any small square (it is curl-free). Read the wrong way,
// it does not. Round each `step`-texel square where the map has some slope
// (`least`: the sum of the slopes round it, per texel of side), both readings
// are summed and the smaller wins.
//
//   handedness(rgb, width, { step, least }) → { gl, dx, squares, green: 'up' | 'down' | null }
//     rgb: the map's bytes, three a texel, row by row from the top; gl and
//     dx are each reading's mean loop sum; `green` is null when no square had
//     slope enough, or neither reading is a quarter better than the other
//   flipGreen(rgb) → the same bytes with green turned round (255 − g), in place

export function handedness(rgb, width, { step = 4, least = 0.2 } = {}) {
  const n = width * width;
  const p = new Float32Array(n); // the height's slope along a row (to the right)
  const q = new Float32Array(n); // the green read as OpenGL's: the slope down a column
  for (let i = 0; i < n; i++) {
    const x = rgb[i * 3] / 127.5 - 1;
    const y = rgb[i * 3 + 1] / 127.5 - 1;
    const z = Math.max(rgb[i * 3 + 2] / 127.5 - 1, 0.3);
    p[i] = -x / z;
    q[i] = y / z;
  }
  let gl = 0;
  let dx = 0;
  let squares = 0;
  for (let r = 0; r + step < width; r += step) {
    for (let c = 0; c + step < width; c += step) {
      let top = 0;
      let bottom = 0;
      let right = 0;
      let left = 0;
      for (let j = 0; j < step; j++) {
        top += p[r * width + c + j];
        bottom += p[(r + step) * width + c + j];
        right += q[(r + j) * width + c + step];
        left += q[(r + j) * width + c];
      }
      if (Math.abs(top) + Math.abs(bottom) + Math.abs(right) + Math.abs(left) < least * step) continue;
      gl += Math.abs(top + right - bottom - left);
      dx += Math.abs(top - right - bottom + left);
      squares++;
    }
  }
  if (!squares) return { gl: 0, dx: 0, squares, green: null };
  gl /= squares;
  dx /= squares;
  const green = dx < gl * 0.75 ? 'down' : gl < dx * 0.75 ? 'up' : null;
  return { gl, dx, squares, green };
}

export function flipGreen(rgb) {
  for (let i = 1; i < rgb.length; i += 3) rgb[i] = 255 - rgb[i];
  return rgb;
}
