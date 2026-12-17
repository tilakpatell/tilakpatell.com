// A scanned surface's file, fetched and decoded off the page's thread: the
// owner's rule for a WebP map (`createImageBitmap` in a worker). One worker
// for the page, made when it is first asked for; where a worker cannot be
// made the decode is the page's own createImageBitmap, which the browser
// still does off the frame. Turned for GL as decoded (`flipY` on the
// texture would be ignored for an image bitmap), its colours as in the file.
//
//   decodeScan(url) → Promise<ImageBitmap>, rejected when the file cannot be had

let worker = null;
let next = 0;
const waiting = new Map();

function theWorker() {
  if (worker !== null) return worker;
  try {
    worker = new Worker(new URL('./scanDecode.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, image, error } }) => {
      const w = waiting.get(id);
      waiting.delete(id);
      if (w) (error ? w.reject(new Error(error)) : w.resolve(image));
    };
  } catch {
    worker = false;
  }
  return worker;
}

export async function decodeScan(url) {
  const w = typeof Worker === 'undefined' ? false : theWorker();
  if (w) {
    const id = ++next;
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      w.postMessage({ id, url });
    });
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}
