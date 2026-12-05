// What the docs’ rules leave out: Battlefront, on the owner’s word
// (2026-12-05, of the docs gate and the sort: “Except for battlefront
// stuff”). Battlefront is `bf2-web`’s engine and the 2017 game’s data the
// site reads (docs/decisions/2026-10-29-battlefront-is-bf2-webs-engine.md),
// worked on in its own lanes; its code needs no page to be pushed, its
// pages are held to no shape, and its entries in the architecture map keep
// the order they were written in.
//
// One rule, read by every docs check (docs-check.mjs, docs-tree.mjs, the
// measure’s doc-map and doc-paths): a path is Battlefront’s when it is named
// for it (battlefront, bf2web, bf2-web, bf2017, bf2-…), or is one of the
// Worker’s files that serve the engine.

const NAMED = /battlefront|bf2-?web|bf2017|(^|[/-])bf2-/i;
const ENGINE = /^cloudflare\/(play|playReturn|playTimers|engineCache)(\.test)?\.js$/;

export const isBattlefront = (path = '') => NAMED.test(path) || ENGINE.test(path);

// the architecture map’s group for it, which the order check leaves alone
export const BATTLEFRONT_GROUP = 'Battlefront';
