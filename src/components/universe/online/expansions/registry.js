// Every expansion the site has, in the order the Play tab shows them. Adding
// one is adding its manifest here: the link (./link.js) carries whatever is
// listed, and the GUI (./PlayTab.jsx, the notices, the players chip, ⌘K)
// shows whatever is listed, so nothing else names a pack. ./define.js says
// what one is.

import hunt from './hunt';
import tag from './tag';
import grid from './grid';
import ready from './ready';
import ping from './ping';
import duel from './duel';
import crew from './crew';

export const EXPANSIONS = Object.freeze([hunt, tag, grid, ready, ping, duel, crew]);
const BY_ID = new Map(EXPANSIONS.map((x) => [x.id, x]));
export const byId = (id) => BY_ID.get(id) ?? null;
