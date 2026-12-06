import { handheld, openBigScreen } from '../../lib/handheld';
import { bigScreenOnly, placeName } from './rules';

// A way to a page asked for in code (⌘K, the terminal's commands, the tour),
// not by a link. On a phone, a place only a bigger screen has is asked for
// through the card (BigScreen.jsx), as a tapped link already is: navigated
// to, the gate (Handheld.jsx) swapped the routes for its redirect back, and
// the page under it went and came again, its state gone (the terminal's
// lines) and its fade played over. The front door asks nothing, as at the
// gate: a phone stays where it is.
//
//   goOrAsk(navigate, to, options) → true when it went, false when it asked

export function goOrAsk(navigate, to, options) {
  const path = typeof to === 'string' ? to.split(/[?#]/)[0] || '/' : (to?.pathname ?? '/');
  if (handheld() && bigScreenOnly(path)) {
    if (path !== '/') openBigScreen(placeName(path), path);
    return false;
  }
  navigate(to, options);
  return true;
}
