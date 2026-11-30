// Start the site over from the beginning, as on a first visit: the welcome,
// the opening crawl, the cockpit (the Falcon again), the launch and the front
// door's choice. What the site remembers about the visit goes; what you've
// unlocked and set (achievements, colours, dark mode, sound, best scores)
// stays. It reloads at the front door, so every page, game and sound starts
// fresh, with the intro's dark cover (index.html) up first so there's no flash.
//
// It says it is starting over (RESTARTING, a window event) before it forgets
// anything. The reload fires pagehide after the keys are gone, and the
// universe saves where the ship is as the page goes (universe/arrival): a
// save written then would resume the pilot out in the Expanse after the
// welcome, the crawl and the cockpit. So a page that saves as it goes stops
// when it hears this. (The known places, lane 6b's, are in their own
// database, not localStorage: they are what was found, and stay.)

// the window event sent before anything is forgotten
export const RESTARTING = 'tp:restart';

export const VISIT_KEYS = [
  'tp-intro', // a visit had: the next is a return (index.html and components/launch)
  'tp-start', // the front door's choice (pages/Front)
  'tp-cockpit', // the last cockpit you sat in
  'tp-universe-ship', // the ship you fly on the map
  'tp-universe-where', // where the ship was left on the map (universe/arrival/where.js)
  'tp-tour', // the tour's offer, and whether it was taken (lib/tour)
  'tp-briefs', // the worlds whose basics have been shown (components/tour/brief)
  'tp-visited-ever', // the pages shown, for the guide's things to do (lib/visited)
];

export function forgetVisit(storage) {
  for (const key of VISIT_KEYS) {
    try {
      storage?.removeItem(key);
    } catch {
      /* storage unavailable */
    }
  }
}

export function restartSite() {
  window.dispatchEvent(new Event(RESTARTING)); // (a listener that throws is reported, never thrown on)
  let storage = null;
  try {
    storage = window.localStorage;
  } catch {
    /* storage unavailable */
  }
  forgetVisit(storage);
  document.documentElement.dataset.intro = '1';
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`);
  window.location.reload();
}
