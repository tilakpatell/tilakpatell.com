// The castle’s pictures painted off the main thread (./atlas.js asks): an
// atlas’s cells painted on an OffscreenCanvas, handed back as a bitmap.
//
//   in:  { key, size, cells: [{ subject, x, y, w, h }] }   out: { key, bitmap }

import { paintSubject } from './paint';

const cancelled = new Set();

self.onmessage = (e) => {
  const msg = e.data;
  if (msg?.type === 'cancel') {
    cancelled.add(msg.key);
    return;
  }
  const canvas = new OffscreenCanvas(msg.size, msg.size);
  const g = canvas.getContext('2d');
  g.fillStyle = '#1a140e';
  g.fillRect(0, 0, msg.size, msg.size);
  for (const c of msg.cells) {
    if (cancelled.has(msg.key)) break;
    paintSubject(g, c.subject, c);
  }
  if (cancelled.delete(msg.key)) return;
  const bitmap = canvas.transferToImageBitmap();
  self.postMessage({ key: msg.key, bitmap }, [bitmap]);
};
