// A drawing canvas wherever the code runs. The ship’s skins, the texture
// helpers and the KTX2 probe all made their canvases with
// document.createElement, and skipped their work with no document; but a Web
// Worker has no document, so the entry cutscene’s ship came up bare there and
// the Falcon’s KTX2 quietly decoded to RGBA instead of BC7. An OffscreenCanvas
// draws the same, so it stands in where the page is missing. On the page
// nothing changes: the same element, sized the same way.
//
//   makeCanvas(width, height) → a page canvas where there is a document, else
//     an OffscreenCanvas, either of that size
//   hasCanvas() → whether either can be made (false only under Node with no
//     DOM, where the callers skip their work, as they always did)

export function makeCanvas(width, height) {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }
  return new OffscreenCanvas(width, height);
}

export function hasCanvas() {
  return typeof document !== 'undefined' || typeof OffscreenCanvas !== 'undefined';
}
