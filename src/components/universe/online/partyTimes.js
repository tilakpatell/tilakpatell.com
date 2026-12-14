// A party's timings (partyLink.js's): how long an invite and a yes wait,
// how long a new member may name no party, how often a roster goes again to
// catch someone up, and how long a leader swept for going quiet may come
// back to the lead. Apart from the link, and importing nothing, so the
// numbers and why each is what it is read in one place.

export const INVITE_MS = 120000; // an invite waits this long for an answer, and a yes for its roster
export const NO_AGAIN_MS = 60000; // after you turn an invite down, how long before they may ask again (as an alliance); a join turned away, before the next is answered
export const JOIN_GRACE_MS = 20000; // a new member’s hello may name no party this long (one sent before the roster reached them: a heartbeat and more)
// One let in whose hello has never named the party may still be reading its
// roster: a page starved for 25 s sent its hello from before the roster and
// the one after it together, and the first, past JOIN_GRACE_MS, took them out
// (CI's job 151397920808). Such a joiner is given as long as their own yes
// waits for its roster (INVITE_MS, the same number), while the roster goes to
// them again; once their hello has named it, a hello naming none is a goodbye
// missed, after JOIN_GRACE_MS as before.
export const graceFor = (seen) => (seen ? JOIN_GRACE_MS : INVITE_MS);
// A roster to catch a pilot up goes again at most this often: under a
// heartbeat (15 s), so a roster a new member missed is sent again, each
// heartbeat and hello, till their hello names it or INVITE_MS ends, and one
// sent before they’d read your hello is dropped.
export const CATCH_MS = 10000;
// A leader swept for going quiet (a page frozen loading a world, a tab put
// away) is handed the lead back by whoever took it over, if their hello names
// the party again within this long: they never left it. Past it, whoever has
// led it since keeps it (an hour away is a leader who went).
export const HANDBACK_MS = 300000;
