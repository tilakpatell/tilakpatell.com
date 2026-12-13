// The browser rule is shared with the standalone game players. The first
// paint in index.html runs before modules load; handheld.test.js checks it.
export { handheld, isHandheld, SHORT_SIDE, PHONE_UA } from '../../public/phone.js';

export const BIG_SCREEN_EVENT = 'tp:big-screen';

// `name` is the place that was asked for ("Hogwarts"), or nothing for the
// universe as a whole; `path` its address, for the card's link to it (none:
// the universe's).
export function openBigScreen(name = null, path = null) {
  window.dispatchEvent(new CustomEvent(BIG_SCREEN_EVENT, { detail: { name, path } }));
}
