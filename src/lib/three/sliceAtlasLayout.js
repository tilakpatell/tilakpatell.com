// The slice atlas's layout, with no three.js, so the worker that unpacks an
// atlas stays small. Slice z of an n-cube is the tile at column z % cols,
// row floor(z / cols); inside a tile, image row y is voxel row y.

// Columns a power of two at least sqrt(n): 64 -> 8 x 8, 128 -> 16 x 8,
// 256 -> 16 x 16 (the Python writer's atlas_grid).
export function atlasGrid(n) {
  if (!Number.isInteger(n) || n < 1) throw new Error(`atlasGrid: bad size ${n}`);
  const cols = 2 ** Math.ceil(Math.log2(Math.sqrt(n)));
  return { cols, rows: Math.ceil(n / cols) };
}

// An atlas's RGBA bytes (width = cols * n) -> the n-cube's RGBA bytes,
// x fastest, then y, then z: the order a Data3DTexture reads.
export function unpackAtlas(rgba, width, n) {
  const { cols, rows } = atlasGrid(n);
  if (width !== cols * n || rgba.length < width * rows * n * 4) {
    throw new Error(`unpackAtlas: ${width} wide, ${rgba.length} bytes is not a ${n}-cube atlas`);
  }
  const out = new Uint8Array(n * n * n * 4);
  const row = n * 4;
  for (let z = 0; z < n; z++) {
    const x0 = (z % cols) * n, y0 = Math.floor(z / cols) * n;
    for (let y = 0; y < n; y++) {
      const from = ((y0 + y) * width + x0) * 4;
      out.set(rgba.subarray(from, from + row), (z * n + y) * row);
    }
  }
  return out;
}
