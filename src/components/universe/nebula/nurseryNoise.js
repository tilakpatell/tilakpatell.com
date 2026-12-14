// Astra's tileable four-channel, five-octave noiseVolume. Keep its random
// sequence and byte rounding so the ionisation fronts use the original field.
export const NURSERY_GRID = 64;

export function nurseryNoise() {
  const size = NURSERY_GRID;
  const data = new Uint8ClampedArray(size ** 3 * 4);
  let state = 2365;
  const random = () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
  for (let channel = 0; channel < 4; channel++) {
    const field = new Float32Array(size ** 3);
    for (let cells = 4; cells <= size; cells *= 2) {
      const plane = cells * cells, mask = cells - 1;
      const grid = Float32Array.from({ length: plane * cells }, () => random() - 0.5);
      const step = cells / size, amplitude = 191 * (4 / cells) ** 0.57;
      const smooth = Float32Array.from({ length: size }, (_, i) => {
        const t = (i * step) % 1;
        return t * t * (3 - 2 * t);
      });
      let voxel = 0;
      for (let z = 0; z < size; z++) {
        const layer = Math.floor(z * step);
        const up = ((layer + 1) & mask) * plane, down = layer * plane;
        for (let y = 0; y < size; y++) {
          const row = Math.floor(y * step), next = ((row + 1) & mask) * cells;
          const a = down + row * cells, b = down + next, d = up + row * cells, e = up + next;
          const wa = (1 - smooth[y]) * (1 - smooth[z]), wb = smooth[y] * (1 - smooth[z]);
          const wd = (1 - smooth[y]) * smooth[z], we = smooth[y] * smooth[z];
          for (let x = 0; x < size; x++) {
            const u = Math.floor(x * step), v = (u + 1) & mask;
            const left = grid[a + u] * wa + grid[b + u] * wb + grid[d + u] * wd + grid[e + u] * we;
            const right = grid[a + v] * wa + grid[b + v] * wb + grid[d + v] * wd + grid[e + v] * we;
            field[voxel++] += amplitude * (left + (right - left) * smooth[x]);
          }
        }
      }
    }
    for (let i = 0; i < field.length; i++) data[4 * i + channel] = 127.5 + field[i];
  }
  return new Uint8Array(data.buffer);
}
