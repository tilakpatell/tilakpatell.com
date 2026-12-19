// A scanned surface's file fetched and decoded here, off the page's thread
// (./scanDecode.js): the image handed back already turned for GL, its colours
// as they are in the file (a normal or a roughness map is data, not a colour
// to be managed), so the frame never waits on a 4K decode.

self.onmessage = async ({ data: { id, url } }) => {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const image = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    self.postMessage({ id, image }, [image]);
  } catch (e) {
    self.postMessage({ id, error: String(e?.message ?? e) });
  }
};
