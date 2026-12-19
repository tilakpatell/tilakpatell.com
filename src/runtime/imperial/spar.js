// Whether the training room offers its duel: only when the address asks for it with `?spar`
// (`#/deathstar/inside?ship=destroyer&view=training&spar`). The fight is unfinished, so no visitor meets
// it by chance, and without the word the page lends no duel: its code is never loaded.
//
//   sparOffered(search) → bool             search: the address's query, as useLocation gives it
//   duelLoader(search, load) → load | undefined   what the page lends the room

export const sparOffered = (search = '') => new URLSearchParams(search).has('spar');

export const duelLoader = (search, load) => (sparOffered(search) ? load : undefined);
