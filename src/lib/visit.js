// The visit: whether this visitor has been before, and what the front door
// does with them (docs/superpowers/specs/2026-12-05-one-shell-design.md).
//
//   doorFor({ seen, start, phone, hash, scripted }) → what a visitor meets at / (pure)
//   seenBefore() → a return, as against a first visit (read once, as the page starts)
//   markSeen() → a visit had: the next one is a return
//   replayIntro() → the intro again, from anywhere, forgetting nothing
//
// index.html's first script keeps a copy of doorFor, to cover the page (or
// not) before anything loads; visit.test.js runs the copy against this one.

// index.html and components/launch keep it: set once a visit has been had
export const INTRO_KEY = 'tp-intro';

// The front door is the address with no page in it (a link to anywhere else
// opens that page and nothing over it)
export const atFrontDoor = (hash = '') => hash === '' || hash === '#' || hash === '#/';

// What a visitor meets at the front door:
//   'welcome'       a first visit: the welcome, with the intro
//   'welcome-back'  a return with no pick kept: the welcome's return face
//   'arrive'        a return who picked the universe: straight into the
//                   arrival (the cover with the map's bar, then the map)
//   'classic'       a return who picked the classic site, and any phone:
//                   the home page, with nothing over it
//   null            not the front door; or a return driven by a script
//                   (`scripted`: navigator.webdriver), which goes straight
//                   in, as the check scripts always have
// `seen` is what INTRO_KEY holds, `start` the kept pick (lib/view's
// readStart: 'universe', 'home' or nothing), `phone` lib/handheld's verdict.
export function doorFor({ seen = null, start = null, phone = false, hash = '', scripted = false } = {}) {
  if (!atFrontDoor(hash)) return null;
  if (phone) return 'classic';
  if (!seen) return 'welcome';
  if (scripted) return null;
  if (start === 'home') return 'classic';
  if (start === 'universe') return 'arrive';
  return 'welcome-back';
}

// How index.html says which to components/launch, html[data-intro], covering
// the page as it does: the doors with something to show over it
export const DOOR_INTRO = { welcome: '1', 'welcome-back': 'back', arrive: 'go' };

// Whether this visitor had been before this page loaded. Read once and kept:
// the launch marks the visit as its welcome comes up, and a first visit is
// still a first visit to whatever asks after that (the tour's offer).
let before = null;
const kept = () => {
  try {
    return window.localStorage.getItem(INTRO_KEY) != null;
  } catch {
    return false; // storage unavailable: every visit is a first one
  }
};
export function seenBefore() {
  if (before == null) before = kept();
  return before;
}

export function markSeen() {
  seenBefore();
  try {
    window.localStorage.setItem(INTRO_KEY, '1');
  } catch {
    /* storage unavailable */
  }
}

// Look again from scratch (the tests).
export function resetVisit() {
  before = null;
}

// Plays the intro again from anywhere (the settings panel, ⌘K), forgetting
// nothing: components/launch hears it.
export const INTRO_EVENT = 'tp:intro';
export const replayIntro = () => window.dispatchEvent(new Event(INTRO_EVENT));
