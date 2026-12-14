// One bit per discovery, grouped into 32-bit words. Wonder IDs can be sparse,
// so even a high numbered contact only adds the word containing that contact.
import { parseSpaceId } from '../../../lib/space/address.js';

const valid = (n) => Number.isSafeInteger(n) && n >= 0;

export function scanned(words, index) {
  return valid(index) && Boolean(words?.[Math.floor(index / 32)] & (1 << (index % 32)));
}

export function mark(words, index) {
  if (!valid(index) || scanned(words, index)) return false;
  const key = Math.floor(index / 32);
  words[key] = ((words[key] ?? 0) | (1 << (index % 32))) >>> 0;
  return true;
}

export function countScans(words) {
  let count = 0;
  for (let bits of Object.values(words ?? {})) {
    while (bits) {
      bits &= bits - 1;
      count++;
    }
  }
  return count;
}

function readWords(raw) {
  // The original save had a single unsigned word for its systems.
  if (typeof raw === 'number') return raw >>> 0 ? { 0: raw >>> 0 } : {};
  const words = {};
  for (const [key, word] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    if (/^(0|[1-9]\d*)$/.test(key) && valid(word) && word <= 0xffffffff && word) words[key] = word;
  }
  return words;
}

export function markThing(entry, id) {
  const n = parseSpaceId(id)?.wonder;
  if (n !== undefined) return mark(entry.w, n);
  if (entry.ids.includes(id)) return false;
  entry.ids.push(id);
  return true;
}

// whether a thing was marked scanned (markThing's), without marking it
export function thingScanned(entry, id) {
  if (!entry) return false;
  const n = parseSpaceId(id)?.wonder;
  return n !== undefined ? scanned(entry.w, n) : entry.ids.includes(id);
}

// (`r`: the rich lone rocks of the lattice a pulse graded, one bit a rock by its wonder index: record.js's
// markRock, kept for the LONE_KEEP sectors last marked, by `rt`; a save without them has neither)
export function readSector(raw) {
  const entry = { t: Number.isFinite(raw.t) ? raw.t : 0, s: readWords(raw.s), w: readWords(raw.w), done: raw.done === true, ids: [], r: readWords(raw.r) };
  if (Number.isFinite(raw.rt)) entry.rt = raw.rt;
  for (const id of Array.isArray(raw.ids) ? raw.ids : []) {
    if (typeof id === 'string' && id) markThing(entry, id);
  }
  return entry;
}
