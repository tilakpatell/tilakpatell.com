// Read a local GLB's JSON and, optionally, the leading bytes of each
// embedded image. Neither audit needs the geometry or full texture payloads.
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { jsonLength } from './glb-head.mjs';

export function glbFile(file, sizeOf) {
  const fd = openSync(file, 'r');
  try {
    const { size } = fstatSync(fd);
    function range(start, length) {
      if (start + length > size) throw new Error(`Short GLB: ${file}`);
      const bytes = Buffer.allocUnsafe(length);
      let got = 0;
      while (got < length) {
        const n = readSync(fd, bytes, got, length - got, start + got);
        if (!n) throw new Error(`Short GLB: ${file}`);
        got += n;
      }
      return bytes;
    }
    const length = jsonLength(range(0, 20));
    if (length == null) return null;
    const json = JSON.parse(range(20, length).toString('utf8'));
    if (!sizeOf) return { json };
    const bin = 20 + length + 8;
    const sizes = (json.images ?? []).map((image) => {
      if (image.bufferView == null) return null;
      const view = json.bufferViews[image.bufferView];
      const start = bin + (view.byteOffset ?? 0);
      // A JPEG can have metadata before the frame. Other supported headers
      // carry their dimensions in the first 30 bytes.
      const header = range(start, Math.min(view.byteLength, 30));
      const jpeg = header[0] === 0xff && header[1] === 0xd8;
      return sizeOf(jpeg ? range(start, Math.min(view.byteLength, 65536)) : header);
    });
    return { json, sizes };
  } finally {
    closeSync(fd);
  }
}
