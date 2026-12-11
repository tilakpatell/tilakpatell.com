// A bounded local record, independent of the scene that currently draws a
// person. Actors batch their snapshots and flush between visits, not per frame.
import { readDisposition } from './disposition';

export const MEMORY_KEY = 'tp-npc-memory-v1';
export const MEMORY_LIMIT = 192;
const MAX_BYTES = 200000;
const identity = (id) => typeof id === 'string' && id.length > 0 && id.length <= 512;
const local = () => {
  try { return globalThis.localStorage ?? null; } catch { return null; }
};
const same = (a, b) => a && JSON.stringify(a) === JSON.stringify(b);

export function createDispositionStore({ storage = local() } = {}) {
  const entries = new Map();
  let dirty = false;
  try {
    const text = storage?.getItem(MEMORY_KEY);
    if (typeof text === 'string' && text.length <= MAX_BYTES) {
      const saved = JSON.parse(text);
      if (saved?.version === 1 && Array.isArray(saved.entries)) {
        for (const row of saved.entries.slice(-MEMORY_LIMIT)) {
          if (Array.isArray(row) && identity(row[0])) entries.set(row[0], readDisposition(row[1]));
        }
      }
    }
  } catch { /* A blocked or old save never prevents a world opening. */ }
  return {
    read(id) { return entries.has(id) ? readDisposition(entries.get(id)) : null; },
    write(id, value) {
      if (!identity(id)) return;
      const clean = readDisposition(value);
      if (same(entries.get(id), clean)) return;
      if (!entries.has(id) && clean.grievance === 0 && clean.familiarity === 0 && !clean.memories.length && !clean.repair && !clean.friendlyWait && !clean.helped.length) return;
      entries.delete(id);
      entries.set(id, clean);
      while (entries.size > MEMORY_LIMIT) entries.delete(entries.keys().next().value);
      dirty = true;
    },
    flush() {
      if (!dirty) return true;
      try {
        if (!storage?.setItem) return false;
        let text = JSON.stringify({ version: 1, entries: [...entries] });
        // JSON escaping can expand otherwise valid identities. Evict oldest
        // encounters until the exact encoded record can be read on return.
        while (text.length > MAX_BYTES && entries.size) {
          entries.delete(entries.keys().next().value);
          text = JSON.stringify({ version: 1, entries: [...entries] });
        }
        storage.setItem(MEMORY_KEY, text);
        dirty = false;
        return true;
      } catch { return false; }
    },
  };
}
