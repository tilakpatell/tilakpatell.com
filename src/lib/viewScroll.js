import { nextFrame } from './hooks';
import { keepScroll, scrollFor } from './viewWay';

// The classic page's scroll across a visit to the map, in the browser
// (lib/viewWay.js's keepScroll and scrollFor say what is kept: pure, tested).
// In the feed a page is a section (`[data-feed-page]`, components/feed), and
// the feed begins at the page it is opened on, so the scroll is kept from
// that section's top and given back from where it is on the way back.
//
//   keepScrollNow(path)       as the page is left for the map (before the router is told)
//   restoreScroll(path, done) on the way back, once the page is laid out: scrolled there before
//                             it is seen, held a few frames as the page's own content settles;
//                             done() either way (at once with nothing kept)

const sectionTop = (path) => {
  const el = document.querySelector(`[data-feed-page="${path.split('/')[1] ?? ''}"]`);
  return el ? el.getBoundingClientRect().top + window.scrollY : 0;
};

export function keepScrollNow(path) {
  keepScroll({ path, y: window.scrollY, top: sectionTop(path) });
}

const FRAMES = 30; // at most, while the page under it grows to its height

export function restoreScroll(path, done = () => {}) {
  const y = scrollFor(path, sectionTop(path));
  if (y == null) return done();
  let left = FRAMES;
  let held = 0;
  const step = () => {
    window.scrollTo(0, y);
    held = Math.abs(window.scrollY - y) < 2 ? held + 1 : 0;
    left -= 1;
    if (held >= 2 || left <= 0) done();
    else nextFrame(step);
  };
  step();
  return undefined;
}
