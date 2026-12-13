// Who asked for what in the page-life caches: lib/three/textures' textures,
// lib/three/gltf's and gltfCache's models, the galaxy surface's own two. Each
// of those notes a URL here as it hands it out, under the world in front
// (the runtime's asset cache sets it, src/runtime/assets.js's `owner`), and
// when the runtime drops a world, every URL that world alone noted is
// forgotten: its cache's entry deleted, never disposed (the world disposed
// what it drew; whatever still draws a thing keeps it), so the decoded
// pictures and parsed scenes go with the last reference. Kept for the
// page's life, as before: what loads with no world in front, what is
// retained (rt.assets.retain), and what two worlds have asked for (the
// ships, the crew, the clip packs the map shares with the worlds).
//
//   createLedger() → { register(kind, forget(url)), front(id | null),
//     note(kind, url), retain(url), drop(id) → how many forgotten, size() }
//   ledger: the page's one

export function createLedger() {
  const forgets = new Map(); // kind → forget(url)
  const notes = new Map(); // `${kind} ${url}` → { kind, url, owners: Set, keep }
  const firstAsker = new Map(); // url → the first world that asked (kept across forgets)
  const retained = new Set();
  let current = null;

  const keyOf = (kind, url) => `${kind} ${url}`;
  return {
    register(kind, forget) {
      forgets.set(kind, forget);
    },
    front(id) {
      current = id ?? null;
    },
    note(kind, url) {
      const key = keyOf(kind, url);
      let n = notes.get(key);
      if (!n) notes.set(key, (n = { kind, url, owners: new Set(), keep: false }));
      if (current == null || retained.has(url)) n.keep = true;
      else {
        const first = firstAsker.get(url);
        if (first == null) firstAsker.set(url, current);
        else if (first !== current) n.keep = true;
        n.owners.add(current);
      }
    },
    retain(url) {
      retained.add(url);
      for (const n of notes.values()) if (n.url === url) n.keep = true;
    },
    drop(id) {
      if (current === id) current = null;
      let n = 0;
      for (const [key, note] of [...notes]) {
        note.owners.delete(id);
        if (note.keep || note.owners.size) continue;
        notes.delete(key);
        const forget = forgets.get(note.kind);
        if (forget) {
          forget(note.url);
          n += 1;
        }
      }
      return n;
    },
    size: () => notes.size,
  };
}

export const ledger = createLedger();
