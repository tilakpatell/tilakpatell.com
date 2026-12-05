// The part of the net centre's computer that is nobody's business but the
// friends': notes and searches sealed with the world's own password
// (./seal.js) into ./sealedPc.json, so they are ciphertext in the repo and
// in the site's files, and plain only once the world has been opened.
// scripts/dickansh-seal-pc.mjs seals a new set; the plain file stays out of
// the repo.
//
// extrasOf(value) → { notes, searches }: what was unsealed, held to its
//   shape. notes: [{ title, lines: [string] }]; searches: [string]

const text = (s, most) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, most) : null);

export function extrasOf(value) {
  const notes = (Array.isArray(value?.notes) ? value.notes : [])
    .map((n) => ({ title: text(n?.title, 80), lines: (Array.isArray(n?.lines) ? n.lines : []).map((l) => text(l, 600)).filter(Boolean) }))
    .filter((n) => n.title && n.lines.length);
  const searches = (Array.isArray(value?.searches) ? value.searches : []).map((s) => text(s, 120)).filter(Boolean);
  return { notes, searches };
}

export const NONE = extrasOf(null);
