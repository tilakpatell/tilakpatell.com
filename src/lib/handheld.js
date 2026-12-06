// The browser rule is shared with the standalone game players. The first
// paint in index.html runs before modules load; handheld.test.js checks it.
export { handheld, isHandheld, SHORT_SIDE, PHONE_UA } from '../../public/phone.js';

export const BIG_SCREEN_EVENT = 'tp:big-screen';

// `name` is the place that was asked for ("Hogwarts"), or nothing for the
// universe as a whole.
export function openBigScreen(name = null) {
  window.dispatchEvent(new CustomEvent(BIG_SCREEN_EVENT, { detail: { name } }));
}
