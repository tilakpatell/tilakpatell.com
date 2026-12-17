// Fetch a slice atlas, decode it exactly (no colour conversion, no
// premultiply: these are data, not colours) and unpack it into the cube.
import { atlasGrid, unpackAtlas } from './sliceAtlasLayout.js';

self.onmessage = async ({ data: { url, n } }) => {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`sliceAtlas: ${response.status} for ${url}`);
    const bitmap = await createImageBitmap(await response.blob(), {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    });
    const { cols, rows } = atlasGrid(n);
    if (bitmap.width !== cols * n || bitmap.height !== rows * n) {
      throw new Error(`sliceAtlas: ${bitmap.width}x${bitmap.height} is not a ${n}-cube atlas`);
    }
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const cube = unpackAtlas(pixels, canvas.width, n);
    self.postMessage({ buffer: cube.buffer }, [cube.buffer]);
  } catch (error) {
    self.postMessage({ error: String(error?.message || error) });
  }
};
