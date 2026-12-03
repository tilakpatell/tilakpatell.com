// The universe's face for being online: how stale a peer is, how often one
// may speak, what a name may be, and who is on your side (an ally or a party
// mate), for a world with peers of its own.

export { STALE_MS, createLimiter } from '../online/protocol';
export { cleanName } from '../online/names';
export { isMate } from '../online/mates';
// (and the things to do together, by name, for a list of them outside the universe: ⌘K's)
export { EXPANSIONS } from '../online/expansions/registry';
// (and the room as the page has it: a world that draws a pack's play, Hogwarts' duels, reads its view and acts through it)
export { useOnline } from '../online/useOnline';
