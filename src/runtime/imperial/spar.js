// Whether the training room offers its duel: always, unless the address says not to with `?nospar`
// (`#/deathstar/inside?ship=destroyer&view=training&nospar`). Offered, its code still loads only when E is
// pressed at the console (the page lends the loader, and the room calls it then), so a visit that never
// spars pays nothing for it.
//
//   sparOffered(search) → bool             search: the address's query, as useLocation gives it
//   duelLoader(search, load) → load | undefined   what the page lends the room

export const sparOffered = (search = '') => !new URLSearchParams(search).has('nospar');

export const duelLoader = (search, load) => (sparOffered(search) ? load : undefined);
