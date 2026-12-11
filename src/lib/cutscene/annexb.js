// An H.264 Annex B stream read as its frames: what a pre-rendered film is cut into so the worker
// thread can hand each one to WebCodecs by itself. The film script (scripts/cutscene-film.mjs)
// has ffmpeg write the stream with an access unit delimiter before every frame, and this finds
// them, so a clip’s index is a list of byte ranges and the film is one file fetched whole. Pure:
// bytes in, numbers out, no browser and no node. Tested.
//
// Exports:
//   accessUnits(bytes) → { offset, length, key }[]
//     bytes: a Uint8Array of Annex B (start codes 00 00 01 or 00 00 00 01); a unit begins at its
//     delimiter (NAL type 9) and runs to the next one’s start, the last to the end of the bytes;
//     `key` is true where the unit holds an IDR slice (NAL type 5). Bytes with no delimiter
//     have no units: a stream made without them can’t be cut, and says so by being empty.

const AUD = 9;
const IDR = 5;

export function accessUnits(bytes) {
  const units = [];
  const n = bytes.length;
  for (let i = 0; i + 3 < n; i++) {
    if (bytes[i] !== 0 || bytes[i + 1] !== 0 || bytes[i + 2] !== 1) continue;
    const type = bytes[i + 3] & 0x1f;
    // (a four-byte start code owns its leading zero, so a unit’s range is whole)
    const start = i > 0 && bytes[i - 1] === 0 ? i - 1 : i;
    if (type === AUD) {
      if (units.length) units[units.length - 1].length = start - units[units.length - 1].offset;
      units.push({ offset: start, length: 0, key: false });
    } else if (type === IDR && units.length) units[units.length - 1].key = true;
    i += 2;
  }
  if (units.length) {
    const last = units[units.length - 1];
    last.length = n - last.offset;
  }
  return units;
}
